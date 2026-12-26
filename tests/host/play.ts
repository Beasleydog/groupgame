// Run against a local production server. The solver plans keys, but every input goes
// through a real keyboard listener or the phone page and the relay.
import { chromium, type Page } from 'playwright';
import { existsSync } from 'node:fs';
import assert from 'node:assert/strict';
import { World } from '../../src/game/core/world';
import { LEVELS } from '../../src/game/levels';
import { BotCrew } from '../../src/game/bots/bot';
import { SOLVERS } from '../../src/game/bots/solvers';
import { NO_INPUT, type Input } from '../../src/game/core/input';

const url = process.env.TEST_URL ?? 'http://127.0.0.1:5181';
const browser = await chromium.launch({
  channel: existsSync(chromium.executablePath()) ? undefined : 'chrome',
});
const host = await browser.newPage();
const errors: string[] = [];
declare global {
  interface Window {
    advance: (steps: number) => void;
  }
}
try {
  // Deterministic frame clock allows a key transition to traverse the socket before the next tick.
  await host.addInitScript(() => {
    let queue: FrameRequestCallback[] = [],
      t = 0;
    window.requestAnimationFrame = (fn) => queue.push(fn);
    window.advance = (n) => {
      if (!t) t = performance.now() + 100;
      while (n-- > 0) {
        t += 16.667;
        const q = queue;
        queue = [];
        q.forEach((fn) => fn(t));
      }
    };
  });
  host.on('pageerror', (e) => errors.push(e.message));
  await host.goto(url + '/host');
  await host.waitForSelector('.invite img', { state: 'attached' });
  const code = await host.locator('strong').textContent();
  const pages: Page[] = [];
  for (const name of ['Sam', 'Alex']) {
    const p = await browser.newPage({ viewport: { width: 844, height: 390 }, hasTouch: true });
    await p.addInitScript(() =>
      Object.defineProperty(window, 'RTCPeerConnection', { value: undefined }),
    );
    p.on('pageerror', (e) => errors.push(e.message));
    await p.goto(url + '/' + code);
    await p.fill('#name', name);
    await p.keyboard.press('Enter');
    await p.waitForSelector('#pad');
    pages.push(p);
  }
  pages.push(host);
  async function advance(n: number) {
    await host.waitForTimeout(22);
    await host.evaluate((n) => window.advance(n), n);
  }
  await host.keyboard.press('w');
  await advance(5);
  assert.equal(await host.locator('.person').count(), 3);
  await host.keyboard.press('Enter');
  await pages[0].touchscreen.tap(710, 220);
  await advance(1);
  const screen = () => host.locator('#ui').getAttribute('data-screen');
  assert.equal(await screen(), 'play');
  await host.keyboard.press('Escape');
  assert.equal(await screen(), 'pause');
  await pages[1].touchscreen.tap(710, 220);
  await advance(1);
  assert.equal(await screen(), 'play');

  const def = LEVELS[0];
  const bits = (i: Input) =>
    Number(i.left) + 2 * Number(i.right) + 4 * Number(i.jump) + 8 * Number(i.action);
  let current = [0, 0, 0];
  async function keys(values: number[]) {
    await Promise.all(
      pages.map(async (p, i) => {
        const changed = values[i] ^ current[i];
        if (!changed) return;
        await p.evaluate(
          ({ changed, b, host }) => {
            (host
              ? ['KeyA', 'KeyD', 'KeyW', 'KeyE']
              : ['ArrowLeft', 'ArrowRight', 'Space', 'KeyE']
            ).forEach((code, k) => {
              if (changed & (1 << k))
                window.dispatchEvent(new KeyboardEvent(b & (1 << k) ? 'keydown' : 'keyup', { code }));
            });
          },
          { changed, b: values[i], host: p === host },
        );
      }),
    );
    current = values;
  }
  // Walk the front player into the first gap instead of jumping over it.
  for (const fail of [true, false]) {
    const w = new World(def, 3),
      crew = new BotCrew(w, SOLVERS[def.id](3));
    let pending = 0;
    for (let i = 0; i < 2000 && w.phase === 'play'; i++) {
      const input = crew.inputs();
      if (fail && w.players[2].body.cx > 360) input[2] = { ...NO_INPUT, right: true };
      const next = input.map(bits);
      if (next.some((b, k) => b !== current[k])) {
        if (pending) await advance(pending);
        pending = 0;
        await keys(next);
      }
      pending++;
      w.step(input);
      w.drainEvents();
    }
    await advance(pending);
    await keys([0, 0, 0]);
    if (fail) {
      assert.equal(w.phase, 'dying');
      console.log(await host.locator('#banner').innerText());
      assert.match(await host.locator('.hud').innerText(), /1 death/);
      await advance(110);
      await host.keyboard.press('r');
    } else assert.equal(w.phase, 'won');
  }
  console.log(await host.locator('#ui').innerText());
  assert.equal(await screen(), 'results');
  await pages[1].touchscreen.tap(710, 220);
  await advance(2);
  assert.equal(await screen(), 'play');
  assert.equal(await host.locator('#hint h2').innerText(), LEVELS[1].name);
  assert.deepEqual(errors, []);
  console.log('Next level reached');
} finally {
  await browser.close();
}
