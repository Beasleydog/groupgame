import { Entity } from '../core/entity.ts';
import { TICK } from '../core/constants.ts';
import { INK, PAPER, type Gfx } from '../core/gfx.ts';
import { Player } from '../core/player.ts';
import type { World } from '../core/world.ts';
import { EvilLevi } from './evil-levi.ts';

/**
 * A platform that rises one `step` for every person standing on its plate. Getting it to the right
 * height means the right weight, not just enough: somebody who ate a bun counts as three. Once `auto` holds, `need` people
 * standing on the platform itself are enough to send it to floor `floor`.
 */
export class Hoist extends Entity<{ x: number; y: number; w: number; step: number; plateX: number; plateW: number; /** Height of the plate's floor, if not the platform's. */
  plateY?: number; floors: number; floor: number; auto?: string; need?: number }> {
  override z = 20;
  readonly deck = this.body({ x: this.props.x, y: this.props.y, w: this.props.w, h: 22 });
  have = 0;
  private sink = 0;

  override move(w: World) {
    const { y, step, plateX, plateW, floors, floor, auto, need = 1, plateY = y } = this.props;
    const people = new Set<Player>();
    for (const b of w.physics.query({ x: plateX + 2, y: plateY - 6, w: plateW - 4, h: 6 }, (o) => o.dynamic && o.bottom === plateY))
      for (const o of [b, ...w.physics.loadOn(b)]) if (o.owner instanceof Player) people.add(o.owner);
    const heavy = [...people].reduce((n, p) => n + p.weight, 0);
    const dogs = w.entities.filter((e): e is EvilLevi => e instanceof EvilLevi && !e.state.gone && e.props.y === plateY && Math.abs(e.x - (plateX + plateW / 2)) < plateW / 2).reduce((sum, e) => sum + e.weight, 0);
    const total = heavy + dogs;
    if (total !== this.have) w.emit({ type: 'sound', name: total > this.have ? 'press' : 'release', x: plateX, y });
    this.have = total;
    this.sink += ((this.have ? 1 : 0) - this.sink) * 0.3;
    const riders = [...w.physics.loadOn(this.deck)].filter((o) => o.owner instanceof Player).length;
    let at = Math.min(floors, this.have);
    if (auto && w.signals.test(auto)) {
      // A helper can miss the second car or fall back after everybody else got off.
      const left = w.players.filter(p => p.present && p.body.cx < this.deck.right).length;
      const loaded = riders >= Math.max(1, Math.min(need, left));
      at = loaded || (riders > 0 && this.deck.y < y - 4) ? floor : 0;
    }
    // Its resting place is a pixel low, to sit flush; so are its stops.
    const d = y - (at ? at * step + 1 : 0) - this.deck.y;
    w.physics.moveY(this.deck, Math.sign(d) * Math.min(Math.abs(d), 150 * TICK));
  }
  override draw(g: Gfx) {
    const { x, y, w, step, plateX, plateW, floors, floor, plateY = y } = this.props, c = g.c, top = y - (floors + 0.6) * step;
    // The mast carries a mark for every floor, with the one that matters filled in.
    c.strokeStyle = INK; c.lineWidth = 5; c.lineCap = 'round';
    c.beginPath(); c.moveTo(plateX + plateW / 2, plateY); c.lineTo(plateX + plateW / 2, top); c.lineTo(x + w / 2, top); c.lineTo(x + w / 2, this.deck.y); c.stroke();
    g.circle(plateX + plateW / 2, top, 11, PAPER); g.circle(x + w / 2, top, 11, PAPER);
    for (let i = 1; i <= floors; i++) {
      const fy = y - i * step, now = i === this.have;
      g.circle(plateX + plateW / 2, fy, 14, now ? '#7be08a' : i === floor ? '#ffc531' : PAPER, 3);
      g.text(String(i), plateX + plateW / 2, fy + 1, 17);
    }
    g.box(plateX + 4, plateY - 14 + this.sink * 9, plateW - 8, 16, PAPER, 5);
    c.fillStyle = INK; c.fillRect(plateX - 2, plateY - 3, plateW + 4, 5);
    g.box(this.deck.x, this.deck.y, this.deck.w, this.deck.h, PAPER, 6);
  }
}
