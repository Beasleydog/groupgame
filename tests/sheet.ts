/**
 * npx tsx tests/sheet.ts <outdir> <base-url> [n] [level-id...]: each level as eight moments of real play, on one picture.
 * Bots play it on the real screen, so this shows what people see: camera, zoom, signs and all. Needs the dev server.
 */
import { mkdirSync } from 'node:fs';
import { launch } from './browser.ts';
import { LEVELS } from '../src/game/levels/index.ts';
import { play } from '../src/game/bots/play.ts';

const [out, base, n = '4', ...ids] = process.argv.slice(2), SHOTS = 8;
mkdirSync(out, { recursive: true });
const browser = await launch(), queue = LEVELS.filter((l) => !ids.length || ids.includes(l.id));
await Promise.all(Array.from({ length: 4 }, async () => {
  for (let l = queue.shift(); l; l = queue.shift()) {
    const { time } = play(l, +n, 300), shots: string[] = [];
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    page.on('pageerror', (e) => console.log(l!.id, 'ERROR', e.message));
    for (let i = 0; i < SHOTS; i++) {
      const at = Math.max(1, Math.round(((i + 0.35) / SHOTS) * time));
      await page.goto(`${base}/host?level=${l.id}&n=${n}&bots&skip=${at}`);
      await page.waitForTimeout(900);
      shots.push((await page.screenshot({ type: 'jpeg', quality: 80 })).toString('base64'));
    }
    await page.goto('about:blank');
    await page.setViewportSize({ width: 1600, height: 1800 });
    await page.setContent(`<body style="margin:0;display:grid;grid-template-columns:1fr 1fr;gap:4px;background:#000">${shots.map((s) => `<img style="width:100%;display:block" src="data:image/jpeg;base64,${s}">`).join('')}</body>`);
    await page.screenshot({ path: `${out}/${l.id}-${n}.jpg`, type: 'jpeg', quality: 80, fullPage: true });
    await page.close();
  }
}));
await browser.close();
