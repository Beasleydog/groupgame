/** npx tsx tests/faces.ts <out.png> <base-url>: every reaction at four moments, close up. Needs the dev server. */
import { launch } from './browser.ts';
const [out, base] = process.argv.slice(2);
const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 1000 } });
page.on('pageerror', (e) => console.log('ERROR', e.message));
// tsx names functions through a helper the page does not have.
await page.addInitScript('globalThis.__name = (f) => f');
await page.goto(base + '/host');
await page.waitForTimeout(1500);
await page.evaluate(async () => {
  const [{ Gfx }, { drawHero }, { World }, { LEVELS }, { REACTIONS }, { color }] = await Promise.all(['/src/game/core/gfx.ts', '/src/host/hero.ts', '/src/game/core/world.ts', '/src/game/levels/index.ts', '/src/game/core/reactions.ts', '/src/host/renderer.ts'].map((p) => import(/* @vite-ignore */ p)));
  const canvas = document.createElement('canvas'); canvas.width = 1200; canvas.height = 1000; canvas.style.cssText = 'position:fixed;inset:0;z-index:99;background:#ffe3b0';
  document.body.append(canvas);
  const c = canvas.getContext('2d')!, w = new World(LEVELS.find((l: any) => l.id === 'sun-and-moon'), 6);
  REACTIONS.forEach((r: any, id: number) => [0.25, 0.7, 1.2, 1.7].forEach((t, k) => {
    const p = w.players[id]; p.grounded = true; p.emote = { id, from: 0, until: 9 };
    c.save(); c.translate(110 + (id % 2) * 590 + k * 140, 260 + Math.floor(id / 2) * 320); c.scale(2.6, 2.6);
    drawHero(new Gfx(c, w.def.theme, t), w, p, color(id), -1); c.restore();
    if (!k) { c.font = '22px sans-serif'; c.fillText(r.label, 60 + (id % 2) * 590, 40 + Math.floor(id / 2) * 320); }
  }));
});
await page.screenshot({ path: out });
await browser.close();
