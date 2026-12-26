/** npx tsx tests/wardrobe.ts <out.png> <base-url>: every prize on somebody, up close. Needs the dev server. */
import { launch } from './browser.ts';
const [out, base] = process.argv.slice(2);
const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1600, height: 1150 } });
page.on('pageerror', (e) => console.log('ERROR', e.message));
await page.addInitScript('globalThis.__name = (f) => f');
await page.goto(base + '/host');
await page.waitForTimeout(1500);
await page.evaluate(async () => {
  const [{ Gfx }, { drawHero, Rig }, { World }, { LEVELS }, { color }, { PRIZES }] = await Promise.all(['/src/game/core/gfx.ts', '/src/host/hero.ts', '/src/game/core/world.ts', '/src/game/levels/index.ts', '/src/host/renderer.ts', '/src/host/wardrobe.ts'].map((p) => import(/* @vite-ignore */ p)));
  const canvas = document.createElement('canvas'); canvas.width = 1600; canvas.height = 1150; canvas.style.cssText = 'position:fixed;inset:0;z-index:99;background:#d9f1e4';
  document.body.append(canvas);
  const c = canvas.getContext('2d')!, w = new World(LEVELS[0], 7);
  LEVELS.forEach((l: any, i: number) => {
    const item = PRIZES[l.id], p = w.players[i % 7], rig = new Rig();
    for (const q of w.players) q.exited = q !== p;
    p.grounded = true; p.facing = 1;
    c.save(); c.translate(100 + (i % 8) * 200, 190 + Math.floor(i / 8) * 225); c.scale(3, 3); drawHero(new Gfx(c, w.def.theme, 2), w, p, color(i % 7), -1, rig, [l.id]); c.restore();
    c.font = '18px sans-serif'; c.textAlign = 'center'; c.fillStyle = item ? '#333' : '#e00'; c.fillText(item?.name ?? 'NOTHING for ' + l.id, 100 + (i % 8) * 200, 218 + Math.floor(i / 8) * 225);
  });
});
await page.screenshot({ path: out });
await browser.close();
