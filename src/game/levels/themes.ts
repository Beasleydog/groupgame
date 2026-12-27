import type { Theme } from '../level/types.ts';

/** One strong colour per level, so the whole room changes mood when a new one starts. */
export const THEMES = {
  mango: { sky: '#ffb938', far: '#f5a41c', ground: '#5b2a4e', trim: '#ff6b57', scene: 'hills' },
  mint: { sky: '#7fdcc0', far: '#67c9ab', ground: '#1f4a5c', trim: '#f7d154', scene: 'forest' },
  coral: { sky: '#ff8f7a', far: '#f57a66', ground: '#3b2a63', trim: '#ffd56b', scene: 'mesa' },
  lilac: { sky: '#c4a8ff', far: '#b194f2', ground: '#38306b', trim: '#ff8fb1', scene: 'peaks' },
  sky: { sky: '#7cc8ff', far: '#62b5f0', ground: '#2b3f78', trim: '#ffd44d', scene: 'isles' },
  bile: { sky: '#cfe05a', far: '#bccf43', ground: '#45343f', trim: '#ff7a4d', scene: 'forest' },
  candy: { sky: '#ff9ecb', far: '#f588ba', ground: '#54306d', trim: '#6ce0d2', scene: 'hills' },
  sand: { sky: '#f2d7a0', far: '#e5c586', ground: '#7a3f38', trim: '#3fb6a8', scene: 'mesa' },
  blood: { sky: '#e8505b', far: '#d63f4c', ground: '#2a1b33', trim: '#ffc14d', scene: 'peaks' },
  dusk: { sky: '#8f9bff', far: '#7b87ee', ground: '#2c2358', trim: '#ffa8d8', scene: 'city' },
  peach: { sky: '#ffb59e', far: '#fba188', ground: '#4d2b5c', trim: '#58d3c7', scene: 'hills' },
  lagoon: { sky: '#55d0d6', far: '#3fbcc4', ground: '#25305f', trim: '#ff8a6b', scene: 'isles' },
  noon: { sky: '#ffd76a', far: '#fbc74a', ground: '#3d2f66', trim: '#7c8cff', scene: 'mesa' },
  storm: { sky: '#8fb4c9', far: '#7aa1b8', ground: '#2c2f52', trim: '#ffd057', scene: 'peaks' },
  slate: { sky: '#b9b7d6', far: '#a5a3c6', ground: '#33304f', trim: '#ff9a5c', scene: 'city' },
  ember: { sky: '#ff9a52', far: '#f28639', ground: '#3a1f38', trim: '#ffe07a', scene: 'mesa' },
  night: { sky: '#5a62b8', far: '#4c54a6', ground: '#221d42', trim: '#ffa51f', scene: 'city' },
  moss: { sky: '#a6d672', far: '#92c45d', ground: '#33405a', trim: '#ff8f7a', scene: 'forest' },
  rift: { sky: '#7a3fb0', far: '#6a339d', ground: '#1c1433', trim: '#ff7ad9', scene: 'peaks' },
} satisfies Record<string, Theme>;
