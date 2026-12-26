/** npx tsx tests/shots.ts <outdir> <base-url> <name=path@seconds>...: screenshots of the host, all at once. */
import { chromium } from 'playwright';
const [out, base, ...jobs] = process.argv.slice(2);
const browser = await chromium.launch({ channel: 'chrome' });
await Promise.all(jobs.map(async (j) => {
  const [name, rest] = [j.slice(0, j.indexOf('=')), j.slice(j.indexOf('=') + 1)], at = rest.lastIndexOf('@');
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('console', (m) => { if (m.type() === 'error') console.log(name, 'console:', m.text()); });
  page.on('pageerror', (e) => console.log(name, 'ERROR', e.message));
  await page.goto(base + rest.slice(0, at));
  await page.waitForTimeout(+rest.slice(at + 1) * 1000);
  await page.screenshot({ path: `${out}/${name}.png` });
}));
await browser.close();
