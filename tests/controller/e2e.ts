import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync, existsSync } from 'node:fs';
import { chromium, type Browser } from 'playwright';
import type { Net } from '../../src/host/net';
import assert from 'node:assert/strict';

const url = 'http://127.0.0.1:5180';
const server = spawn(process.execPath, ['--import', 'tsx', 'src/server/main.ts', '--dev'], {
  env: { ...process.env, PORT: '5180' },
  stdio: ['ignore', 'pipe', 'inherit'],
});
const out = process.env.PAD_SCREENSHOTS;
let browser: Browser | undefined;
declare global {
  interface Window {
    code: string;
    net: Net;
    counts: Record<string, { direct: number; relay: number }>;
    channels: RTCDataChannel[];
  }
}
try {
  await Promise.race([
    new Promise<void>((ready) => {
      let output = '';
      server.stdout.on('data', (chunk) => {
        output += chunk;
        if (output.includes('Local http://localhost:5180')) ready();
      });
    }),
    once(server, 'exit').then(() => {
      throw Error('Server exited');
    }),
  ]);
  await fetch(url + '/health');
  browser = await chromium.launch({
    channel: existsSync(chromium.executablePath()) ? undefined : 'chrome',
    // Multicast discovery is unavailable in some local test environments.
    args: ['--disable-features=WebRtcHideLocalIpsWithMdns'],
  });
  const host = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  host.setDefaultTimeout(9000);
  await host.goto(url);
  host.on('pageerror', (e) => console.log(e.message));
  console.log(await (await fetch(url + '/api/info')).text());
  if (out) {
    mkdirSync(out, { recursive: true });
    await host.evaluate(() => document.fonts.ready);
    await host.screenshot({ path: out + '/desktop.png' });
  }
  // tsx emits a function-name helper for callbacks serialized by Playwright.
  await host.evaluate('window.__name = fn => fn');
  await host.evaluate(async () => {
    const path = '/src/host/net.ts';
    const { Net } = (await import(path)) as typeof import('../../src/host/net');
    window.counts = {};
    window.channels = [];
    const Native = window.RTCPeerConnection;
    window.RTCPeerConnection = class extends Native {
      constructor(config?: RTCConfiguration) {
        super(config);
        this.addEventListener('datachannel', (e) => window.channels.push(e.channel));
      }
    };
    const net = (window.net = new Net({
      join(s) {
        window.counts[s.id] = { direct: 0, relay: 0 };
        s.send({ t: 'you', name: s.label, color: '#ff6563', slot: 1 });
        s.send({ t: 'state', phase: 'play', action: 'Push', note: 'Get to the door!' });
      },
      room(c) {
        window.code = c;
      },
      online() {},
      menu() {},
      emote() {},
      leave() {},
    }));
    net.start();
    setInterval(() => {
      for (const s of net.phones) if (s.read().jumpPressed) window.counts[s.id][s.link!.via]++;
    }, 1000 / 60);
  });
  await host.waitForFunction(() => window.code);
  const code = await host.evaluate(() => window.code);
  const pads = await Promise.all(
    Array.from({ length: 7 }, async (_, i) => {
      const p = await browser!.newPage({ hasTouch: true, viewport: { width: 844, height: 390 } });
      p.setDefaultTimeout(7000);
      p.on('pageerror', (e) => console.error(e.message));
      await p.goto(url + '/' + code);
      if (out && !i) {
        await p.setViewportSize({ width: 390, height: 844 });
        await p.evaluate(() => document.fonts.ready);
        await p.screenshot({ path: out + '/phone.png' });
        await p.setViewportSize({ width: 844, height: 390 });
      }
      await p.fill('#name', 'Player ' + (i + 1));
      await p.click('#join');
      await p.waitForSelector('#pad');
      return p;
    }),
  );
  if (out)
    for (const [width, height] of [
      [390, 844],
      [667, 375],
      [844, 390],
    ]) {
      await pads[0].setViewportSize({ width, height });
      await pads[0].screenshot({ path: out + '/' + width + '.png' });
    }
  await host.waitForFunction(
    () => window.net.phones.length === 7 && window.net.phones.every((s) => s.link?.via === 'direct'),
  );
  console.log('7 RTC channels open');
  async function taps() {
    await Promise.all(
      pads.map(async (p) => {
        for (let i = 0; i < 50; i++) {
          await p.touchscreen.tap(710, 220);
          await p.waitForTimeout(20);
        }
      }),
    );
  }
  await taps();
  await host.waitForFunction(() =>
    Object.values(window.counts).every((s) => s.direct === 50 && s.relay === 0),
  );
  await host.evaluate(() => {
    window.channels.forEach((c) => c.close());
    // Keep the relay test on the WebSocket even if the run takes longer than the retry timer.
    Object.defineProperty(window, 'RTCPeerConnection', { value: undefined, configurable: true });
  });
  await taps();
  console.log(await host.evaluate(() => window.counts));
  await host.waitForFunction(() =>
    Object.values(window.counts).every((s) => s.direct === 50 && s.relay === 50),
  );
  const ids = await host.evaluate(() => Object.keys(window.counts));
  await pads[0].reload();
  await pads[0].waitForSelector('#pad');
  await pads[0].touchscreen.tap(710, 220);
  await host.waitForFunction(() => Object.values(window.counts).some((s) => s.relay === 51));
  assert.deepEqual(await host.evaluate(() => Object.keys(window.counts)), ids);
  console.log('Seat retained');
} finally {
  server.kill();
  await browser?.close();
}
