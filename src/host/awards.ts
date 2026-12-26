import type { PlayerStats } from '../game/core/world';

type Stat = keyof PlayerStats;
/** Funniest first: ties go to whichever is higher up. */
const TITLES: [Stat, string][] = [
  ['kills', 'Most likely to be blamed'],
  ['deaths', 'Frequent flyer'],
  ['throws', 'Air traffic control'],
  ['shoves', 'Personal space invader'],
  ['coins', 'Coin goblin'],
  ['jumps', 'Never stopped jumping'],
];
/** For anyone left over, so nobody shares a title. */
const REST = ['Cool under pressure', 'Suspiciously helpful', 'Just here for the snacks', 'Emotional support', 'Took the scenic route', 'Did what they were told', 'Silent partner'];

/** One title each. Only whoever did the most of something is known for it. */
export function awards(stats: PlayerStats[]): string[] {
  const out: string[] = [];
  for (const [stat, title] of TITLES) {
    const most = Math.max(...stats.map((s) => s[stat]));
    const who = stats.findIndex((s, i) => !out[i] && s[stat] === most);
    if (most > 0 && who >= 0) out[who] = `${title} · ${most}`;
  }
  // Start somewhere different each time, but not differently each time the screen is drawn.
  let next = stats.reduce((sum, s) => sum + s.jumps, 0);
  return stats.map((_, i) => out[i] ?? REST[next++ % REST.length]);
}
