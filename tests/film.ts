/**
 * npx tsx tests/film.ts <outdir> <base-url> [n] [at-once] [level-id...]: one video per level, with sound, of a group that
 * plays like people do. Runs each level a few times without a screen first and films the evening with the fewest
 * "Back to checkpoint"s, so nobody has to watch a minute of people being stuck. Films faster than
 * real time, see film-page.js. Needs a server and ffmpeg.
 */
import { execFileSync, fork } from 'node:child_process';
import { appendFileSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { browserOptions } from './browser.ts';
import { LEVELS } from '../src/game/levels/index.ts';
import { playLikePeople } from '../src/game/bots/play.ts';

interface Take { id: string; seed: number; won: boolean; time: number; deaths: number; resets: number }
const [out, base, n = '7', lanes = '4', ...ids] = process.argv.slice(2), TRIES = 8;
if (process.send) {
  process.on('message', ({ id, seed }: Take) => {
    const { won, time, deaths, resets } = playLikePeople(LEVELS.find((l) => l.id === id)!, +n, seed);
    process.send!({ id, seed, won, time, deaths, resets });
  });
} else {
  mkdirSync(out, { recursive: true });
  const levels = LEVELS.filter((l) => !ids.length || ids.includes(l.id)), takes: Take[] = [];
  const jobs = levels.flatMap((l) => Array.from({ length: TRIES }, (_, i) => ({ id: l.id, seed: i + 1 })));
  await Promise.all(Array.from({ length: 12 }, () => new Promise<void>((done) => {
    const child = fork(process.argv[1], process.argv.slice(2), { execArgv: process.execArgv });
    const next = () => { const j = jobs.shift(); if (j) child.send(j); else { child.kill(); done(); } };
    child.on('message', (t: Take) => { takes.push(t); next(); });
    next();
  })));
  // A few deaths are the fun of it. Being stuck is not, nor is a perfect run.
  const score = (t: Take) => t.resets * 100 + Math.abs(t.deaths - 2) * 4 + t.time / 20;
  const best = levels.map((l) => takes.filter((t) => t.id === l.id && t.won).sort((a, b) => score(a) - score(b))[0]);
  const queue = best.map((t, i) => ({ t, i })).filter((q) => q.t).sort((a, b) => b.t.time - a.t.time), report: string[] = [];
  const FPS = 30, tries = new Map<string, number>();
  await Promise.all(Array.from({ length: +lanes }, async () => {
    for (let q = queue.shift(); q; q = queue.shift()) {
      const { t, i } = q, name = `${out}/${String(LEVELS.findIndex((l) => l.id === t.id) + 1).padStart(2, '0')}-${t.id}`, from = Date.now();
      // A browser each: long films sharing one bring it down.
      const browser = await chromium.launch(browserOptions()), page = await browser.newPage({ viewport: { width: 1280, height: 720 } }), problems: string[] = [];
      page.setDefaultTimeout(0);
      page.on('pageerror', (e) => problems.push(e.message));
      for (const kind of ['h264', 'pcm']) writeFileSync(`${name}.${kind}`, '');
      await page.exposeFunction('keep', (kind: string, chunk: string) => appendFileSync(`${name}.${kind}`, Buffer.from(chunk, 'base64')));
      await page.addInitScript({ path: fileURLToPath(new URL('./film-page.js', import.meta.url)) });
      await page.goto(`${base}/host?level=${t.id}&n=${n}&bots=people&seed=${t.seed}`);
      const film = (await page.evaluate(`window.film(${FPS}, ${Math.ceil(t.time + 45)})`).catch((e: Error) => e)) as { done: boolean; seconds: number } | Error;
      await browser.close().catch(() => {});
      if (film instanceof Error) {
        const k = (tries.get(t.id) ?? 0) + 1;
        tries.set(t.id, k);
        console.log(`${t.id}: ${film.message.split('\n')[0]} (try ${k})`);
        if (k < 3) queue.push(q); else report[i] = `${t.id.padEnd(16)} NOT FILMED`;
        continue;
      }
      const { done, seconds } = film;
      execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-framerate', String(FPS), '-i', name + '.h264', '-f', 's16le', '-ar', '48000', '-ac', '2', '-i', name + '.pcm', '-c:v', 'copy', '-bsf:v', `setts=ts=N/(${FPS}*TB)`, '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', name + '.mp4']);
      for (const kind of ['h264', 'pcm']) rmSync(`${name}.${kind}`);
      report[i] = `${t.id.padEnd(16)} seed ${t.seed}  ${seconds.toFixed(0)}s  ${t.deaths} deaths  ${t.resets} resets  filmed in ${((Date.now() - from) / 1000).toFixed(0)}s  ${done ? 'finished' : 'NOT FINISHED'}${problems.length ? '  ERRORS ' + problems.join('; ') : ''}`;
      console.log(report[i]);
    }
  }));
  for (const [i, l] of levels.entries()) if (!best[i]) report[i] = `${l.id.padEnd(16)} NEVER FINISHED IN ${TRIES} TRIES`;
  writeFileSync(`${out}/report.txt`, report.join('\n') + '\n');
}
