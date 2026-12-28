/**
 * npx tsx tests/pictures.ts <base-url> [level-id...]: the picture of each level on the "Pick a level" screen, from real play.
 * Run it for a level that is new or looks different now. Needs the dev server. Another moment: put its second in AT.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { launch } from './browser.ts';
import { LEVELS } from '../src/game/levels/index.ts';

const AT: Record<string, number> = {
  'baby-steps': 34.5,
  'stand-on-me': 68.2,
  'heave-ho': 66,
  'going-up': 89.8,
  'hat-shop': 75.6,
  'snack-time': 110.2,
  'dead-weight': 24.3,
  'hot-potato': 64,
  'nobody-move': 47.6,
  'chain-gang': 32,
  'identity-crisis': 28.1,
  'long-way-down': 32,
  'stone-cold': 32,
  'lights-out': 32,
  'air-mail': 32,
  'second-take': 32,
  'yeet': 14,
  'the-climb': 96.4,
  'graduation': 26.4,
  'lost-and-found': 66,
};
const [base, ...ids] = process.argv.slice(2), out = process.env.OUT ?? 'src/host/pictures', at = Number(process.env.AT);
mkdirSync(out, { recursive: true });
// Saved at the end: the dev server reloads its pages when a picture changes.
const done = new Map<string, string>();
const browser = await launch(), queue = LEVELS.filter((l) => !ids.length || ids.includes(l.id));
await Promise.all(Array.from({ length: 4 }, async () => {
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
  page.on('pageerror', (e) => { console.log('ERROR', e.message); process.exitCode = 1; });
  for (let l = queue.shift(); l; l = queue.shift()) {
    await page.goto(`${base}/host?level=${l.id}&n=5&bots&skip=${at || (AT[l.id] ?? 12)}`);
    await page.addStyleTag({ content: '#ui, #mute { display: none !important }' });
    await page.waitForTimeout(700);
    const png = (await page.screenshot()).toString('base64');
    // Playwright cannot write WebP, but the page can.
    const webp = await page.evaluate(async (png) => {
      const i = new Image(); i.src = 'data:image/png;base64,' + png; await i.decode();
      const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; c.getContext('2d')!.drawImage(i, 0, 0);
      return c.toDataURL('image/webp', 0.82).split(',')[1];
    }, png);
    done.set(l.id, webp);
  }
}));
await browser.close();
for (const [id, webp] of done) writeFileSync(`${out}/${id}.webp`, Buffer.from(webp, 'base64'));
