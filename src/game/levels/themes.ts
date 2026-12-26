import type { Theme } from '../level/types.ts';

/** One strong colour per level, so the whole room changes mood when a new one starts. */
export const THEMES = {
  mango: { sky: '#ffb938', far: '#f5a41c', ground: '#5b2a4e', trim: '#ff6b57' },
  mint: { sky: '#7fdcc0', far: '#67c9ab', ground: '#1f4a5c', trim: '#f7d154' },
  coral: { sky: '#ff8f7a', far: '#f57a66', ground: '#3b2a63', trim: '#ffd56b' },
  lilac: { sky: '#c4a8ff', far: '#b194f2', ground: '#38306b', trim: '#ff8fb1' },
  sky: { sky: '#7cc8ff', far: '#62b5f0', ground: '#2b3f78', trim: '#ffd44d' },
  bile: { sky: '#cfe05a', far: '#bccf43', ground: '#45343f', trim: '#ff7a4d' },
  candy: { sky: '#ff9ecb', far: '#f588ba', ground: '#54306d', trim: '#6ce0d2' },
  sand: { sky: '#f2d7a0', far: '#e5c586', ground: '#7a3f38', trim: '#3fb6a8' },
  blood: { sky: '#e8505b', far: '#d63f4c', ground: '#2a1b33', trim: '#ffc14d' },
  dusk: { sky: '#8f9bff', far: '#7b87ee', ground: '#2c2358', trim: '#ffa8d8' },
} satisfies Record<string, Theme>;
