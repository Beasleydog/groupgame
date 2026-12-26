/** npx tsx tests/poses.ts <out.png> <base-url>: everybody up close, doing each thing hands and feet do. Needs the dev server. */
import { launch } from './browser.ts';
const [out, base] = process.argv.slice(2);
const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1500, height: 1000 } });
page.on('pageerror', (e) => console.log('ERROR', e.message));
await page.addInitScript('globalThis.__name = (f) => f');
await page.goto(base + '/host');
await page.waitForTimeout(1500);
await page.evaluate(async () => {
  const [{ Gfx }, { drawHero, Rig }, { World }, { LEVELS }, { color }] = await Promise.all(['/src/game/core/gfx.ts', '/src/host/hero.ts', '/src/game/core/world.ts', '/src/game/levels/index.ts', '/src/host/renderer.ts'].map((p) => import(/* @vite-ignore */ p)));
  const canvas = document.createElement('canvas'); canvas.width = 1500; canvas.height = 1000; canvas.style.cssText = 'position:fixed;inset:0;z-index:99;background:#d9f1e4';
  document.body.append(canvas);
  const c = canvas.getContext('2d')!, w = new World(LEVELS[0], 7);
  const shows: [string, (p: any, t: number) => void][] = [
    ['stand', () => {}], ['walk', (p) => { p.input = { right: true }; p.body.vx = 160; p.body.x += 3; }], ['run', (p) => { p.input = { right: true }; p.body.vx = 265; p.body.x += 4.4; }],
    ['jump', (p) => { p.grounded = false; p.body.vy = -500; }], ['fall', (p) => { p.grounded = false; p.body.vy = 600; }],
    ['push', (p) => { p.input = { right: true }; p.pushing = true; }], ['carry', (p) => { p.holding = p.body; }],
    ['shove', (p, t) => { p.act = { kind: 'shove', at: 1 }; w.time = 1 + t * 0.14; }], ['throw', (p, t) => { p.act = { kind: 'throw', at: 1 }; w.time = 1 + t * 0.14; }], ['poke', (p, t) => { p.act = { kind: 'poke', at: 1 }; w.time = 1 + t * 0.1; }],
    ['hat', (p, t) => { p.power = ['fire', 'water', 'wind', 'spark'][p.slot % 4]; p.act = { kind: 'power', at: 1 }; w.time = 1 + t * 0.14; }],
    ['held', (p) => { p.heldBy = p; }],
  ];
  shows.forEach(([label, set], col) => w.players.forEach((p: any, row: number) => {
    const fresh = new World(LEVELS[0], 7).players[row], rig = new Rig(); fresh.grounded = true;
    w.players.forEach((q: any) => { if (q !== p) q.exited = true; });
    for (let k = 1; k <= 30; k++) {
      w.time = 5; set(fresh, k / 30); c.save(); c.globalAlpha = k === 30 ? 1 : 0; c.translate(70 + col * 123, 125 + row * 136); c.scale(2.5, 2.5);
      if (k < 30) { c.beginPath(); c.rect(0, 0, 0, 0); c.clip(); }
      drawHero(new Gfx(c, w.def.theme, 2 + k / 60), w, fresh, color(row), -1, rig); c.restore();
    }
    if (!row) { c.font = '18px sans-serif'; c.fillStyle = '#333'; c.fillText(label, 46 + col * 123, 20); }
  }));
});
await page.screenshot({ path: out });
await browser.close();
