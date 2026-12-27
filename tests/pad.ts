/** npx tsx tests/pad.ts <base-url> [outdir]: every way of playing with real touches, and every menu, on a phone joined to a real host. */
import { devices } from 'playwright';
import { launch } from './browser.ts';
const [base, out] = process.argv.slice(2);
const browser = await launch();
const ok = (name: string, pass: boolean, extra: unknown = '') => { console.log(pass ? 'ok  ' : 'FAIL', name, extra); if (!pass) process.exitCode = 1; };
type P = { x: number; y: number; id: number };

async function controls(tall: boolean) {
  const tag = tall ? 'upright' : 'sideways';
  const ctx = await browser.newContext({ ...devices['iPhone 13 landscape'], viewport: tall ? { width: 390, height: 664 } : { width: 750, height: 342 } });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => ok(tag + ' page error', false, e.message));
  // As on an iPhone: the see-through switch has to let everything through.
  await p.addInitScript(() => Object.defineProperty(HTMLInputElement.prototype, 'switch', { value: true }));
  await p.goto(base + '/#controller');
  await p.waitForSelector('#pad:not([hidden])');
  await p.waitForTimeout(300);
  const cdp = await ctx.newCDPSession(p);
  const [W, H] = tall ? [664, 390] : [750, 342];
  // From the pad's own corner to the page's.
  const real = (q: P) => (tall ? { ...q, x: H - q.y, y: q.x } : q);
  const down: P[] = [];
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd') => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : down.map(real) });
  const press = async (id: number, u: number, v: number) => { down.push({ id, x: u * W, y: 62 + v * (H - 62) }); await send('touchStart'); };
  const drag = async (id: number, dx: number, dy: number, steps = 3) => { const f = down.find((d) => d.id === id)!; for (let i = 0; i < steps; i++) { f.x += dx / steps; f.y += dy / steps; await send('touchMove'); } };
  const up = async () => { down.length = 0; await send('touchEnd'); };
  const is = async (name: string, want: string) => { await p.waitForFunction((w) => document.querySelector('#note')!.textContent === w, want, { timeout: 400 }).catch(() => {}); const got = await p.textContent('#note'); ok(`${tag} ${name}`, got === want, got === want ? '' : `${got}, not ${want}`); };
  const none = 'Just trying it out';
  const use = async (name: string) => {
    await p.locator('#feel').click(); await p.waitForTimeout(80);
    if (name === 'Flick' && out) await p.screenshot({ path: `${out}/controls-${tag}.png` });
    await p.locator('#panel button', { hasText: name }).first().click(); await p.waitForTimeout(150);
    if (out) await p.screenshot({ path: `${out}/${name.toLowerCase()}-${tag}.png` });
  };
  await use('Slide');
  await press(1, 0.2, 0.5); await is('slide: landing does nothing', none);
  await drag(1, 40, 0); await is('slide: nudge right', 'Right');
  await press(2, 0.75, 0.8); await is('slide: jump on the run', 'Right + Jump');
  if (out) await p.screenshot({ path: `${out}/slide-run-${tag}.png` });
  await drag(1, -20, 0); await is('slide: turn round in the air', 'Left + Jump');
  await up(); await is('slide: lift', none);
  await press(2, 0.75, 0.15); await is('slide: action', 'Action'); await up();
  await use('Flick');
  await press(1, 0.25, 0.6); await drag(1, -30, 0); await is('flick: nudge left', 'Left');
  await drag(1, 0, -45); await is('flick: up on the run', 'Left + Jump');
  await press(2, 0.8, 0.9); await is('flick: whole right is action', 'Left + Jump + Action'); await up();
  await use('Buttons');
  await press(1, 0.1, 0.5); await is('buttons: left', 'Left');
  await drag(1, 0.25 * W, 0); await is('buttons: roll over to right', 'Right');
  await press(2, 0.7, 0.8); await is('buttons: and jump', 'Right + Jump'); await up();
  await is('buttons: lift', none);
  await use('Joystick');
  await press(1, 0.25, 0.5); await drag(1, 40, -40); await is('stick: up and right', 'Right + Jump'); await up();
  if (await p.evaluate(() => isSecureContext)) {
    await use('Tilt');
    const tip = (beta: number, gamma: number) => p.evaluate(([beta, gamma]) => dispatchEvent(new DeviceOrientationEvent('deviceorientation', { alpha: 0, beta, gamma })), [beta, gamma]);
    // Flat on a lap. The emulated page always says it is not turned.
    await tip(tall ? 15 : 0, tall ? 0 : 15); await is('tilt: right', 'Right');
    await press(1, 0.2, 0.5); await is('tilt: left thumb jumps', 'Right + Jump'); await up();
    await press(1, 0.8, 0.5); await is('tilt: right thumb acts', 'Right + Action'); await up();
    await tip(0, 0); await is('tilt: level', none);
  }
  await p.reload(); await p.waitForSelector('#pad:not([hidden])');
  ok(`${tag} remembers the choice`, (await p.getAttribute('#pad', 'data-mode')) !== 'slide');
  await ctx.close();
}

async function menus() {
  const host = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
  host.on('pageerror', (e) => ok('host error', false, e.message));
  await host.goto(base + '/host');
  await host.waitForFunction(() => /^[A-Z]{4}$/.test(document.querySelector('.invite strong')?.textContent ?? ''));
  const code = await host.textContent('.invite strong');
  const phones = await Promise.all(['Ana', 'Bo'].map(async (name) => {
    const p = await (await browser.newContext({ ...devices['iPhone 13 landscape'] })).newPage();
    p.on('pageerror', (e) => ok(name + ' error', false, e.message));
    await p.goto(`${base}/${code}`); await p.locator('#name').fill(name); await p.locator('#join').click();
    await p.waitForSelector('#note button');
    return p;
  }));
  const [ana, bo] = phones;
  const screen = (s: string) => host.waitForFunction((s) => document.querySelector<HTMLElement>('#ui')!.dataset.screen === s, s, { timeout: 5000 }).then(() => ok('host shows ' + s, true), async () => ok('host shows ' + s, false, await host.getAttribute('#ui', 'data-screen')));
  const both = async (title: string) => { for (const p of phones) await p.waitForFunction((t) => document.querySelector('#note')!.textContent === t && !document.querySelector<HTMLElement>('#panel')!.hidden, title, { timeout: 5000 }).catch(() => ok('phone shows ' + title, false)); ok('both phones show ' + title, true); await ana.waitForTimeout(500); };
  const fits = async (p: typeof ana, name: string) => { const over = await p.evaluate(() => [...document.querySelectorAll<HTMLElement>('#panel button')].filter((e) => e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1 || e.getBoundingClientRect().bottom > innerHeight).map((e) => e.textContent)); ok(name + ' fits', !over.length, over.join()); if (out) await p.screenshot({ path: `${out}/menu-${name}.png` }); };
  if (out) await ana.screenshot({ path: `${out}/menu-lobby.png` });
  await ana.locator('#note button').tap(); await screen('select'); await both('Pick a level'); await fits(ana, 'levels');
  await bo.locator('.acts button').nth(6).tap(); await fits(bo, 'levels-late');
  ok('locked levels cannot be tapped', await bo.locator('.grid button').first().isDisabled());
  ok('the other phone stays on its own page', (await ana.locator('.acts .on').textContent())!.startsWith('First'));
  await ana.locator('#menu').tap(); await screen('lobby');
  await bo.locator('#note button').tap(); await screen('select'); await both('Pick a level');
  await Promise.all([ana.locator('.grid button').first().tap(), bo.locator('.grid button').nth(1).tap()]); await screen('play');
  await bo.waitForFunction(() => document.querySelector<HTMLElement>('#panel')!.hidden); ok('the pad is back', true);
  await bo.locator('#menu').tap(); await screen('pause'); await both('Paused'); await fits(ana, 'pause');
  const volume = () => ana.locator('.rows small', { hasText: 'Volume' }).first().textContent();
  const v = await volume(); await bo.locator('button', { hasText: '−' }).tap(); await ana.waitForFunction((v) => ![...document.querySelectorAll('.rows small')].some((s) => s.textContent === v), v); ok('volume goes down on both', true, `${v} -> ${await volume()}`);
  const restart = ana.locator('button', { hasText: 'Restart' });
  await restart.tap(); await ana.waitForTimeout(300); await screen('pause'); ok('a tap does not restart', true);
  const box = (await restart.boundingBox())!, cdp = await ana.context().newCDPSession(ana);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: box.x + 40, y: box.y + 20 }] });
  await ana.waitForTimeout(500); if (out) await ana.screenshot({ path: `${out}/menu-hold.png` }); await ana.waitForTimeout(700);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await screen('play');
  await ana.locator('#menu').tap(); await both('Paused'); await bo.locator('.go').tap(); await screen('play');
  await bo.context().setOffline(true); await bo.close(); await screen('lost');
  await ana.waitForFunction(() => document.querySelector('#panel p')?.textContent === 'Bo disconnected'); await ana.waitForTimeout(500); await fits(ana, 'lost');
  await ana.locator('.go').tap(); await screen('play');
}
/** One phone with bots, to get to the end of a level. */
async function results() {
  const host = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
  await host.goto(base + '/host?bots&n=2&level=baby-steps&speed=12');
  await host.waitForSelector('#pause');
  const code = (await host.textContent('#pause'))!.slice(0, 4);
  const p = await (await browser.newContext({ ...devices['iPhone 13 landscape'] })).newPage();
  p.on('pageerror', (e) => ok('results phone error', false, e.message));
  await p.goto(`${base}/${code}`); await p.locator('#name').fill('Zoe');
  // Not before the end, or the bots would wait at the door for somebody who never moves.
  await host.waitForSelector('#prize', { timeout: 60000 }); await p.locator('#join').click();
  await p.waitForFunction(() => document.querySelector('#note')!.textContent === 'Everybody made it!', undefined, { timeout: 45000 }).then(() => ok('results on the phone', true), async () => ok('results on the phone', false, await p.textContent('#note')));
  await p.waitForTimeout(500); if (out) await p.screenshot({ path: `${out}/menu-results.png` });
  await p.locator('.go').tap(); await host.waitForFunction(() => document.querySelector<HTMLElement>('#ui')!.dataset.screen === 'play', undefined, { timeout: 4000 }).then(() => ok('next level from the phone', true), () => ok('next level from the phone', false));
}
const all = await Promise.allSettled([controls(false), controls(true), menus(), results()]);
for (const r of all) if (r.status === 'rejected') ok('finished', false, String(r.reason).slice(0, 600));
await browser.close();
