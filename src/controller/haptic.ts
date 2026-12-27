/**
 * iPhones have no navigator.vibrate. The one thing in Safari that taps back is its own switch, and only under a real
 * finger: clicking one from a script stopped working in iOS 26.5. So invisible switches lie over the pad. Touches still
 * bubble up to it, and it must not cancel them. Browsers without switches get nothing extra.
 *
 * There are two ways a switch ticks, and both are needed.
 * - Tapped, as the finger lifts, if Safari takes that for a clean tap. This one lies over the button. While the other
 *   thumb is dragging nothing counts as a clean tap, so then it stays quiet.
 * - Slid to its other side by a finger that has been down for a moment. This one lies under the moving thumb. The thumb
 *   does not cross it: when the button is pressed the switch is moved along beneath, so that the next little movement
 *   finds the thumb on its other side.
 */
const SIZE = 4000, SHIFT = 3000;
/** Safari follows a finger on a switch after 200 ms, and before that sliding does nothing. */
const FOLLOWS = 220;
/** A tick later than this would feel like it belonged to something else. */
const LATE = 150;

function toggle(cls: string) {
  const e = document.createElement('input');
  e.type = 'checkbox';
  e.setAttribute('switch', '');
  e.setAttribute('aria-hidden', 'true');
  e.tabIndex = -1;
  e.className = cls;
  return e;
}

/** Lays the switches over `area`. Call what it returns whenever the button goes down. */
export function haptics(area: HTMLElement): () => void {
  if (!('switch' in HTMLInputElement.prototype)) return () => {};
  const under = document.createElement('div'),
    slid = toggle('');
  under.className = 'under';
  slid.style.width = slid.style.height = SIZE + 'px';
  under.append(slid);
  area.append(under, toggle('tick'));

  let since: number | null = null,
    far = false,
    waiting = 0;
  const place = (to: boolean) => {
    far = to;
    slid.style.left = (to ? -SHIFT : 0) + 'px';
    // Safari has to know before the next touch arrives.
    void slid.offsetWidth;
  };
  const settle = () => {
    clearTimeout(waiting);
    waiting = 0;
  };
  place(false);
  slid.addEventListener('touchstart', (e) => { if (e.targetTouches.length === 1) since = performance.now(); }, { passive: true });
  slid.addEventListener('touchmove', settle, { passive: true });
  const end = (e: TouchEvent) => {
    if (e.targetTouches.length) return;
    since = null;
    settle();
    // After Safari has dealt with it, which may have switched it on.
    setTimeout(() => {
      if (since !== null) return;
      slid.checked = false;
      place(false);
    });
  };
  slid.addEventListener('touchend', end, { passive: true });
  slid.addEventListener('touchcancel', end, { passive: true });
  return () => {
    if (since === null || waiting || performance.now() - since < FOLLOWS) return;
    place(!far);
    waiting = window.setTimeout(() => {
      waiting = 0;
      place(!far);
    }, LATE);
  };
}
