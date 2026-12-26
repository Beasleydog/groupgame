/**
 * Named wires between entities. A button emits 'a', a door listens to 'a'.
 * Listeners take an expression: 'a', '!a', 'a & b', 'a | b', 'a & !b | c' (& binds tighter).
 * Signals emitted in one tick are read in the next, so entity order never matters.
 */
export class Signals {
  private now = new Map<string, number>();
  private next = new Map<string, number>();

  flip() { [this.now, this.next] = [this.next, this.now]; this.next.clear(); }
  /** strength 0..1; several emitters on one channel take the maximum. */
  emit(name: string, strength = 1) { this.next.set(name, Math.max(strength, this.next.get(name) ?? 0)); }
  level(name: string) { return this.now.get(name) ?? 0; }

  test(expr: string): boolean {
    return expr.split('|').some((any) => any.split('&').every((raw) => {
      const term = raw.trim();
      return term.startsWith('!') ? this.level(term.slice(1).trim()) < 1 : this.level(term) >= 1;
    }));
  }
  clear() { this.now.clear(); this.next.clear(); }
}
