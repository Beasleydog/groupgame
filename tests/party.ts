/**
 * npx tsx tests/party.ts <base-url> [outdir]: a real host page and three real phone pages.
 * Joins by code, walks, jumps, drops a phone, brings it back. Works against local and live.
 */
import { chromium, type Page } from 'playwright';
const [base, out] = process.argv.slice(2);
const browser = await chromium.launch({ channel: 'chrome' });
const ok = (name: string, pass: boolean, extra = '') => { console.log(pass ? 'ok  ' : 'FAIL', name, extra); if (!pass) process.exitCode = 1; };
const watch = (p: Page, who: string) => { p.on('pageerror', (e) => ok(`${who} page error`, false, e.message)); p.on('console', (m) => { if (m.type() === 'error') console.log(who, 'console:', m.text()); }); };
const host = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
watch(host, 'host');
await host.goto(`${base}/host`);
await host.waitForFunction(() => /^[A-Z]{4}$/.test(document.querySelector('.invite strong')?.textContent ?? ''));
const code = await host.textContent('.invite strong');
const roster = () => host.textContent('#roster').then((s) => s ?? '');

const phones = await Promise.all(['Ana', 'Bo', 'Cy'].map(async (name) => {
  const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
  const p = await ctx.newPage(); watch(p, name);
  await p.goto(`${base}/${code!.toLowerCase()}`);
  const fields = p.locator('input');
  await fields.last().fill(name);
  if ((await fields.count()) > 1 && !(await fields.first().inputValue())) await fields.first().fill(code!);
  await fields.last().press('Enter');
  return p;
}));
await host.waitForTimeout(4000);
const r = await roster();
ok('three phones in the lobby', ['Ana', 'Bo', 'Cy'].every((n) => r.includes(n)), r);

const shot = (n: string) => out ? host.screenshot({ path: `${out}/${n}.png`, type: 'png' }) : null;
const before = await host.screenshot();
await phones[2].keyboard.down('ArrowRight'); await host.waitForTimeout(700); await phones[2].keyboard.up('ArrowRight');
ok('a phone moves its character', !before.equals(await host.screenshot()));
await shot('party-lobby'); if (out) await phones[0].screenshot({ path: `${out}/party-phone.png` });

await host.keyboard.press('Enter'); await host.waitForTimeout(500); await shot('party-select');
await phones[1].keyboard.press('Space', { delay: 80 }); await host.waitForTimeout(800);
ok('a phone starts a level', (await host.locator('.hud').count()) === 1);
await phones[0].context().setOffline(true); await phones[0].close();
await host.waitForFunction(() => document.querySelector('#ui')?.textContent?.includes('disconnected'), undefined, { timeout: 25000 }).then(() => ok('game waits for a lost phone', true), () => ok('game waits for a lost phone', false));
await shot('party-lost');
await host.locator('button', { hasText: 'Carry on' }).click(); await host.waitForTimeout(600);
ok('carries on without them', (await host.locator('.hud').count()) === 1);
await host.keyboard.press('Escape');
await browser.close();
