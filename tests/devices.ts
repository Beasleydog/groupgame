/** npx tsx tests/devices.ts <base-url> [outdir]: a phone that hosts and plays, a computer that joins with the code, and a computer that hosts. */
import { devices } from 'playwright';
import { launch } from './browser.ts';
const [base, out] = process.argv.slice(2);
const browser = await launch();
const ok = (name: string, pass: boolean, extra: unknown = '') => { console.log(pass ? 'ok  ' : 'FAIL', name, extra); if (!pass) process.exitCode = 1; };
const phone = await browser.newContext({ ...devices['iPhone 13 landscape'] });
const host = await phone.newPage();
host.on('pageerror', (e) => ok('phone host error', false, e.message));
await host.goto(base + '/host');
await host.waitForFunction(() => /^[A-Z]{4}$/.test(document.querySelector('.invite strong')?.textContent ?? ''));
const code = await host.textContent('.invite strong');
const shot = async (p: typeof host, name: string) => { if (out) await p.screenshot({ path: `${out}/${name}.png` }); };
const people = (p: typeof host) => p.locator('.person').count();
const screen = (p: typeof host, s: string) => p.waitForFunction((s) => document.querySelector<HTMLElement>('#ui')!.dataset.screen === s, s, { timeout: 5000 }).then(() => ok('screen ' + s, true), () => ok('screen ' + s, false));
await shot(host, 'phone-host-lobby');
const cdp = await phone.newCDPSession(host);
const { width: W, height: H } = host.viewportSize()!;
type Point = { x: number; y: number; id: number };
const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', ...touchPoints: Point[]) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
await touch('touchStart', { x: W * 0.2, y: H * 0.8, id: 1 }); await touch('touchEnd');
await host.waitForTimeout(200); await shot(host, 'phone-host-name');
ok('it asks the phone host for a name', await host.isVisible('#namer')); await host.fill('#who', 'Mo'); await host.tap('#namer button');
ok('and uses it', /Mo/.test((await host.textContent('#roster'))!));
ok('touching the phone host joins', (await people(host)) === 1, await host.textContent('#roster'));

const desk = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
desk.on('pageerror', (e) => ok('computer error', false, e.message));
await desk.goto(`${base}/${code}`);
await desk.fill('#name', 'Ana'); await desk.press('#name', 'Enter');
await desk.waitForSelector('#pad:not([hidden])');
ok('a computer shows keys', await desk.isVisible('#keys') && !(await desk.isVisible('#stick')));
for (const [key, bit] of [['a', 1], ['ArrowRight', 2], ['w', 4], ['Space', 4], ['e', 8]] as const) {
  await desk.keyboard.down(key);
  ok('key ' + key, await desk.locator(`#keys .down[data-bit="${bit}"]`).count() > 0);
  await desk.keyboard.up(key);
}
/** The game is on show, and it is a picture of something. */
const sees = (p = desk) => p.waitForFunction(() => { const c = document.querySelector<HTMLCanvasElement>('#game')!; if (c.clientHeight < 200 || document.querySelector('.video')) return false; const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data, seen = new Set<number>(); for (let i = 0; i < d.length; i += 3996) seen.add((d[i] << 16) | (d[i + 1] << 8) | d[i + 2]); return seen.size > 5; }, null, { timeout: 15000 }).then(() => true, () => false);
ok('the computer sees the game', await sees());
await shot(desk, 'computer-pad');
await desk.setViewportSize({ width: 600, height: 800 }); await shot(desk, 'computer-pad-tall'); await desk.setViewportSize({ width: 1280, height: 720 });
await host.waitForTimeout(300); ok('both are in', (await people(host)) === 2);
await host.tap('#pick'); await screen(host, 'select'); await shot(host, 'phone-host-levels'); await host.waitForTimeout(500); await shot(desk, 'computer-levels');
await host.tap('.card.selected'); await screen(host, 'play');
await host.waitForTimeout(2800);
await touch('touchStart', { x: W * 0.2, y: H * 0.8, id: 1 }); await touch('touchMove', { x: W * 0.2 + 55, y: H * 0.8, id: 1 });
await desk.keyboard.down('d'); await host.waitForTimeout(700); await shot(host, 'phone-host-play'); await shot(desk, 'computer-play');
const look = (p: typeof host) => p.evaluate(() => document.querySelector<HTMLCanvasElement>('#game')!.toDataURL().length);
const before = await look(desk); await desk.waitForTimeout(500); ok('and it moves', (await look(desk)) !== before);
await touch('touchStart', { x: W * 0.2 + 55, y: H * 0.8, id: 1 }, { x: W * 0.7, y: H * 0.6, id: 2 });
ok('action half works while running', await host.locator('.act.down').count() === 1);
await touch('touchEnd'); await desk.keyboard.up('d');
ok('faces are there', await host.locator('#faces button').first().isVisible()); await host.locator('#faces button').first().tap();
await desk.keyboard.press('Escape'); await screen(host, 'pause'); await desk.waitForTimeout(300); await shot(desk, 'computer-pad-menu');
await host.tap('[data-i="0"]'); await screen(host, 'play');
await desk.reload(); ok('and again after a reload', await sees());
// Two more, halfway: one that only gets through by way of the server, and one that keeps getting it wrong.
const late = async (name: string, script: () => void) => {
  const p = await (await browser.newContext({ viewport: { width: 1100, height: 700 } })).newPage();
  p.on('pageerror', (e) => ok(name + ' error', false, e.message));
  await p.addInitScript(script);
  await p.goto(`${base}/${code}`); await p.fill('#name', name); await p.press('#name', 'Enter');
  await p.waitForSelector('#pad:not([hidden])');
  return p;
};
const far = await late('Far', () => { delete (window as any).RTCPeerConnection; });
ok('sees it without a direct connection', await sees(far)); await far.waitForTimeout(1500); await shot(far, 'computer-far');
const odd = await late('Odd', () => { const parse = JSON.parse; JSON.parse = (t: string, r?: any) => { const m = parse(t, r); if (Array.isArray(m?.o)) for (const o of m.o) if (o[0] === 'h') o[1][0] += 500; return m; }; });
ok('gets a video when it is not the same game', await odd.waitForFunction(() => { const v = document.querySelector<HTMLVideoElement>('.video.seen #screen'); return !!v && v.videoWidth > 1000 && v.currentTime > 0.3; }, null, { timeout: 20000 }).then(() => true, () => false)); await shot(odd, 'computer-video');
await host.tap('#pause'); await screen(host, 'pause');

const pc = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
pc.on('pageerror', (e) => ok('computer host error', false, e.message));
await pc.goto(base + '/host'); await pc.waitForSelector('#roster', { state: 'attached' });
await pc.keyboard.press('Space'); await pc.waitForTimeout(200);
ok('Space joins a computer host', (await people(pc)) === 1); await shot(pc, 'computer-host');
// Letters that also move, add people, restart and so on are only letters here.
const says = async (what: string, name: string, n = 1) => { const got = (await pc.textContent('#roster'))!; ok(what, got.includes(name) && !got.includes('WASD') && (await people(pc)) === n && await pc.isHidden('#namer'), got); };
await pc.keyboard.type('Wendi NFR'); await pc.keyboard.press('Enter'); await says('typing a name and Enter', 'Wendi NFR');
await pc.keyboard.press('ArrowUp'); await pc.keyboard.type('Bo'); await pc.keyboard.press('Enter'); await says('a second person has their own', 'Bo', 2);
await pc.waitForTimeout(1100); await pc.click('.person'); await pc.fill('#who', 'Zed'); await pc.click('#namer button'); await says('clicking it changes it', 'Zed', 2); await shot(pc, 'computer-host-named');
await pc.reload(); await pc.waitForSelector('#roster', { state: 'attached' }); await pc.keyboard.press('w'); await pc.waitForTimeout(200); await says('remembered, without asking', 'Zed');
await pc.keyboard.press('Enter'); await screen(pc, 'select'); await pc.waitForTimeout(300); await pc.keyboard.press('w'); await screen(pc, 'play');
await browser.close();
