import { it, expect, vi, afterEach } from 'vitest';
import { Save } from '../../src/host/save';
import { Net } from '../../src/host/net';
import { Gamepads, decode } from '../../src/host/input/gamepads';
import { Keyboard } from '../../src/host/input/keyboard';
import type { PlayerSource } from '../../src/host/source';
import { skipper, step } from '../../src/host/skip';

function storage(initial = '') {
  let data = initial;
  return {
    getItem: () => data,
    setItem: (_: string, v: string) => {
      data = v;
    },
  } as unknown as Storage;
}
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
it('remembers how often everybody died, by name', () => {
  const store = storage('null');
  new Save(store).died('Ana'); new Save(store).died(' ana ');
  expect(new Save(store).toll('ANA')).toBe(2);
  expect(new Save(store).toll('Bo')).toBe(0);
});
it('survives corrupt and full storage and retains bests by group size', () => {
  const store = storage('not json');
  const save = new Save(store);
  expect(save.settings.mode).toBe('together');
  save.played('unknown');
  save.finish('a', 2, 32, 3);
  expect(save.finish('a', 2, 34, 2).newBest).toBe(false);
  expect(save.finish('a', 7, 34, 2).newBest).toBe(true);
  save.addDeath('__proto__');
  const next = new Save(store);
  expect(next.unlocked(['a', 'b', 'c', 'd'])).toBe(3);
  expect(next.level('unknown').plays).toBe(1);
  expect(next.level('a')).toMatchObject({ fewestDeaths: 2, best: { 2: 32, 7: 34 } });
  expect(next.totals.blamed['__proto__']).toBe(1);
  store.setItem = () => {
    throw Error('quota');
  };
  expect(() => next.reset()).not.toThrow();
});
class FakeSocket {
  static latest: FakeSocket;
  readyState = 1;
  onopen = () => {};
  onmessage = (_e: { data: string }) => {};
  sent: any[] = [];
  constructor() {
    FakeSocket.latest = this;
  }
  send(raw: string) {
    this.sent.push(JSON.parse(raw));
  }
  message(data: unknown) {
    this.onmessage({ data: JSON.stringify(data) });
  }
}
class Peer {
  static latest: Peer;
  constructor() {
    Peer.latest = this;
  }
  remoteDescription?: object;
  localDescription = { sdp: 'answer' };
  ondatachannel = (_e: unknown) => {};
  async setRemoteDescription(s: object) {
    this.remoteDescription = s;
  }
  async createAnswer() {
    return this.localDescription;
  }
  async setLocalDescription() {}
  close() {}
}
function events() {
  return {
    join: vi.fn(),
    leave: vi.fn(),
    emote: vi.fn(),
    menu: vi.fn(),
    room: vi.fn(),
    online: vi.fn(),
  };
}
function host() {
  vi.useFakeTimers();
  vi.stubGlobal('location', { protocol: 'http:', host: 'localhost' });
  vi.stubGlobal('sessionStorage', storage());
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ json: async () => ({ joinUrl: 'local' }) }));
  vi.stubGlobal('WebSocket', FakeSocket);
  vi.stubGlobal('RTCPeerConnection', Peer);
  const e = events(),
    net = new Net(e);
  net.start();
  const ws = FakeSocket.latest;
  ws.onopen();
  const pad = { name: 'Alex', id: 'p', online: true };
  ws.message({ t: 'hosted', code: 'BCDF', token: 'test', pads: [pad] });
  const from = (m: unknown) => ws.message({ t: 'from', id: 'p', m });
  const input = (s: number, j: number, b = 0) => from({ t: 'i', s, b, j, a: j });
  return { ws, p: net.phones[0], input, e, from, pad };
}
it('resumes the room on refresh and replays state on reconnect', () => {
  const { p, ws, e, pad } = host();
  p.send({ t: 'state', phase: 'play', action: 'Push' });
  ws.message({ t: 'pad', pad: { ...pad, online: false } });
  expect(p.connected).toBe(false);
  ws.message({ t: 'pad', pad });
  expect(e.join).toHaveBeenCalledOnce();
  expect(ws.sent.at(-1).m.action).toBe('Push');
  new Net(e).start();
  FakeSocket.latest.onopen();
  expect(FakeSocket.latest.sent[0]).toMatchObject({ code: 'BCDF', token: 'test' });
});
it('wraps, caps queued presses and ignores counter reset and stale packets', () => {
  const { input, p } = host();
  input(1, 255);
  input(2, 0);
  expect(p.read().jumpPressed).toBe(true);
  input(3, 20);
  input(4, 0);
  input(2, 5);
  expect(Array.from({ length: 4 }, () => p.read().actionPressed)).toEqual([true, true, true, false]);
  input(5, 30);
  for (let i = 0; i < 3; i++) p.read();
  input(6, 0, 2);
  expect(p.read()).toMatchObject({ right: true, jumpPressed: false });
  vi.advanceTimersByTime(1501);
  expect(p.read().right).toBe(false);
});
it('passes on how hard a stick is pushed, and takes a phone that does not say for flat out', () => {
  const { p, from } = host();
  from({ t: 'i', s: 1, b: 2, v: 40, j: 0, a: 0 });
  expect(p.read()).toMatchObject({ right: true, pace: 0.4 });
  from({ t: 'i', s: 2, b: 2, v: 900, j: 0, a: 0 });
  expect(p.read().pace).toBe(0.4);
  from({ t: 'i', s: 3, b: 2, j: 0, a: 0 });
  expect(p.read().pace).toBe(1);
});
it('merges RTC and relay packets in sequence order', async () => {
  const { p, input, from, ws } = host();
  input(1, 0);
  from({ t: 'rtc', signal: { kind: 'offer', sdp: 'offer' } });
  await vi.advanceTimersByTimeAsync(1);
  expect(ws.sent.at(-1).m.signal.kind).toBe('answer');
  const channel = { label: 'input', onmessage: (_e: unknown) => {} };
  Peer.latest.ondatachannel({ channel });
  channel.onmessage({ data: JSON.stringify({ t: 'i', s: 4, j: 1, b: 4, a: 0 }) });
  input(3, 2);
  expect(p.read().jumpPressed).toBe(true);
  expect(p.read().jumpPressed).toBe(false);
  expect(p.link?.via).toBe('direct');
  input(5, 2);
  expect(p.read().jumpPressed).toBe(true);
});
it('splits and rejoins a pad and resumes the same seat after unplugging', () => {
  const e = events(),
    pads = new Gamepads(e);
  const fake = {
    index: 1,
    id: 'Xbox',
    mapping: 'standard',
    axes: [-1, 0, 1],
    buttons: Array.from({ length: 16 }, () => ({ pressed: false })),
  } as unknown as Gamepad;
  let devices = [fake];
  vi.stubGlobal('navigator', { getGamepads: () => devices });
  const press = (...indices: number[]) => {
    fake.buttons.forEach((b, i) => Object.assign(b, { pressed: indices.includes(i) }));
    pads.poll();
  };
  press(0);
  const original = pads.sources[0];
  press(4, 5);
  press();
  expect(pads.sources.map((s) => s.read())).toMatchObject([{ left: true }, { right: true }]);
  // Both halves can react: some doors ask for it.
  press(13);
  press();
  press(1);
  press();
  press(1);
  expect(e.emote.mock.calls.map((c) => [pads.sources.indexOf(c[0]), c[1]])).toEqual([[0, 0], [1, 0], [1, 1]]);
  press();
  press(4, 5);
  press();
  expect(pads.sources).toHaveLength(1);
  devices = [];
  pads.poll();
  expect(original.connected).toBe(false);
  devices = [fake];
  pads.poll();
  expect(pads.sources[0]).toBe(original);
  expect(original.connected).toBe(true);
  press(4, 2);
  expect(e.emote).toHaveBeenCalledWith(original, 2);
  expect(e.leave).toHaveBeenCalledOnce();
});
it('decodes a raw hat and a horizontal standard Joy-Con', () => {
  const raw = { id: '057e 2006', axes: [0, 0, 0, 0, 0, 0, 0, 0, 0, 5 / 7], buttons: [], mapping: '' };
  expect(decode(raw as unknown as Gamepad)).toMatchObject({ label: 'Joy-Con (left)', single: 1 });
  expect(decode({ ...raw, mapping: 'standard', axes: [1, 0] } as unknown as Gamepad).single).toBe(2);
});
it('joins keyboard seats independently and releases on blur', () => {
  const e = events(),
    target = new EventTarget(),
    keyboard = new Keyboard(e, target as Window);
  const key = (code: string) => target.dispatchEvent(Object.assign(new Event('keydown'), { code }));
  key('Escape');
  expect(e.menu).not.toHaveBeenCalled();
  key('KeyW');
  key('ArrowUp');
  key('KeyI');
  expect(keyboard.sources).toHaveLength(3);
  const p: PlayerSource = keyboard.sources[0];
  expect(p.read().jumpPressed).toBe(true);
  key('Digit3');
  expect(e.emote).toHaveBeenLastCalledWith(p, 2);
  key('KeyS');
  expect(e.emote).toHaveBeenLastCalledWith(p, 0);
  target.dispatchEvent(new Event('blur'));
  expect(p.read().jump).toBe(false);
});
it('lets one name skip ahead, on a phone only, and leaves everybody else where they are', () => {
  for (const label of ['Sam', ' sam ', 'SAM']) expect(skipper({ kind: 'phone', label })).toBe(true);
  expect(skipper({ kind: 'phone', label: 'Samir' })).toBe(false);
  expect(skipper({ kind: 'keyboard', label: 'Sam' })).toBe(false);
  expect(skipper()).toBe(false);
  // Levels 0 to 2, and 9 for the lobby. Somebody else left the screen on 5.
  const stops = [0, 1, 2, 9];
  expect([step(stops, 1, 1), step(stops, 2, 1), step(stops, 9, 1), step(stops, 0, -1)]).toEqual([2, 9, 9, 0]);
  expect([step(stops, 5, -1), step(stops, 5, 1)]).toEqual([2, 9]);
});
