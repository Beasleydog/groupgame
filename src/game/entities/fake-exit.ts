import { Entity } from '../core/entity.ts';
import { INK, PAPER, type Gfx } from '../core/gfx.ts';
import type { World } from '../core/world.ts';

/**
 * A door that is painted on. Whoever gets there first is sent back where they came from, in front
 * of everybody. After that it falls over, so it only ever works once.
 */
export class FakeExit extends Entity<{ x: number; y: number }, { down: boolean }> {
  override state = { down: false };
  override persistent = true;
  override z = 9;
  private tilt = 0;

  override update(w: World) {
    const { x, y } = this.props;
    this.tilt += ((this.state.down ? 1 : 0) - this.tilt) * 0.16;
    if (this.state.down) return;
    const p = w.playersIn({ x: x + 14, y: y - 60, w: 36, h: 60 })[0];
    if (!p || !p.grounded) return;
    this.state.down = true;
    p.launch(-430, -760); p.stun = 0.9;
    w.emit({ type: 'sound', name: 'honk', x, y }); w.emit({ type: 'shake', amount: 9 });
    w.emit({ type: 'buzz', player: p.slot, ms: 300 });
    w.emit({ type: 'burst', x: x + 32, y: y - 40, color: PAPER, n: 24 });
  }
  override restored() { this.tilt = this.state.down ? 1 : 0; }
  override draw(g: Gfx) {
    const { x, y } = this.props, c = g.c;
    c.save(); c.translate(x + 64, y); c.rotate(this.tilt * Math.PI * 0.49);
    g.box(-64, -84, 64, 84, '#7be08a', 10, 4); g.box(-54, -72, 44, 72, INK, 8, 0);
    // From close up you can see the brush strokes.
    for (let i = 0; i < 4; i++) g.box(-50 + i * 10, -66 + (i % 2) * 4, 5, 58, '#2f2a45', 3, 0);
    g.circle(-18, -34, 4, '#ffc531', 2); g.text('EXIT', -32, -100, 20, PAPER);
    c.restore();
  }
}
