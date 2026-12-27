import { describe, expect, it } from 'vitest';
import { LEVELS } from '../../src/game/levels/index.ts';
import { SKILLS, skillsOf, type Skill } from '../../src/game/rooms/skills.ts';

const each = LEVELS.map((l) => ({ id: l.id, puzzles: skillsOf(l).filter((s) => s.size) }));
const used = each.map((l) => new Set(l.puzzles.flatMap((p) => [...p])));
const where = (s: Skill) => used.flatMap((u, i) => (u.has(s) ? [i] : []));

describe('learning', () => {
  it('uses every skill in at least four levels', () => {
    expect(SKILLS.filter((s) => where(s).length < 4)).toEqual([]);
  });
  it('brings a new skill back within three levels, so it is not forgotten', () => {
    expect(SKILLS.filter((s) => { const at = where(s); return at[0] < LEVELS.length - 3 && !(at[1] - at[0] <= 3); })).toEqual([]);
  });
  it('never teaches more than three things in one level after the first few', () => {
    const met = new Set<Skill>();
    const crowded = used.flatMap((u, i) => { const fresh = [...u].filter((s) => !met.has(s)); fresh.forEach((s) => met.add(s)); return i > 3 && fresh.length > 3 ? [`${each[i].id}: ${fresh}`] : []; });
    expect(crowded).toEqual([]);
  });
  it('asks for several skills at once in at least three puzzles of every level after the first few', () => {
    expect(each.slice(4).filter((l) => l.puzzles.filter((p) => p.size > 1).length < 3).map((l) => l.id)).toEqual([]);
  });
});
