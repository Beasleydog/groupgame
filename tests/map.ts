/** npx tsx tests/map.ts <outdir> <base-url> [n] [level-id...]: each whole level as one picture, both dimensions. Needs the dev server. */
import { mkdirSync, writeFileSync } from 'node:fs';
import { launch } from './browser.ts';
const [out, base, n = '4', ...ids] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1900, height: 1000 } });
page.on('pageerror', (e) => console.log('ERROR', e.message));
// tsx names functions through a helper the page does not have.
await page.addInitScript('globalThis.__name = (f) => f');
await page.goto(base + '/host');
await page.waitForTimeout(1500);
const levels: string[] = await page.evaluate(() => import(/* @vite-ignore */ '/src/game/levels/index.ts' as string).then((m) => m.LEVELS.map((l: any) => l.id)));
for (const id of levels.filter((l) => !ids.length || ids.includes(l))) {
  const png = await page.evaluate(async ([id, n]) => {
    const [{ Gfx }, { World }, { LEVELS }, { color }, { drawHero }] = await Promise.all(['/src/game/core/gfx.ts', '/src/game/core/world.ts', '/src/game/levels/index.ts', '/src/host/renderer.ts', '/src/host/hero.ts'].map((p) => import(/* @vite-ignore */ p)));
    const w = new World(LEVELS.find((l: any) => l.id === id), +n);
    for (let i = 0; i < 20; i++) w.step([]);
    const canvas = document.createElement('canvas'), c = canvas.getContext('2d')!;
    // Rows of 100 tiles.
    const ROW = 4000, k = 1900 / ROW, dims = w.def.otherSide ? [0, 1] : [0], rows: { x: number; top: number; h: number; dim: number }[] = [];
    for (let x = 0; x < w.level.bounds.right; x += ROW) {
      const ys = w.level.solids.filter((s: any) => s.x < x + ROW && s.x + s.w > x && s.h > 800 && s.h < 1000).map((s: any) => s.y);
      if (!ys.length) continue; // Bounds include padding beyond the last floor.
      const top = Math.min(...ys) - 330, h = Math.max(...ys) - top + 110;
      for (const dim of dims) rows.push({ x, top, h, dim });
    }
    canvas.width = 1900; canvas.height = rows.reduce((a, r) => a + r.h * k + 6, 0);
    let y = 0;
    for (const r of rows) {
      const theme = r.dim ? w.def.otherSide : w.def.theme, g = new Gfx(c, theme, w.time);
      g.dim = w.def.otherSide ? r.dim : undefined; g.hue = color;
      c.save(); c.beginPath(); c.rect(0, y, 1900, r.h * k); c.clip(); c.fillStyle = theme.sky; c.fillRect(0, y, 1900, r.h * k);
      c.translate(0, y); c.scale(k, k); c.translate(-r.x, -r.top);
      const seen = (o: any) => o.dim === undefined || o.dim === r.dim || !w.def.otherSide, sorted = [...w.entities].sort((a: any, b: any) => a.z - b.z).filter(seen);
      for (const e of sorted) if (e.z < 22) { c.save(); e.draw(g, w); c.restore(); }
      for (const s of w.level.solids) if (seen(s) && s.h < 2000) { g.box(s.x, s.y, s.w, s.h, s.oneWay ? theme.trim : theme.ground, 4, 4); if (!s.oneWay) g.box(s.x, s.y, s.w, Math.min(13, s.h), theme.trim, 4, 3); }
      for (const e of sorted) if (e.z >= 22) { c.save(); e.draw(g, w); c.restore(); }
      if (!r.dim) for (const p of w.players) { c.save(); c.translate(p.body.cx, p.body.bottom); drawHero(g, w, p, color(p.slot), -1); c.restore(); }
      c.restore(); y += r.h * k + 6;
    }
    // Capture the drawing directly, without the live lobby or viewport clipping.
    return canvas.toDataURL().split(',')[1];
  }, [id, n]);
  writeFileSync(`${out}/map-${id}.png`, Buffer.from(png, 'base64'));
}
await browser.close();
