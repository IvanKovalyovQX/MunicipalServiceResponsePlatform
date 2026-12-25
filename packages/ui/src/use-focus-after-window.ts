import { useEffect, type RefObject } from 'react';
import { revealFocus } from './reveal-focus.ts';

/**
 * When a window closes, the focus must not end up nowhere: if the browser has nothing to return it
 * to, `fallback` takes it.
 */
export function useFocusAfterWindow(fallback: RefObject<HTMLElement | null>): void {
  useEffect(
    () => () => {
      // The browser has returned the focus, unless what had it is gone or there was nothing.
      if (document.activeElement === document.body) {
        fallback.current?.focus({ preventScroll: true });
      }
      revealFocus();
    },
    [fallback],
  );
}
