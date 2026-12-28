import { it, expect, beforeEach, afterEach, vi } from 'vitest';
import { Rooms } from '../../src/server/rooms';
import { HOST_GRACE_MS, PAD_GRACE_MS, MAX_MESSAGE_BYTES, MAX_PADS } from '../../src/shared/protocol';

let rooms: Rooms;
function client() {
  const messages: any[] = [];
  const close = vi.fn();
  const c = rooms.connect({ send: (s) => messages.push(JSON.parse(s)), close }, 'local');
  return {
    ...c,
    close,
    messages,
    last: () => messages.at(-1),
    send: (x: unknown) => c.receive(JSON.stringify(x)),
  };
}
function host(data = {}) {
  const h = client();
  h.send({ t: 'host', v: 1, ...data });
  return h;
}
function join(code: string, token?: string) {
  const p = client();
  p.send({ t: 'join', code, token, v: 1, name: '   abc\n123456789  ' });
  return p;
}
beforeEach(() => {
  vi.useFakeTimers();
  rooms = new Rooms();
});
afterEach(() => {
  vi.useRealTimers();
});

it('restores a host with its roster, rejects an incorrect token and expires the room', () => {
  const h = host(),
    { code, token } = h.last(),
    p = join(code);
  h.disconnect();
  expect(p.last()).toEqual({ t: 'host-status', online: false });
  expect(host({ code, token: 'bad' }).last().code).not.toBe(code);
  const next = host({ code, token });
  expect(next.last().pads).toEqual([{ id: p.messages[0].id, name: 'abc1234567', online: true }]);
  expect(p.last().online).toBe(true);
  vi.advanceTimersByTime(HOST_GRACE_MS);
  next.disconnect();
  vi.advanceTimersByTime(HOST_GRACE_MS);
  expect(p.last().t).toBe('closed');
  expect(join(code).last().code).toBe('no-room');
});
it('reclaims, replaces and expires a seat without stale sockets changing it', () => {
  const h = host(),
    { code } = h.last(),
    p = join(code),
    { token, id } = p.last();
  p.disconnect();
  expect(h.last().pad.online).toBe(false);
  const q = join(code, token),
    r = join(code, token);
  expect(q.last().code).toBe('replaced');
  expect(q.close).toHaveBeenCalled();
  q.disconnect();
  q.send({ t: 'leave' });
  expect(r.last().id).toBe(id);
  vi.advanceTimersByTime(PAD_GRACE_MS);
  expect(rooms.stats().pads).toBe(1);
  r.disconnect();
  vi.advanceTimersByTime(PAD_GRACE_MS);
  expect(h.last()).toEqual({ t: 'pad-left', id });
});
it('protects full rooms and allows token re-entry', () => {
  const { code } = host().last();
  const p = join(code);
  for (let i = 1; i < MAX_PADS; i++) join(code);
  expect(join(code).last().code).toBe('room-full');
  expect(join(code, p.last().token).last().t).toBe('joined');
});
it('drops malformed, unauthorized and oversized data then relays both ways', () => {
  const h = host(),
    { code } = h.last(),
    p = join(code),
    { id } = p.last();
  const m = { t: 'i', s: 1, b: 4, j: 1, a: 0 };
  p.receive('{');
  p.receive(' '.repeat(MAX_MESSAGE_BYTES) + JSON.stringify({ t: 'msg', m }));
  for (const value of [
    null,
    { ...m, j: 256 },
    { ...m, b: -1 },
    { ...m, v: 101 },
    { ...m, s: 1.5 },
    { t: 'rtc', signal: { kind: 'ice', candidate: [] } },
  ])
    p.send({ t: 'msg', m: value });
  p.send({ t: 'kick', id });
  expect(h.messages).toHaveLength(2);
  p.send({ t: 'msg', m });
  expect(h.last()).toEqual({ t: 'from', id, m });
  const ping = { t: 'ping', at: 123 };
  h.send({ t: 'to', to: id, m: ping });
  expect(p.last()).toEqual({ t: 'msg', m: ping });
  h.send({ t: 'kick', id });
  expect(p.close).toHaveBeenCalled();
});
it('limits a flooding socket', () => {
  const h = host();
  for (let i = 0; i < 200; i++) h.receive('null');
  expect(h.last().code).toBe('rate-limited');
});
