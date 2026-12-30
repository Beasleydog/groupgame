import {
  PROTOCOL_VERSION,
  WS_PATH,
  STUN,
  RTC_CHANNEL,
  WORLD_CHANNEL,
  type FeedMessage,
  type ServerToClient,
  type ClientToServer,
  type HostMessage,
  type InputPacket,
  type RtcSignal,
  type PadInfo,
} from '../shared/protocol';
import type { PlayerSource, SourceEvents } from './source';
import type { Op } from './feed';
import { Buttons } from './input/buttons';

type Events = SourceEvents & {
  room(code: string, url: string): void;
  online(up: boolean): void;
  /** Somebody chose something in the menu with this id, on their phone. */
  pick?(s: PlayerSource, menu: number, id: number): void;
  /** The big screen, for a computer that asks to see it. */
  picture?(): MediaStreamTrack | undefined;
  /** Everything it takes to get to where the world is now, for a computer that starts to follow along. */
  history?(): Op[];
};
const delta = (n: number, old: number) => {
  const d = (n - old + 256) % 256;
  // A reload can reset a high counter to zero. Only accept a wrap within the queue window.
  if (n < old && d > 3) return 0;
  return d <= 127 ? d : 0;
};
class Phone extends Buttons implements PlayerSource {
  readonly kind = 'phone';
  link: NonNullable<PlayerSource['link']> = { ms: null, via: 'relay' };
  connected = false;
  label = '';
  private last?: InputPacket;
  private returning = false;
  /** Follows along by itself, under this number, and has had this many messages. */
  private feed = { id: 0, n: 0 };
  private world?: RTCDataChannel;
  /** Has the big screen as a video. */
  watching = false;
  private when = 0;
  private peer?: RTCPeerConnection;
  private dc?: RTCDataChannel;
  private ice: RTCIceCandidateInit[] = [];
  private cache = new Map<string, HostMessage>();
  constructor(
    readonly id: string,
    private net: Net,
  ) {
    super();
  }
  update(p: PadInfo) {
    this.returning = !!this.last;
    this.connected = p.online;
    this.label = p.name;
    this.close();
    if (p.online) for (const m of this.cache.values()) this.send(m);
  }
  close() {
    this.clear();
    this.watching = false;
    this.feed.id = 0;
    this.world = undefined;
    this.dc = undefined;
    this.peer?.close();
    this.peer = undefined;
    this.ice = [];
    this.link.via = 'relay';
    this.link.ms = null;
  }
  drop() {
    this.net.kick(this.id);
  }
  send(m: HostMessage) {
    // Long, and offered often, so only when it says something new. A phone that comes back gets it again.
    const old = this.cache.get(m.t);
    if (m.t === 'menu' && old && old !== m && JSON.stringify(old) === JSON.stringify(m)) return;
    if (m.t === 'you' || m.t === 'state' || m.t === 'menu') this.cache.set(m.t, m);
    if (this.connected) this.net.send({ t: 'to', to: this.id, m });
  }
  get follows() {
    return this.connected && this.feed.id > 0;
  }
  get near() {
    return this.world?.readyState === 'open';
  }
  follow(id: number, history: Op[]) {
    this.feed = { id, n: 0 };
    this.kept = [];
    if (id) this.tell(history);
  }
  private kept: Op[] = [];
  keep(ops: Op[]) {
    // One at a time: a long history is more than fits in the arguments of a call.
    for (const op of ops) this.kept.push(op);
  }
  flush(ops: Op[]) {
    this.keep(ops);
    const all = this.kept;
    this.kept = [];
    this.tell(all);
  }
  /** In pieces small enough for the relay. Which way each goes does not matter: they are numbered. */
  tell(ops: Op[]) {
    let some: string[] = [],
      size = 0;
    const post = () => {
      const m: Omit<FeedMessage, 'o'> = { w: this.feed.id, n: this.feed.n++ };
      const d = JSON.stringify(m).slice(0, -1) + ',"o":[' + some.join() + ']}';
      some = [];
      size = 0;
      if (this.near) {
        try {
          this.world!.send(d);
          return;
        } catch {}
      }
      this.net.send({ t: 'to', to: this.id, m: { t: 'world', d } });
    };
    for (const op of ops) {
      const s = JSON.stringify(op);
      if (size && size + s.length > 6000) post();
      some.push(s);
      size += s.length + 1;
    }
    if (some.length) post();
  }
  ping() {
    if (!this.connected) return;
    const m = { t: 'ping' as const, at: performance.now() };
    if (this.dc?.readyState === 'open' && this.link.via === 'direct') {
      try {
        this.dc.send(JSON.stringify(m));
        return;
      } catch {}
    }
    this.send(m);
  }
  pong(at: number) {
    this.link.ms = Math.round(performance.now() - at);
  }
  packet(m: InputPacket, via: 'direct' | 'relay') {
    if (
      !this.connected ||
      !Number.isSafeInteger(m.s) ||
      m.s < 0 ||
      (this.last && m.s <= this.last.s) ||
      ![m.b, m.j, m.a].every((n) => Number.isInteger(n) && n >= 0 && n <= 255) ||
      m.b > 15 ||
      (m.v !== undefined && !(m.v >= 0 && m.v <= 100))
    )
      return;
    const last = this.returning && m.j === 0 && m.a === 0 ? undefined : this.last;
    this.returning = false;
    this.set(
      m.b,
      last ? delta(m.j, last.j) : Number(!!(m.b & 4)),
      last ? delta(m.a, last.a) : Number(!!(m.b & 8)),
    );
    this.pace = (m.v ?? 100) / 100;
    this.last = m;
    this.when = performance.now();
    this.link.via = via;
  }
  override read() {
    if (performance.now() - this.when > 1500) this.clear();
    return super.read();
  }
  async signal(s: RtcSignal) {
    try {
      if (s.kind === 'ice') {
        if (s.candidate) {
          if (this.peer?.remoteDescription) await this.peer.addIceCandidate(s.candidate);
          else if (this.ice.length < 64) this.ice.push(s.candidate);
        }
        return;
      }
      if (s.kind !== 'offer' || typeof RTCPeerConnection === 'undefined') return;
      this.peer?.close();
      this.dc = undefined;
      this.watching = false;
      this.world = undefined;
      const peer = (this.peer = new RTCPeerConnection({ iceServers: STUN }));
      peer.onicecandidate = (e) => {
        if (peer === this.peer)
          this.send({ t: 'rtc', signal: { kind: 'ice', candidate: e.candidate?.toJSON() ?? null } });
      };
      peer.ondatachannel = (e) => {
        const dc = e.channel;
        if (dc.label === WORLD_CHANNEL && peer === this.peer) this.world = dc;
        if (dc.label !== RTC_CHANNEL || peer !== this.peer) return;
        this.dc = dc;
        dc.onmessage = (event) => {
          if (this.dc !== dc) return;
          try {
            const m = JSON.parse(event.data);
            if (m.t === 'i') this.packet(m, 'direct');
            if (m.t === 'pong' && Number.isFinite(m.at)) this.pong(m.at);
          } catch {}
        };
      };
      await peer.setRemoteDescription({ type: 'offer', sdp: s.sdp });
      if (peer !== this.peer) return;
      for (const c of this.ice.splice(0)) await peer.addIceCandidate(c);
      const screen = peer.getTransceivers?.().find((t) => t.receiver.track.kind === 'video');
      const track = screen && this.net.picture();
      if (track) {
        screen.direction = 'sendonly';
        await screen.sender.replaceTrack(track);
        this.watching = true;
      }
      await peer.setLocalDescription(await peer.createAnswer());
      if (track) {
        // Browsers start out stingy, and flat colours with hard edges show it.
        const how = screen.sender.getParameters();
        for (const e of how.encodings) e.maxBitrate = 6_000_000;
        await screen.sender.setParameters(how).catch(() => {});
      }
      if (peer === this.peer)
        this.send({ t: 'rtc', signal: { kind: 'answer', sdp: peer.localDescription!.sdp } });
    } catch {
      /* The pad retries while input continues on the relay. */
    }
  }
}
export class Net {
  private pads = new Map<string, Phone>();
  private socket?: WebSocket;
  private url = '';
  private retry = 300;
  private code = '';
  constructor(private events: Events) {}
  get phones(): readonly PlayerSource[] {
    return [...this.pads.values()];
  }
  picture() {
    return this.events.picture?.();
  }
  private frames = 0;
  get followed() {
    return [...this.pads.values()].some((p) => p.follows);
  }
  /** Once a frame: passes on what happened. Through the server it goes in bigger pieces, which has a limit. */
  tell(ops: Op[]) {
    const all = [...this.pads.values()].filter((p) => p.follows),
      far = all.filter((p) => !p.near);
    if (ops.length) for (const p of all) if (p.near) p.flush(ops);
    for (const p of far) p.keep(ops);
    if (++this.frames % Math.max(4, far.length) === 0) for (const p of far) p.flush([]);
  }
  /** Whether anybody has the big screen as a video. */
  get watched() {
    return [...this.pads.values()].some((p) => p.watching);
  }
  start() {
    this.url = location.origin;
    fetch('/api/info')
      .then((r) => r.json())
      .then((info) => {
        this.url = info.joinUrl;
        if (this.code) this.events.room(this.code, this.url);
      })
      .catch(() => {});
    this.open();
    setInterval(() => {
      for (const p of this.pads.values()) p.ping();
    }, 2000);
  }
  private open() {
    const ws = (this.socket = new WebSocket(
      (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + WS_PATH,
    ));
    ws.onopen = () => {
      let room;
      try {
        room = JSON.parse(sessionStorage.getItem('room') || 'null');
      } catch {}
      this.send({ t: 'host', v: PROTOCOL_VERSION, code: room?.code, token: room?.token });
    };
    ws.onmessage = (e) => this.handle(JSON.parse(e.data));
    ws.onclose = () => {
      this.events.online(false);
      for (const p of this.pads.values()) {
        p.connected = false;
        p.close();
      }
      if (this.replaced) return;
      setTimeout(() => this.open(), this.retry);
      this.retry = Math.min(3000, this.retry * 2);
    };
  }
  private replaced = false;
  send(m: ClientToServer) {
    if (this.socket?.readyState === 1) this.socket.send(JSON.stringify(m));
  }
  kick(id: string) {
    this.send({ t: 'kick', id });
  }
  private upsert(info: PadInfo) {
    const old = this.pads.get(info.id);
    const p = old ?? new Phone(info.id, this);
    p.update(info);
    if (!old) {
      this.pads.set(p.id, p);
      this.events.join(p);
    }
  }
  private remove(id: string) {
    const p = this.pads.get(id);
    if (p) {
      p.close();
      this.pads.delete(id);
      this.events.leave(p);
    }
  }
  private handle(m: ServerToClient) {
    switch (m.t) {
      case 'hosted':
        this.retry = 300;
        try {
          sessionStorage.setItem('room', JSON.stringify({ code: m.code, token: m.token }));
        } catch {}
        if (this.code !== m.code) {
          this.code = m.code;
          this.events.room(m.code, this.url);
        }
        this.events.online(true);
        for (const id of this.pads.keys()) if (!m.pads.some((p) => p.id === id)) this.remove(id);
        m.pads.forEach((p) => this.upsert(p));
        break;
      case 'pad':
        this.upsert(m.pad);
        break;
      case 'pad-left':
        this.remove(m.id);
        break;
      case 'error':
        this.replaced = m.code === 'replaced';
        break;
      case 'from': {
        const p = this.pads.get(m.id);
        if (!p) return;
        const msg = m.m;
        switch (msg.t) {
          case 'i':
            p.packet(msg, 'relay');
            break;
          case 'rtc':
            void p.signal(msg.signal);
            break;
          case 'pong':
            p.pong(msg.at);
            break;
          case 'watch':
            p.follow(msg.id, msg.id ? (this.events.history?.() ?? []) : []);
            break;
          case 'menu':
            this.events.menu(p);
            break;
          case 'pick':
            this.events.pick?.(p, msg.menu, msg.id);
            break;
          case 'emote':
            this.events.emote(p, msg.id);
            break;
          case 'profile':
            p.label = msg.name;
            break;
        }
      }
    }
  }
}
