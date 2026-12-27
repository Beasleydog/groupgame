/**
 * npx tsx tests/sheet.ts <outdir> [n] [level-id...]: bots play a level as fast as the computer can, and moments from all the
 * way through come out as one picture, drawn by the real renderer. `baby-steps-v2` is the draft of a level. Every death gets
 * its own picture with a red edge. Starts its own server.
 * To look closer: FROM=12 TO=20 SHOTS=12 (seconds, and how many). PEOPLE=1 for bots that fumble, with that seed.
 * COLS=2 for a narrower picture.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'vite';
import { launch } from './browser.ts';
import { DRAFTS, LEVELS } from '../src/game/levels/index.ts';

const [out, n = '4', ...asked] = process.argv.slice(2), { FROM = '0', TO, SHOTS = '20', PEOPLE, COLS = '4' } = process.env;
const queue = asked.length ? asked : LEVELS.map((l) => l.id), known = new Set([...LEVELS.map((l) => l.id), ...DRAFTS.map((l) => l.id)]);
for (const id of queue) if (!known.has(id)) throw new Error(`no such level "${id}"`);
mkdirSync(out, { recursive: true });
const server = await createServer({ server: { port: 0, hmr: false, watch: null }, logLevel: 'error' });
await server.listen();
const base = `http://localhost:${(server.httpServer!.address() as { port: number }).port}`, browser = await launch();
await Promise.all(Array.from({ length: Math.min(4, queue.length) }, async () => {
  const page = await browser.newPage({ viewport: { width: 880, height: 495 } });
  page.on('pageerror', (e) => { console.log('ERROR', e.message); process.exitCode = 1; });
  // tsx names functions through a helper the page does not have.
  await page.addInitScript('globalThis.__name = (f) => f');
  // The host page brings the fonts along.
  await page.goto(base + '/host');
  await page.evaluate(() => document.fonts.ready);
  for (let id = queue.shift(); id; id = queue.shift()) {
    const start = Date.now();
    const { jpg, note } = await page.evaluate(async ({ id, n, from, to, shots, people, cols }) => {
      const load = (p: string) => import(/* @vite-ignore */ p);
      const [{ World }, { LEVELS, DRAFTS }, { BotCrew }, { HumanCrew }, { solverFor }, { Renderer }] = await Promise.all(['/src/game/core/world.ts', '/src/game/levels/index.ts', '/src/game/bots/bot.ts', '/src/game/bots/human.ts', '/src/game/rooms/index.ts', '/src/host/renderer.ts'].map(load));
      const def = [...LEVELS, ...DRAFTS].find((l: any) => l.id === id), seed = people || 1;
      const shot = document.createElement('canvas'), view = new Renderer(shot), names = Array.from({ length: n }, (_, i) => `P${i + 1}`);
      /** Play it all, calling `look` after every tick. The same every time, so it can be played once to see how long it takes. */
      const go = (look: (w: any, died: string | null) => void, end: number) => {
        const w = new World(def, n, 'together', seed), solver = solverFor(def, n), crew = people ? new HumanCrew(w, solver, seed) : new BotCrew(w, solver);
        let deaths = 0, stuck = 0;
        while (w.phase !== 'won' && w.time < end) {
          view.before(w);
          w.step(crew.inputs());
          if (crew.stuck) { stuck++; w.respawn(); }
          let died: string | null = null;
          for (const e of w.drainEvents()) { crew.event(e); view.event(e, w); if (e.type === 'death') { deaths++; died = `P${e.player + 1} ${e.cause}`; } }
          look(w, died);
        }
        return { w, deaths, stuck };
      };
      const r = go(() => {}, 900), last = Math.min(to || r.w.time, r.w.time), W = 440, H = 248, GAP = 4, COLS = cols;
      const at = Array.from({ length: shots }, (_, i) => from + ((i + 0.5) / shots) * (last - from)), pics: HTMLCanvasElement[] = [];
      go((w, died) => {
        const due = w.time >= at[0];
        if (w.time < from || (!due && !(died && pics.length < 60))) return;
        if (due) at.shift();
        // Twice, so the camera gets where it is going.
        view.draw(w, names, 1, 9); view.draw(w, names, 1, 1 / 60);
        const p = document.createElement('canvas'), c = p.getContext('2d')!; p.width = W; p.height = H;
        c.drawImage(shot, 0, 0, W, H);
        const label = `${w.time.toFixed(1)}s${died ? ' ' + died : ''}`; c.font = 'bold 15px sans-serif';
        c.fillStyle = died ? '#d01030' : '#000a'; c.fillRect(0, 0, c.measureText(label).width + 12, 22); c.fillStyle = '#fff'; c.fillText(label, 6, 16);
        if (died) { c.strokeStyle = '#d01030'; c.lineWidth = 6; c.strokeRect(0, 0, W, H); }
        pics.push(p);
      }, last + 0.01);
      const sheet = document.createElement('canvas'), c = sheet.getContext('2d')!;
      sheet.width = COLS * (W + GAP) - GAP; sheet.height = Math.ceil(pics.length / COLS) * (H + GAP) - GAP;
      pics.forEach((p, i) => c.drawImage(p, (i % COLS) * (W + GAP), Math.floor(i / COLS) * (H + GAP)));
      return { jpg: sheet.toDataURL('image/jpeg', 0.85).split(',')[1], note: `${r.w.phase === 'won' ? 'finished' : 'NOT FINISHED'} ${r.w.time.toFixed(0)}s, ${r.deaths} deaths, stuck ${r.stuck}x` };
    }, { id, n: +n, from: +FROM, to: +(TO ?? 0), shots: +SHOTS, people: +(PEOPLE ?? 0), cols: +COLS });
    const file = `${out}/${id}-${n}.jpg`;
    writeFileSync(file, Buffer.from(jpg, 'base64'));
    console.log(`${file}: ${note} (took ${((Date.now() - start) / 1000).toFixed(1)}s)`);
  }
}));
await browser.close();
await server.close();
