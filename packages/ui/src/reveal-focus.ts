let keyboard = false;
if (typeof window !== 'undefined') {
  const options = { capture: true, passive: true };
  window.addEventListener('keydown', () => (keyboard = true), options);
  window.addEventListener('pointerdown', () => (keyboard = false), options);
}

/**
 * Call it after moving the page to something else than the focus. Who uses the keyboard must see
 * where the focus is. Who taps or clicks does not need that, and would lose what has just been shown.
 */
export function revealFocus(): void {
  const { activeElement } = document;
  if (keyboard && activeElement !== document.body) {
    activeElement?.scrollIntoView({ block: 'nearest' });
  }
}

/**
 * Moves the focus to the heading of new content. A panel that scrolls by itself starts at its top
 * again, but the page stays where it is, because on a phone it may be showing the map.
 */
export function focusHeading(heading: HTMLElement): void {
  heading.focus({ preventScroll: true });
  for (let part = heading.parentElement; part && part !== document.body; part = part.parentElement)
    part.scrollTop = 0;
  revealFocus();
}
