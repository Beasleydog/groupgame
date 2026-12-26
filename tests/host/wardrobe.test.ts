import { describe, expect, it } from 'vitest';
import { LEVELS } from '../../src/game/levels/index.ts';
import { Save } from '../../src/host/save.ts';
import { Prize } from '../../src/host/prize.ts';
import { PRIZES, wear } from '../../src/host/wardrobe.ts';

const memory = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) } as unknown as Storage; };

describe('prizes', () => {
  it('has one for every level, all different', () => {
    expect(LEVELS.filter((l) => !PRIZES[l.id]).map((l) => l.id)).toEqual([]);
    expect(new Set(Object.values(PRIZES).map((p) => p.name)).size).toBe(Object.keys(PRIZES).length);
  });
  it('swaps what is in the same place and keeps the rest', () => {
    expect(wear(['baby-steps', 'sun-and-moon'], 'hat-shop')).toEqual(['sun-and-moon', 'hat-shop']);
  });
  it('remembers who wears what, whatever they type their name like', () => {
    const store = memory(), save = new Save(store);
    save.award('Ana', 'baby-steps', ['Bo']);
    expect(new Save(store).outfit(' ana ')).toEqual(['baby-steps']);
    save.award('Bo', 'baby-steps', ['Ana']);
    expect(new Save(store).outfit('Ana')).toEqual([]);
    expect(new Save(store).outfit('Bo')).toEqual(['baby-steps']);
  });
  it('gives no head start to whoever was mashing, and goes to one person only', () => {
    const p = new Prize('baby-steps', 3);
    p.claim(0); expect(p.by).toBeNull();
    p.t = 2; p.claim(1); p.claim(2);
    expect(p.by).toBe(1); expect(p.over).toBe(false);
    p.t = 9; expect(p.over).toBe(true);
  });
  it('moves on if nobody wants it', () => { const p = new Prize('baby-steps', 3); p.t = 21; expect(p.over).toBe(true); });
});
