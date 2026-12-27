/**
 * iPhones have no navigator.vibrate. The one thing in Safari that taps back is its own switch, and only when a finger is
 * really on it: clicking one from a script stopped working in iOS 26.5. So an invisible switch lies over the button, and
 * Safari ticks as the finger lifts, also while the other thumb is on the stick. Touches still bubble up to the pad, which
 * must not cancel them. Browsers without switches get nothing extra.
 */
export function tickOnTap(area: HTMLElement) {
  if (!('switch' in HTMLInputElement.prototype)) return;
  // One for each half, so two thumbs do not share. The left one is only there when that half is a button.
  for (const side of ['left', 'right']) {
    const tick = document.createElement('input');
    tick.type = 'checkbox';
    tick.setAttribute('switch', '');
    tick.setAttribute('aria-hidden', 'true');
    tick.tabIndex = -1;
    tick.className = 'tick ' + side;
    area.append(tick);
  }
}
