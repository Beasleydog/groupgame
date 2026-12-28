import type { PlayerSource } from './source.ts';

/** A phone with this name may pick any level, also ones nobody has got to yet. */
const SKIPPER = 'sam';
export const skipper = (s?: Pick<PlayerSource, 'kind' | 'label'>) => s?.kind === 'phone' && s.label.trim().toLowerCase() === SKIPPER;
/** The next stop from `at` along `stops`, which go up. `at` may be somewhere only the skipper gets to. */
export function step(stops: readonly number[], at: number, dir: number) {
  const on = dir > 0 ? stops.find((i) => i > at) : stops.filter((i) => i < at).at(-1);
  return on ?? (stops.includes(at) ? at : stops.at(dir > 0 ? -1 : 0)!);
}
