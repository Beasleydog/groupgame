/**
 * Wire contract between the three programs:
 *   HOST   (the big screen; runs the whole simulation)
 *   SERVER (a dumb relay: rooms, join codes, presence. Knows nothing about the game)
 *   PAD    (a phone acting as a controller)
 *
 * All WebSocket traffic is JSON on the path WS_PATH. Input also travels over a
 * WebRTC data channel (pad -> host directly over wifi) whenever one can be opened;
 * the WebSocket relay is the fallback. The payload is the same on both.
 */
export const PROTOCOL_VERSION = 1;
export const WS_PATH = '/ws';
export const CODE_LENGTH = 4;
/** No vowels (no accidental words), and nothing that looks like something else. */
export const CODE_ALPHABET = 'BCDFGHJKMNPQRSTVWXZ';
/** Hard cap on pads in a room. Levels are designed for 7. */
export const MAX_PADS = 12;
export const MAX_NAME = 10;
export const MAX_MESSAGE_BYTES = 16 * 1024;
/** How long a room survives without its host, and a pad's seat without its pad. */
export const HOST_GRACE_MS = 120_000;
export const PAD_GRACE_MS = 10 * 60_000;

/** Bits in InputPacket.b */
export const BTN = { LEFT: 1, RIGHT: 2, JUMP: 4, ACTION: 8 } as const;

/**
 * Complete input state, never a delta, so losing or reordering packets is harmless.
 * j/a count presses (wrapping at 256): a tap that starts and ends between two
 * packets still changes the counter, so the host never misses a jump.
 */
export interface InputPacket {
  t: 'i';
  /** Sequence number, always increasing. The host drops anything older than the newest seen. */
  s: number;
  /** BTN bits held right now. */
  b: number;
  /** How hard LEFT or RIGHT is being pushed, in percent. Flat out if it is left out. */
  v?: number;
  /** Jump press counter, 0-255. */
  j: number;
  /** Action press counter, 0-255. */
  a: number;
}

/** WebRTC signalling, relayed untouched. The PAD always makes the offer. */
export type RtcSignal =
  | { kind: 'offer' | 'answer'; sdp: string }
  | { kind: 'ice'; candidate: RTCIceCandidateInit | null };

/** Pad -> host. */
export type PadMessage =
  | InputPacket
  /** An index into REACTIONS. */
  | { t: 'emote'; id: number }
  | { t: 'menu' }
  /** Send me the game to draw myself, under this number. 0 is no longer. */
  | { t: 'watch'; id: number }
  /** Something in the menu on show. `menu` is the id it came with, so a tap on one that has gone does nothing. */
  | { t: 'pick'; menu: number; id: number }
  | { t: 'profile'; name: string }
  | { t: 'pong'; at: number }
  | { t: 'rtc'; signal: RtcSignal };

export interface MenuItem { id: number; label: string; small?: string;
  /** Has to be held down, because it throws away what everybody did. */ hold?: true }
/** A menu for every phone to show, so anybody can choose. */
export type PadMenu =
  /** The pad stays, with one extra button. */
  | { kind: 'extra'; item: MenuItem }
  | { kind: 'choices'; title: string; text?: string; main: MenuItem; rows: MenuItem[][] }
  | { kind: 'levels'; title: string; /** The one on the big screen now. */ at: MenuItem;
      /** Only what has been reached: nobody should be able to tell how many are left. */
      levels: { id: number; name: string; color: string; cleared: boolean }[] };
/** What a phone can ask for on the level screen, beside the id of a level to look at. */
export const LEVEL_PICKS = { go: 900, back: 901, on: 902 } as const;

/** Host -> pad. */
export type HostMessage =
  | { t: 'you'; color: string; name: string; slot: number }
  | { t: 'state'; phase: 'lobby' | 'menu' | 'play' | 'dead' | 'done' | 'wait'; action: string | null; note?: string;
      /** Something only this person is told. */ secret?: string;
      /** Sun (0) or moon (1), in levels where it matters. */ team?: 0 | 1 }
  | { t: 'buzz'; ms: number | number[] }
  | { t: 'menu'; id: number; menu: PadMenu | null }
  | { t: 'ping'; at: number }
  /** A FeedMessage, as text, for somebody watching without a direct connection. */
  | { t: 'world'; d: string }
  | { t: 'rtc'; signal: RtcSignal };

export type ErrorCode = 'no-room' | 'room-full' | 'bad-message' | 'rate-limited' | 'version' | 'replaced';

/** First message on a socket must be 'host' or 'join'. */
export type ClientToServer =
  /** Open a room, or reclaim one after a refresh by sending the code and token back. */
  | { t: 'host'; v: number; code?: string; token?: string }
  /** Join, or retake the same seat by sending the token from an earlier 'joined'. */
  | { t: 'join'; v: number; code: string; name: string; token?: string }
  /** Host only. to: a pad id, or '*' for every pad. */
  | { t: 'to'; to: string; m: HostMessage }
  /** Host only. Remove a pad for good. */
  | { t: 'kick'; id: string }
  /** Pad only. */
  | { t: 'msg'; m: PadMessage }
  /** Pad only. Leave for good and free the seat. */
  | { t: 'leave' };

export type ServerToClient =
  | { t: 'hosted'; code: string; token: string; pads: PadInfo[] }
  | { t: 'joined'; id: string; token: string; code: string; hostOnline: boolean }
  /** To host. A pad arrived, came back, dropped (seat kept) or left (seat gone). */
  | { t: 'pad'; pad: PadInfo }
  | { t: 'pad-left'; id: string }
  | { t: 'from'; id: string; m: PadMessage }
  /** To pad. */
  | { t: 'host-status'; online: boolean }
  | { t: 'msg'; m: HostMessage }
  | { t: 'closed'; reason: string }
  | { t: 'error'; code: ErrorCode; message: string };

export interface PadInfo { id: string; name: string; online: boolean }

/** GET /api/info: the address phones should use (the LAN address in local dev). */
export interface ServerInfo { joinUrl: string }

export const STUN: RTCIceServer[] = [{ urls: 'stun:stun.cloudflare.com:3478' }];
/** The pad creates this channel: { ordered: false, maxRetransmits: 0 }. */
export const RTC_CHANNEL = 'input';
/** And this one, reliable and in order, from host to pad: FeedMessages. */
export const WORLD_CHANNEL = 'world';
/** `w` is the number that was asked for, `n` counts from 0, and `o` are the Ops of src/host/feed.ts. */
export interface FeedMessage { w: number; n: number; o: unknown[] }
