import { Entity } from '../core/entity.ts';
import { INK, type Gfx } from '../core/gfx.ts';

/** Words painted on the background. */
export class Sign extends Entity<{ x: number; y: number; text: string }> {
  override z = 0;
  override draw(g: Gfx) {
    const { x, y, text } = this.props;
    text.split('\n').forEach((line, i) => g.text(line, x, y + i * 30, 26, INK, 'left'));
  }
}
