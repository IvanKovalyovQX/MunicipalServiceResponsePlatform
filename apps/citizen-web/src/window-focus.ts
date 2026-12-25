import { revealFocus } from '@msrp/ui';
import { useEffect, type RefObject } from 'react';

/** When a window over the map closes, the focus must not end up nowhere: the search field takes it. */
export function useFocusAfterWindow(searchField: RefObject<HTMLInputElement | null>): void {
  useEffect(
    () => () => {
      // The browser has returned the focus, unless what had it is gone or there was nothing.
      if (document.activeElement === document.body) {
        searchField.current?.focus({ preventScroll: true });
      }
      revealFocus();
    },
    [searchField],
  );
}
