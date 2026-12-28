/** npx tsx tests/pad.ts <base-url> [outdir]: the controls with real touches, and every menu, on a phone joined to a real host. */
import { devices } from 'playwright';
import { launch } from './browser.ts';
import { LEVELS } from '../src/game/levels/index.ts';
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
  const hop = async (name: string, pass: (o: number) => boolean) => { await p.waitForTimeout(260); const o = Number(await p.evaluate(() => getComputedStyle(document.querySelector('#hop')!).opacity)); ok(`${tag} ${name}`, pass(o), o); };
  await press(1, 0.4, 0.6); await is('landing on the right runs right', 'Right'); await hop('no jump sign yet', (o) => o === 0);
  await drag(1, -0.28 * W, 0); await is('slide across', 'Left');
  await drag(1, 0, -14); await hop('the jump sign fades in', (o) => o > 0.2 && o < 0.9); await is('but no jump yet', 'Left');
  if (out) await p.screenshot({ path: `${out}/walk-fade-${tag}.png` });
  await drag(1, 0, -20); await is('slide up on the run', 'Left + Jump'); await hop('the sign is solid', (o) => o === 1); await p.waitForTimeout(200); await is('held while the thumb is up', 'Left + Jump');
  await press(2, 0.8, 0.9); await is('the whole right is action', 'Left + Jump + Action');
  if (out) await p.screenshot({ path: `${out}/walk-jump-${tag}.png` });
  await drag(1, 0, 20); await is('down again lets go', 'Left + Action');
  await up(); await is('lift', none); if (out) await p.screenshot({ path: `${out}/walk-${tag}.png` });
  const gap = await p.evaluate(() => { const g = document.querySelector<HTMLElement>('#gap')!; return g.offsetLeft + g.offsetWidth / 2; });
  await press(1, gap / W, 0.7); await is('the gap stands still', none); await drag(1, 0, -40); await is('and jumps on the spot', 'Jump'); await up(); await p.waitForTimeout(350);
  await press(1, 0.4, 0.7); await p.waitForTimeout(60); await drag(1, 5, -40); await p.waitForTimeout(40); await up(); await is('a thumb that flies off keeps going', 'Right + Jump');
  await p.waitForTimeout(350); await is('until the jump is over', none);
  // What makes an iPhone tick while the thumb is moving: the switch beneath has to be found on its other side.
  const beneath = () => p.evaluate(() => parseFloat(document.querySelector<HTMLElement>('.under input')!.style.left));
  const top = await p.evaluate(([x, y]) => document.elementFromPoint(x, y)!.closest('.under') !== null, (({ x, y }) => [x, y])(real({ id: 0, x: 0.2 * W, y: 200 })));
  ok(`${tag} a switch lies under the thumb`, top);
  await press(1, 0.1, 0.6); await drag(1, 40, 0); await p.waitForTimeout(260);
  ok(`${tag} moving alone does not tick`, (await beneath()) === 0);
  await press(2, 0.8, 0.5); ok(`${tag} action flips it`, (await beneath()) === -3000);
  await drag(1, 6, 0); await p.waitForTimeout(200); ok(`${tag} and it stays flipped once felt`, (await beneath()) === -3000);
  await up(); await p.waitForTimeout(60); ok(`${tag} ready for the next touch`, (await beneath()) === 0);
  await press(1, 0.2, 0.6); await p.waitForTimeout(260); await press(2, 0.8, 0.5); await p.waitForTimeout(220);
  ok(`${tag} a thumb that keeps still gets no late tick`, (await beneath()) === 0); await up();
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
  const on = (t: string) => Promise.all([host.waitForFunction((t) => (document.querySelector('.shelf .selected span') ?? document.querySelector('.shelf .selected'))?.textContent === t, t, { timeout: 3000 }), ...phones.map((p) => p.waitForFunction((t) => document.querySelector('.go span')?.textContent === t, t, { timeout: 3000 }))]).then(() => ok('everywhere on ' + t, true), () => ok('everywhere on ' + t, false));
  const count = async (n: number) => ok(n + ' levels to see, and no more', await host.locator('.card').count() === n && await ana.locator('.strip button').count() === n && !/\?\?\?|\d\/\d/.test((await host.textContent('#ui'))! + await ana.textContent('#panel')));
  await count(2); await on('Baby Steps');
  await bo.locator('.arrow').nth(1).tap(); await on('Stand On Me'); if (out) await host.screenshot({ path: out + '/shelf-new.png' });
  await ana.locator('.arrow').nth(1).tap(); await on('Back to lobby'); await ana.locator('.arrow').first().tap(); await on('Stand On Me');
  await ana.locator('.strip button').first().tap(); await on('Baby Steps');
  await bo.locator('.arrow').first().tap(); await on('Baby Steps');
  await ana.locator('#menu').tap(); await screen('lobby');
  await bo.locator('#note button').tap(); await screen('select'); await both('Pick a level');
  await Promise.all([ana.locator('.go').tap(), bo.locator('.go').tap()]); await screen('play');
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
/** Far into the campaign: the level screen has to be as easy to read as on the first day. */
async function later() {
  const ids = LEVELS.slice(0, 30).map((l) => l.id), ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await ctx.addInitScript(([key, ids]) => localStorage.setItem(key as string, JSON.stringify({ version: 1, levels: Object.fromEntries((ids as string[]).map((id) => [id, { cleared: true, plays: 1, best: { 1: 61.5 }, fewestDeaths: 0 }])) })), ['groupgame.save', ids] as const);
  const host = await ctx.newPage(); host.on('pageerror', (e) => ok('later error', false, e.message));
  await host.goto(base + '/host'); await host.waitForFunction(() => /^[A-Z]{4}$/.test(document.querySelector('.invite strong')?.textContent ?? ''));
  // A keyboard joins by jumping.
  await host.keyboard.press('KeyW');
  const p = await (await browser.newContext({ ...devices['iPhone 13 landscape'] })).newPage(); p.on('pageerror', (e) => ok('later phone error', false, e.message));
  await p.goto(`${base}/${await host.textContent('.invite strong')}`); await p.locator('#name').fill('Cy'); await p.locator('#join').click(); await p.locator('#note button').tap();
  await p.waitForSelector('.strip'); await p.waitForTimeout(700);
  const now = () => host.evaluate(() => document.querySelector('.card.near span')!.textContent), wide = () => host.evaluate(() => Math.round(document.querySelector('.card.near')!.getBoundingClientRect().width));
  ok('opens on the next one', (await now()) === LEVELS[30].name, await now()); ok('and it is big', (await wide()) > 600, await wide());
  ok('32 levels to see', (await host.locator('.card').count()) === 32); ok('only the near ones are drawn', (await host.locator('.card:visible').count()) <= 5);
  ok('the strip opens there too', await p.evaluate(() => { const r = document.querySelector('.strip .on')!.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth; }));
  if (out) { await host.screenshot({ path: out + '/shelf-late.png' }); await p.screenshot({ path: out + '/shelf-phone.png' }); }
  const b = (await p.locator('.arrow').first().boundingBox())!, cdp = await p.context().newCDPSession(p);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: b.x + 40, y: b.y + 60 }] }); await p.waitForTimeout(1500);
  if (out) await host.screenshot({ path: out + '/shelf-moving.png' });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await p.waitForTimeout(400);
  const a = await now(); await p.waitForTimeout(500); const far = LEVELS.findIndex((l) => l.name === a);
  ok('holding an arrow runs, and lifting stops it', far < 26 && (await now()) === a, a);
  // A test browser may draw slowly, and it moves once every few frames. Holding on for longer must not go past the end.
  const runs = async (key: string, to: string) => { await host.keyboard.down(key); await host.waitForFunction((to) => document.querySelector('.card.near span')!.textContent === to, to, { timeout: 15000 }).catch(() => {}); await host.waitForTimeout(700); };
  await runs('KeyA', LEVELS[0].name); await host.keyboard.up('KeyA'); ok('held keys run to the first one and stop', (await now()) === LEVELS[0].name, await now());
  await runs('KeyD', LEVELS[31].name); ok('and back to the last, not out of the door', (await now()) === LEVELS[31].name && (await host.locator('.card.selected').count()) === 1, await now()); await host.keyboard.up('KeyD');
  await host.waitForTimeout(100); await host.locator('.card').nth(30).evaluate((e) => { const r = e.getBoundingClientRect(); return { x: r.right - 60, y: r.top + 80 }; }).then((q) => host.mouse.click(q.x, q.y)); await host.waitForTimeout(400); ok('a click on a neighbour goes there', (await now()) === LEVELS[30].name, await now());
  if (out) await host.screenshot({ path: out + '/shelf-click.png' });
  await host.locator('.card.selected').click(); await host.waitForSelector('.hud'); ok('a click on the big one plays it', true);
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
const all = await Promise.allSettled([controls(false), controls(true), menus(), later(), results()]);
for (const r of all) if (r.status === 'rejected') ok('finished', false, String(r.reason).slice(0, 600));
await browser.close();
