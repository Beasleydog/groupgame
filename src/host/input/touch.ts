import type { PlayerSource, SourceEvents } from '../source';
import { REACTIONS } from '../../game/core/reactions';
import { face } from '../../game/core/faces';
import { Gfx } from '../../game/core/gfx';
import { bind, REACH } from '../../controller/input';
import { Buttons } from './buttons';

/** Playing on the big screen's own glass, for hosting on a phone. The same stick and button as on the phone pad. */
export class Touch {
  private source?: PlayerSource;
  /** `box` lies under the menus, so their buttons are never in the way of a thumb, or the other way round. */
  constructor(events: SourceEvents, box: HTMLElement, live: () => boolean) {
    const state = new Buttons();
    box.innerHTML = '<div class="stick"><i></i></div><div class="act">Action</div>';
    const stick = box.querySelector<HTMLElement>('.stick')!,
      knob = stick.querySelector('i')!,
      act = box.querySelector('.act')!;
    const faces = document.createElement('div');
    faces.id = 'faces';
    REACTIONS.forEach((r, id) => {
      const button = document.createElement('button'),
        canvas = document.createElement('canvas');
      button.setAttribute('aria-label', r.label);
      canvas.width = canvas.height = 128;
      const c = canvas.getContext('2d')!;
      c.scale(3, 3);
      face(new Gfx(c, {} as never, 0), id, 64 / 3, 64 / 3, 19, 0.06);
      button.append(canvas);
      button.onclick = () => this.source && events.emote(this.source, id);
      faces.append(button);
    });
    box.after(faces);
    // First, so that whoever touches is playing by the time the touch counts.
    box.addEventListener('touchstart', () => {
      if (this.source || !live()) return;
      document.body.classList.add('touching');
      const s: PlayerSource = {
        id: 'touch',
        kind: 'touch',
        label: localStorage.getItem('name')?.trim() || 'Host',
        connected: true,
        send: (m) => {
          if (m.t === 'buzz') navigator.vibrate?.(m.ms);
          if (m.t === 'you') box.style.setProperty('--player', m.color);
          if (m.t === 'state') {
            act.textContent = m.action ?? 'Action';
            act.classList.toggle('off', m.action === null);
          }
        },
        read: () => state.read(),
        drop: () => {
          if (this.source !== s) return;
          this.source = undefined;
          state.clear();
          document.body.classList.remove('touching');
          events.leave(s);
        },
      };
      this.source = s;
      events.join(s);
    }, { passive: true });
    box.oncontextmenu = (e) => e.preventDefault();
    bind(box, document.createElement('header'), {
      touchOnly: true,
      live,
      change(bits, pace) {
        state.set(bits);
        state.pace = pace / 100;
        act.classList.toggle('down', !!(bits & 8));
      },
      show(s) {
        stick.style.translate = s ? `${s.x}px ${s.y}px` : '';
        const k = s ? Math.min(1, REACH / (Math.hypot(s.lean.x, s.lean.y) || 1)) : 0;
        knob.style.translate = s ? `${s.lean.x * k}px ${s.lean.y * k}px` : '';
      },
      felt() {},
    });
  }
}
