/** What people can act out. The order is what phones, pads and keyboards send, so only add to the end. */
export const REACTIONS = [
  { id: 'laugh', label: 'Laugh', seconds: 1.8 },
  { id: 'rage', label: 'Rage', seconds: 1.8 },
  { id: 'dance', label: 'Dance', seconds: 2.6 },
  { id: 'dead', label: 'Play dead', seconds: 2.6 },
  { id: 'cry', label: 'Cry', seconds: 2.2 },
  { id: 'cheer', label: 'Cheer', seconds: 1.8 },
] as const;
export type Reaction = (typeof REACTIONS)[number]['id'];
