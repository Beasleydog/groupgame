import type { Power } from './powers.ts';

/** Things the simulation announces. The host turns them into sound, particles and phone buzzes. */
export type GameEvent =
  | { type: 'jump' | 'land' | 'step'; x: number; y: number; player: number }
  | { type: 'death'; x: number; y: number; player: number; cause: string; blame: number | null }
  | { type: 'respawn' }
  | { type: 'checkpoint'; x: number; y: number }
  | { type: 'exit'; x: number; y: number; player: number }
  | { type: 'win' }
  | { type: 'emote'; player: number; id: number; x: number; y: number }
  | { type: 'sound'; name: SoundName; x: number; y: number }
  | { type: 'power'; kind: Power; x: number; y: number; dir: number; player: number }
  | { type: 'burst'; x: number; y: number; color: string; n: number }
  | { type: 'shake'; amount: number }
  | { type: 'buzz'; player: number; ms: number };

export type SoundName =
  | 'slide' | 'press' | 'release' | 'gate' | 'bounce' | 'key' | 'steal' | 'unlock' | 'coin' | 'shove'
  | 'grab' | 'throw' | 'crumble' | 'zap' | 'swap' | 'tick' | 'thud' | 'honk'
  | 'gong' | 'drum' | 'flip' | 'stone' | 'rune' | 'wrong' | 'pass' | 'fuse' | 'stomp'
  | 'growl' | 'boo' | 'caw' | 'squeak' | 'munch' | 'burp' | 'fire' | 'splash' | 'gust' | 'spark' | 'hat' | 'boing' | 'crank' | 'kick' | 'hiss' | 'light'
  | 'creak' | 'stare' | 'clap' | 'rewind';
