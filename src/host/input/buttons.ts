import type { Input } from '../../game/core/input';
export class Buttons {
  bits = 0;
  /** 0 to 1, for sticks. */
  pace = 1;
  jumps = 0;
  actions = 0;
  set(bits: number, j = Number(!!(bits & ~this.bits & 4)), a = Number(!!(bits & ~this.bits & 8))) {
    this.bits = bits;
    this.jumps = Math.min(3, this.jumps + j);
    this.actions = Math.min(3, this.actions + a);
  }
  clear() {
    this.bits = this.jumps = this.actions = 0;
    this.pace = 1;
  }
  read(): Input {
    const b = this.bits;
    const jumpPressed = this.jumps > 0,
      actionPressed = this.actions > 0;
    if (jumpPressed) this.jumps--;
    if (actionPressed) this.actions--;
    return {
      left: !!(b & 1),
      right: !!(b & 2),
      jump: !!(b & 4),
      action: !!(b & 8),
      jumpPressed,
      actionPressed,
      pace: this.pace,
    };
  }
}
