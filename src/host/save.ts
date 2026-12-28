import type { DeathMode } from '../game/core/world';
import { PRIZES, wear } from './wardrobe';
export interface LevelRecord {
  cleared: boolean;
  best: Partial<Record<number, number>>;
  fewestDeaths: number | null;
  plays: number;
}
export interface Settings {
  volume: number;
  music: boolean;
  mode: DeathMode;
}
const defaults = (): Settings => ({ volume: 0.65, music: false, mode: 'together' });
const key = 'groupgame.save';
const record = (v: unknown) => !!v && typeof v === 'object' && !Array.isArray(v);
const count = (v: number) => (Number.isSafeInteger(v) && v >= 0 ? v : 0);
function migrate(raw: string) {
  const blob = JSON.parse(raw);
  if (blob?.version === 1) return blob;
  return null;
}
export class Save {
  private levels = new Map<string, LevelRecord>();
  settings = defaults();
  totals: { deaths: number; blamed: Record<string, number> } = {
    deaths: 0,
    blamed: Object.create(null),
  };
  /** What everybody is wearing, by name: ids from the wardrobe. */
  private outfits = new Map<string, string[]>();
  /** How often everybody has died, by name. */
  private tolls = new Map<string, number>();
  constructor(private store?: Storage) {
    try {
      this.store ??= localStorage;
      const data = migrate(this.store.getItem(key) ?? 'null');
      if (!data) return;
      const s = data.settings;
      if (typeof s?.music === 'boolean') this.settings.music = s.music;
      if (Number.isFinite(s?.volume)) this.settings.volume = Math.max(0, Math.min(1, s.volume));
      if (['together', 'brutal', 'gentle'].includes(s?.mode)) this.settings.mode = s.mode;
      this.totals.deaths = count(data.totals?.deaths);
      if (record(data.totals?.blamed))
        for (const n of Object.keys(data.totals.blamed))
          this.totals.blamed[n] = count(data.totals.blamed[n]);
      if (record(data.outfits))
        for (const name of Object.keys(data.outfits)) {
          const worn = data.outfits[name];
          if (Array.isArray(worn)) this.outfits.set(name, worn.filter((id: unknown) => typeof id === 'string' && Object.hasOwn(PRIZES, id)));
        }
      if (record(data.tolls)) for (const name of Object.keys(data.tolls)) this.tolls.set(name, count(data.tolls[name]));
      if (record(data.levels))
        for (const id of Object.keys(data.levels)) {
          const r = data.levels[id];
          if (!record(r)) continue;
          const l = this.level(id);
          l.cleared = r.cleared === true;
          l.plays = count(r.plays);
          l.fewestDeaths = r.fewestDeaths == null ? null : count(r.fewestDeaths);
          if (record(r.best))
            for (const n of Object.keys(r.best))
              if (count(+n) && Number.isFinite(r.best[n]) && r.best[n] >= 0) l.best[+n] = r.best[n];
        }
    } catch {
      /* Storage can be unavailable in private windows. */
    }
  }
  outfit(name: string): string[] {
    return this.outfits.get(name.trim().toLowerCase()) ?? [];
  }
  toll(name: string): number {
    return this.tolls.get(name.trim().toLowerCase()) ?? 0;
  }
  died(name: string) {
    this.tolls.set(name.trim().toLowerCase(), this.toll(name) + 1);
    this.saveSettings();
  }
  /** There is only one of each in the room, so winning it again takes it off whoever had it. */
  award(name: string, id: string, others: readonly string[]) {
    for (const o of others) this.outfits.set(o.trim().toLowerCase(), this.outfit(o).filter((x) => x !== id));
    this.outfits.set(name.trim().toLowerCase(), wear(this.outfit(name), id));
    this.saveSettings();
  }
  level(id: string) {
    if (!this.levels.has(id))
      this.levels.set(id, { cleared: false, best: {}, fewestDeaths: null, plays: 0 });
    return this.levels.get(id)!;
  }
  finish(id: string, players: number, seconds: number, deaths: number) {
    const l = this.level(id);
    l.cleared = true;
    const newBest = seconds < (l.best[players] ?? Infinity);
    if (newBest) l.best[players] = seconds;
    l.fewestDeaths = Math.min(l.fewestDeaths ?? Infinity, deaths);
    this.saveSettings();
    return { newBest };
  }
  played(id: string) {
    this.level(id).plays++;
    this.saveSettings();
  }
  unlocked(ids: readonly string[]) {
    return Math.min(ids.length, ids.filter((id) => this.level(id).cleared).length + 2);
  }
  addDeath(blamed: string | null) {
    this.totals.deaths++;
    if (blamed !== null) this.totals.blamed[blamed] = (this.totals.blamed[blamed] ?? 0) + 1;
    this.saveSettings();
  }
  saveSettings() {
    try {
      this.store?.setItem(
        key,
        JSON.stringify({
          version: 1,
          settings: this.settings,
          levels: Object.fromEntries(this.levels),
          totals: this.totals,
          outfits: Object.fromEntries(this.outfits),
          tolls: Object.fromEntries(this.tolls),
        }),
      );
    } catch {}
  }
  reset() {
    this.settings = defaults();
    this.levels.clear();
    this.outfits.clear();
    this.tolls.clear();
    this.totals = { deaths: 0, blamed: Object.create(null) };
    this.saveSettings();
  }
}
