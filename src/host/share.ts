import type { World } from '../game/core/world';
import { LEVELS } from '../game/levels';
import { Gfx, GOLD, INK, PAPER } from '../game/core/gfx';
import type { Scene } from './feed';

/** Made by tests/pictures.ts. */
const pictures = import.meta.glob<string>('./pictures/*.webp', { eager: true, query: '?url', import: 'default' });

/** The words and pictures over the world, for people looking at it from another computer. */
export interface Extras {
  /** The level being looked at. */
  card?: { image: HTMLImageElement; name: string; sky: string };
  title?: string;
  sub?: string;
  corner?: string;
  banner?: string[];
}
const fmt = (t: number) => {
  const cs = Math.round(t * 100);
  return Math.floor(cs / 6000) + ':' + ((cs % 6000) / 100).toFixed(2).padStart(5, '0');
};
const cards = new Map<string, HTMLImageElement>();
function card(id: string) {
  let image = cards.get(id);
  if (!image) {
    image = new Image();
    image.src = pictures['./pictures/' + id + '.webp'] ?? '';
    cards.set(id, image);
  }
  return image;
}
export function compose(s: Scene, w: World): Extras {
  const deaths = w.stats.reduce((n, p) => n + p.deaths, 0),
    corner = fmt(w.time) + '　' + deaths + (deaths === 1 ? ' death' : ' deaths');
  if (s.screen === 'select') {
    const d = LEVELS.find((l) => l.id === s.level);
    return d ? { card: { image: card(d.id), name: d.name, sky: d.theme.sky } } : { title: 'Back to lobby' };
  }
  if (s.screen === 'pause') return { title: 'Paused' };
  if (s.screen === 'lost') return { title: 'Connection lost' };
  if (s.screen === 'results') return { title: 'Everybody made it!', sub: corner };
  if (s.screen === 'lobby') return { corner: 'Meet at the door' };
  if (s.screen === 'prize') return {};
  return { corner, banner: s.banner && w.time < (s.until ?? 0) ? s.banner : w.time < 2.5 ? [w.def.name] : undefined };
}
const WIDE = 1280;
/** Draws them on something 1280 wide and `H` high. */
export function paint(c: CanvasRenderingContext2D, H: number, world: World, x: Extras) {
  const g = new Gfx(c, world.def.theme, world.time);
  if (x.card) {
    c.fillStyle = x.card.sky;
    c.fillRect(0, 0, WIDE, H);
    const h = Math.min(H * 0.74, 640),
      w = (h * 16) / 9;
    g.box((WIDE - w) / 2 - 8, H * 0.04 - 8, w + 16, h + 16, INK, 20, 0);
    if (x.card.image.naturalWidth) c.drawImage(x.card.image, (WIDE - w) / 2, H * 0.04, w, h);
    g.text(x.card.name, WIDE / 2, H * 0.9, Math.min(60, H * 0.1), INK);
  }
  if (x.title) {
    c.fillStyle = '#1d1a2ba0';
    c.fillRect(0, 0, WIDE, H);
    g.text(x.title, WIDE / 2, H * 0.4, 84, PAPER);
    if (x.sub) g.text(x.sub, WIDE / 2, H * 0.4 + 90, 38, GOLD);
  }
  if (x.corner) {
    c.font = '800 24px "M PLUS Rounded 1c"';
    const w = c.measureText(x.corner).width + 44;
    g.box(22, 18, w, 46, PAPER, 20, 4);
    c.fillStyle = INK;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(x.corner, 22 + w / 2, 42);
  }
  if (x.banner?.length) {
    c.fillStyle = INK;
    c.fillRect(0, H * 0.35, WIDE, 30 + x.banner.length * 56);
    x.banner.forEach((line, i) => g.text(line, WIDE / 2, H * 0.35 + 43 + i * 56, 40, PAPER));
  }
}

/** The big screen as a video, for a computer that cannot keep up the same game by itself. Costs nothing while there are none. */
export class Share {
  private canvas = document.createElement('canvas');
  private stream?: MediaStream;
  /** Undefined where a browser cannot do it. They still have their keys. */
  track() {
    try {
      // A canvas has to have been drawn on before it can be filmed.
      this.canvas.getContext('2d', { alpha: false });
      this.stream ??= this.canvas.captureStream(60);
    } catch {
      /* no picture */
    }
    return this.stream?.getVideoTracks()[0];
  }
  draw(game: HTMLCanvasElement, cover: HTMLCanvasElement | null, x: Extras, world: World) {
    const { canvas } = this,
      H = Math.max(2, Math.round((WIDE * game.height) / game.width / 2) * 2);
    if (canvas.width !== WIDE || canvas.height !== H) {
      canvas.width = WIDE;
      canvas.height = H;
    }
    const c = canvas.getContext('2d', { alpha: false })!;
    c.drawImage(cover ?? game, 0, 0, WIDE, H);
    paint(c, H, world, x);
  }
}
