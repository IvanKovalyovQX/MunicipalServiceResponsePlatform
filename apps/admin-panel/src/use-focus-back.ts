import { useLayoutEffect, useRef } from 'react';
import { goToHeading } from './go-to-heading.ts';

/** The button that opened a window: the entry it belongs to, if any, and its text. */
export interface Opener {
  readonly id?: string;
  readonly label: string;
}

/**
 * The browser gives the focus back to the button that opened a window. If another width has replaced
 * that button in the meantime, this gives it to the same button of the same entry, and to the
 * heading if there is none any more.
 */
export function useFocusBack(opener: Opener | undefined): void {
  const last = useRef(opener);
  useLayoutEffect(() => {
    const before = last.current;
    last.current = opener;
    if (!before || opener || document.activeElement !== document.body) return;
    const { id = '', label } = before;
    const buttons = document.querySelectorAll<HTMLElement>(
      `[data-actions="${CSS.escape(id)}"] button`,
    );
    const same = [...buttons].find(({ textContent }) => textContent === label);
    if (same) same.focus();
    else goToHeading();
  });
}
