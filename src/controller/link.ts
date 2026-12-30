import {
  PROTOCOL_VERSION,
  WS_PATH,
  STUN,
  RTC_CHANNEL,
  WORLD_CHANNEL,
  type RtcSignal,
  type HostMessage,
  type ClientToServer,
  type ServerToClient,
  type PadMessage,
} from '../shared/protocol';
import { Input } from './input';

export function connect(
  code: string,
  name: string,
  ui: {
    joined: () => void;
    status: (online: boolean) => void;
    message: (m: HostMessage) => void;
    failed: (reason: string) => void;
    /** Part of the game, for drawing it here. */
    world: (text: string) => void;
    /** Whether to ask for the big screen as a video. */
    wants: () => boolean;
    /** The direct connection went, and whatever was on its way with it. */
    broken: () => void;
    /** The big screen, or null once it has gone. */
    picture: (stream: MediaStream | null) => void;
  },
) {
  const key = 'seat:' + code;
  const input = new Input();
  const packet = input.packet;
  let token = sessionStorage.getItem(key) ?? undefined;
  let ws: WebSocket, pc: RTCPeerConnection | undefined, channel: RTCDataChannel | undefined;
  let joined = false,
    online = false,
    stopped = false,
    delay = 300;
  let retry: number, rtcRetry: number, heartbeat: number, deadline: number;
  let seeing = false;
  let candidates: RTCIceCandidateInit[] = [];
  function send(m: ClientToServer) {
    if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(m));
  }
  function relay(m: PadMessage) {
    if (joined) send({ t: 'msg', m });
  }
  function transmit() {
    if (!joined || !online) return;
    packet.s++;
    if (channel?.readyState === 'open') {
      try {
        channel.send(JSON.stringify(packet));
        return;
      } catch {
        fallback();
        return;
      }
    }
    relay(packet);
  }
  function beat() {
    clearTimeout(heartbeat);
    if (!joined || !online) return;
    const active = channel;
    transmit();
    if (active !== channel) return;
    heartbeat = window.setTimeout(beat, channel?.readyState === 'open' ? (packet.b ? 50 : 250) : 1000);
  }
  function change(bits: number, pace?: number) {
    if (!input.set(bits, pace)) return;
    beat();
    if (channel?.readyState === 'open') {
      const active = channel;
      for (const ms of [16, 48])
        window.setTimeout(() => {
          if (channel === active && active.readyState === 'open') transmit();
        }, ms);
    }
  }
  function stopRTC() {
    clearTimeout(rtcRetry);
    clearTimeout(deadline);
    const old = pc;
    pc = channel = undefined;
    if (old) ui.broken();
    seeing = false;
    ui.picture(null);
    candidates = [];
    old?.close();
  }
  function fallback() {
    stopRTC();
    beat();
    if (online && joined) rtcRetry = window.setTimeout(offer, 3500);
  }
  async function signal(s: RtcSignal) {
    const peer = pc;
    if (!peer) return;
    try {
      if (s.kind === 'answer') {
        await peer.setRemoteDescription({ type: 'answer', sdp: s.sdp });
        if (peer === pc) for (const c of candidates.splice(0)) await peer.addIceCandidate(c);
      } else if (s.kind === 'ice' && s.candidate) {
        if (peer.remoteDescription) await peer.addIceCandidate(s.candidate);
        else candidates.push(s.candidate);
      }
    } catch {
      if (peer === pc) fallback();
    }
  }
  async function offer() {
    stopRTC();
    if (!online || !joined || !window.RTCPeerConnection) return;
    let peer: RTCPeerConnection | undefined;
    try {
      pc = peer = new RTCPeerConnection({ iceServers: STUN });
      if (ui.wants()) {
        seeing = true;
        const { receiver } = peer.addTransceiver('video', { direction: 'recvonly' });
        // As little waiting as possible: a late frame is worse than a missing one.
        if ('jitterBufferTarget' in receiver) receiver.jitterBufferTarget = 0;
        receiver.track.onunmute = () => {
          if (peer === pc) ui.picture(new MediaStream([receiver.track]));
        };
      }
      const dc = (channel = peer.createDataChannel(RTC_CHANNEL, { ordered: false, maxRetransmits: 0 }));
      const lost = () => {
        if (channel === dc) fallback();
      };
      deadline = window.setTimeout(lost, 12000);
      peer.createDataChannel(WORLD_CHANNEL).onmessage = (e) => {
        if (dc === channel) ui.world(e.data);
      };
      dc.onclose = dc.onerror = lost;
      dc.onopen = () => {
        if (dc === channel) {
          clearTimeout(deadline);
          beat();
        }
      };
      dc.onmessage = (e) => {
        try {
          const m = JSON.parse(e.data);
          if (m.t === 'ping' && Number.isFinite(m.at)) dc.send(JSON.stringify({ t: 'pong', at: m.at }));
        } catch {
          /* Ignore malformed peer data. */
        }
      };
      peer.onconnectionstatechange = () => {
        if (peer && ['failed', 'disconnected', 'closed'].includes(peer.connectionState)) lost();
      };
      peer.onicecandidate = (e) => {
        if (dc === channel)
          relay({ t: 'rtc', signal: { kind: 'ice', candidate: e.candidate?.toJSON() ?? null } });
      };
      await peer.setLocalDescription(await peer.createOffer());
      if (dc === channel)
        relay({ t: 'rtc', signal: { kind: 'offer', sdp: peer.localDescription!.sdp } });
    } catch {
      if (pc === peer) fallback();
    }
  }
  function status(value: boolean) {
    online = value;
    ui.status(value);
    stopRTC();
    beat();
    if (value) void offer();
  }
  function handle(m: ServerToClient) {
    switch (m.t) {
      case 'joined':
        delay = 300;
        joined = true;
        if (m.token !== token) packet.j = packet.a = 0;
        token = m.token;
        sessionStorage.setItem(key, token);
        ui.joined();
        status(m.hostOnline);
        break;
      case 'host-status':
        status(m.online);
        break;
      case 'msg':
        if (m.m.t === 'rtc') void signal(m.m.signal);
        else if (m.m.t === 'world') ui.world(m.m.d);
        else if (m.m.t === 'ping') relay({ t: 'pong', at: m.m.at });
        else ui.message(m.m);
        break;
      case 'closed':
      case 'error':
        stopped = true;
        joined = false;
        status(false);
        window.removeEventListener('online', resume);
        document.removeEventListener('visibilitychange', resume);
        sessionStorage.removeItem(key);
        ws.close();
        ui.failed(m.t === 'closed' ? m.reason : m.message);
    }
  }
  function open() {
    if (stopped) return;
    clearTimeout(retry);
    const socket = (ws = new WebSocket(
      (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + WS_PATH,
    ));
    socket.onopen = () => {
      if (ws === socket) send({ t: 'join', code, name, token, v: PROTOCOL_VERSION });
    };
    socket.onmessage = (e) => {
      if (ws === socket) handle(JSON.parse(e.data));
    };
    socket.onclose = () => {
      if (ws !== socket || stopped) return;
      joined = false;
      status(false);
      retry = window.setTimeout(open, delay);
      delay = Math.min(delay * 2, 3000);
    };
  }
  function resume() {
    if (stopped || document.hidden) return;
    // After sleep the OS can report OPEN for a connection the relay already expired.
    joined = false;
    status(false);
    ws.close();
    open();
  }
  window.addEventListener('online', resume);
  document.addEventListener('visibilitychange', resume);
  window.addEventListener('pagehide', () => {
    if (!stopped) {
      change(0);
      sessionStorage.setItem(key + ':counts', JSON.stringify([packet.j, packet.a, packet.s]));
      ws.close();
    }
  });
  const saved = sessionStorage.getItem(key + ':counts');
  if (token && saved) {
    const [j, a, s] = JSON.parse(saved);
    packet.j = j;
    packet.a = a;
    packet.s = Math.max(packet.s, s ?? 0);
  }
  open();
  /** Asks for the big screen, if the last connection was made without. */
  function look() {
    if (!seeing && ui.wants() && channel?.readyState === 'open') void offer();
  }
  return { change, relay, look };
}
