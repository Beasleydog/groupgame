import { randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import {
  CODE_ALPHABET,
  CODE_LENGTH,
  HOST_GRACE_MS,
  MAX_MESSAGE_BYTES,
  MAX_NAME,
  MAX_PADS,
  PAD_GRACE_MS,
  PROTOCOL_VERSION,
  type ErrorCode,
  type ServerToClient,
  type ClientToServer,
} from '../shared/protocol';

export interface Socket {
  send(data: string): void;
  close(): void;
}
interface Seat {
  id: string;
  token: string;
  name: string;
  socket?: Socket;
  timer?: NodeJS.Timeout;
}
interface Room {
  code: string;
  token: string;
  host?: Socket;
  seats: Map<string, Seat>;
  timer?: NodeJS.Timeout;
}

const token = () => randomBytes(16).toString('hex');
const matches = (a: string, b?: string) =>
  !!b && /^[0-9a-f]{32}$/.test(b) && timingSafeEqual(Buffer.from(a), Buffer.from(b));
export const validCode = (code: string) =>
  code.length === CODE_LENGTH && [...code].every((c) => CODE_ALPHABET.includes(c));
const clean = (name: string) =>
  [...name.replace(/[\x00-\x1f\x7f-\x9f]/g, '').trim()].slice(0, MAX_NAME).join('') || 'Player';
const info = (p: Seat) => ({ id: p.id, name: p.name, online: !!p.socket });
function send(s: Socket | undefined, m: ServerToClient) {
  s?.send(JSON.stringify(m));
}
function end(s: Socket | undefined, m: ServerToClient) {
  send(s, m);
  s?.close();
}
function broadcast(r: Room, m: ServerToClient) {
  for (const p of r.seats.values()) send(p.socket, m);
}
function remove(r: Room, p: Seat) {
  clearTimeout(p.timer);
  r.seats.delete(p.id);
  send(r.host, { t: 'pad-left', id: p.id });
  end(p.socket, { t: 'closed', reason: 'You left the game.' });
  p.socket = undefined;
}

const str = (v: unknown) => typeof v === 'string';
const uint = (n: number, max = Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(n) && n >= 0 && n <= max;
function shape(o: any, keys: string) {
  return (
    o &&
    typeof o === 'object' &&
    !Array.isArray(o) &&
    Object.keys(o).every((k) => keys.split(' ').includes(k))
  );
}
function payload(m: any, host: boolean): boolean {
  if (!m) return false;
  if (m.t === 'rtc') {
    const s = m.signal;
    if (!shape(m, 't signal') || !s) return false;
    if (s.kind !== 'ice')
      return shape(s, 'kind sdp') && s.kind === (host ? 'answer' : 'offer') && str(s.sdp);
    const c = s.candidate;
    return (
      shape(s, 'kind candidate') &&
      (c === null ||
        (shape(c, 'candidate sdpMid sdpMLineIndex usernameFragment') &&
          (c.candidate === undefined || str(c.candidate)) &&
          (c.sdpMid == null || str(c.sdpMid)) &&
          (c.sdpMLineIndex == null || uint(c.sdpMLineIndex, 65535)) &&
          (c.usernameFragment == null || str(c.usernameFragment))))
    );
  }
  if (m.t === (host ? 'ping' : 'pong')) return shape(m, 't at') && Number.isFinite(m.at);
  if (host)
    switch (m.t) {
      case 'you':
        return shape(m, 't name color slot') && str(m.name) && str(m.color) && uint(m.slot);
      case 'state':
        return (
          shape(m, 't phase action note secret team') &&
          ['lobby', 'menu', 'play', 'dead', 'done', 'wait'].includes(m.phase) &&
          (m.action === null || str(m.action)) &&
          (m.note === undefined || str(m.note)) &&
          (m.secret === undefined || str(m.secret)) &&
          (m.team === undefined || uint(m.team, 1))
        );
      case 'menu':
        return shape(m, 't id menu') && uint(m.id) && (m.menu === null || (typeof m.menu === 'object' && str(m.menu.kind)));
      case 'world':
        return shape(m, 't d') && str(m.d);
      case 'buzz':
        return (
          shape(m, 't ms') && (Array.isArray(m.ms) ? m.ms : [m.ms]).every((n: number) => uint(n, 10000))
        );
      default:
        return false;
    }
  switch (m.t) {
    case 'menu':
      return shape(m, 't');
    case 'watch':
      return shape(m, 't id') && uint(m.id);
    case 'pick':
      return shape(m, 't menu id') && uint(m.menu) && uint(m.id, 999);
    case 'profile':
      return shape(m, 't name') && str(m.name);
    case 'emote':
      return shape(m, 't id') && uint(m.id, 5);
    case 'i':
      return shape(m, 't s b v j a') && (m.v === undefined || uint(m.v, 100)) && uint(m.s) && uint(m.b, 15) && uint(m.j, 255) && uint(m.a, 255);
    default:
      return false;
  }
}
function valid(x: any): x is ClientToServer {
  switch (x?.t) {
    case 'host':
    case 'join':
      return (
        shape(x, x.t === 'host' ? 't v code token' : 't v code token name') &&
        uint(x.v) &&
        (x.token === undefined || str(x.token)) &&
        (x.t === 'host' ? x.code === undefined || str(x.code) : str(x.code) && str(x.name))
      );
    case 'kick':
      return shape(x, 't id') && str(x.id);
    case 'leave':
      return shape(x, 't');
    case 'msg':
      return shape(x, 't m') && payload(x.m, false);
    case 'to':
      return shape(x, 't to m') && str(x.to) && payload(x.m, true);
    default:
      return false;
  }
}

export class Rooms {
  private live = new Map<string, Room>();
  private attempts = new Map<string, number>();
  private minute = 0;
  stats() {
    let pads = 0;
    for (const r of this.live.values()) for (const p of r.seats.values()) if (p.socket) pads++;
    return { rooms: this.live.size, pads };
  }
  private limited(key: string, cap: number) {
    const minute = Math.floor(Date.now() / 60000);
    if (minute !== this.minute) {
      this.minute = minute;
      this.attempts.clear();
    }
    const n = (this.attempts.get(key) ?? 0) + 1;
    this.attempts.set(key, n);
    return n > cap;
  }
  connect(socket: Socket, ip: string) {
    let room: Room | undefined,
      seat: Seat | undefined,
      closed = false;
    const times: number[] = [];
    function fail(code: ErrorCode, message: string) {
      closed = true;
      end(socket, { t: 'error', code, message });
    }
    const limit = () => fail('rate-limited', 'Too many attempts. Try again in a minute.');
    const current = () => (seat ? seat.socket === socket : room?.host === socket);
    const disconnect = () => {
      closed = true;
      if (!room || !current()) return;
      const r = room,
        p = seat;
      if (p) {
        p.socket = undefined;
        send(r.host, { t: 'pad', pad: info(p) });
        p.timer = setTimeout(() => remove(r, p), PAD_GRACE_MS);
      } else {
        r.host = undefined;
        broadcast(r, { t: 'host-status', online: false });
        r.timer = setTimeout(() => {
          this.live.delete(r.code);
          for (const pad of r.seats.values()) {
            clearTimeout(pad.timer);
            end(pad.socket, { t: 'closed', reason: 'The host disconnected.' });
            pad.socket = undefined;
          }
        }, HOST_GRACE_MS);
      }
    };
    const receive = (raw: string) => {
      if (closed) return;
      const now = Date.now();
      while (times.length && times[0] <= now - 1000) times.shift();
      if (times.length >= 200) {
        disconnect();
        return limit();
      }
      times.push(now);
      if (Buffer.byteLength(raw) > MAX_MESSAGE_BYTES) return;
      let x: unknown;
      try {
        x = JSON.parse(raw);
      } catch {
        return;
      }
      if (!valid(x)) return;
      if (!room) {
        if (x.t !== 'host' && x.t !== 'join') return fail('bad-message', 'Join a room first.');
        if (x.v !== PROTOCOL_VERSION) return fail('version', 'Reload to get the latest version.');
        let code = x.code?.toUpperCase() ?? '';
        let r = this.live.get(code);
        if (x.t === 'host') {
          if (!r || !matches(r.token, x.token)) {
            if (this.live.size >= 1000 || this.limited('host' + ip, 30)) return limit();
            do {
              code = Array.from(
                { length: CODE_LENGTH },
                () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)],
              ).join('');
            } while (this.live.has(code));
            r = { code, token: token(), seats: new Map() };
            this.live.set(code, r);
          }
          clearTimeout(r.timer);
          const old = r.host;
          r.host = socket;
          room = r;
          end(old, { t: 'error', code: 'replaced', message: 'Game opened on another screen.' });
          send(socket, { t: 'hosted', code, token: r.token, pads: Array.from(r.seats.values(), info) });
          broadcast(r, { t: 'host-status', online: true });
        } else {
          const previous = r && [...r.seats.values()].find((p) => matches(p.token, x.token));
          if (!r || (!previous && r.seats.size >= MAX_PADS)) {
            if (this.limited('join' + ip, 90)) return limit();
            return r
              ? fail('room-full', 'This room is full.')
              : fail('no-room', 'Room not found. Check the code on the big screen.');
          }
          const p: Seat = previous ?? {
            id: randomBytes(8).toString('hex'),
            name: clean(x.name),
            token: token(),
          };
          clearTimeout(p.timer);
          const old = p.socket;
          p.socket = socket;
          room = r;
          seat = p;
          r.seats.set(p.id, p);
          end(old, { t: 'error', code: 'replaced', message: 'Controller opened in another tab.' });
          send(socket, { t: 'joined', code, id: p.id, token: p.token, hostOnline: !!r.host });
          send(r.host, { t: 'pad', pad: info(p) });
        }
        return;
      }
      if (!current()) return;
      if (seat) {
        if (x.t === 'leave') return remove(room, seat);
        if (x.t !== 'msg') return;
        if (x.m.t === 'profile') seat.name = x.m.name = clean(x.m.name);
        send(room.host, { t: 'from', id: seat.id, m: x.m });
      } else if (x.t === 'kick') {
        const p = room.seats.get(x.id);
        if (p) remove(room, p);
      } else if (x.t === 'to') {
        if (x.to === '*') broadcast(room, { t: 'msg', m: x.m });
        else send(room.seats.get(x.to)?.socket, { t: 'msg', m: x.m });
      }
    };
    return { receive, disconnect };
  }
}
