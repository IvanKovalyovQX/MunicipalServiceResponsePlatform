import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { goToHeading } from './go-to-heading.ts';

export interface LeavingProps {
  readonly children: ReactNode;
  /** Where the focus goes. The start of the page, unless another place is given. */
  readonly goTo?: () => void;
}

/** What can disappear while it has the focus. */
export function Leaving({ children, goTo = goToHeading }: LeavingProps) {
  const place = useRef<HTMLSpanElement>(null);
  const go = useRef(goTo);
  useLayoutEffect(() => {
    go.current = goTo;
  });
  useLayoutEffect(() => {
    const own = place.current;
    return () => {
      // Still on the page here, and gone right after.
      if (own?.contains(document.activeElement)) queueMicrotask(() => go.current());
    };
  }, []);
  return (
    <span ref={place} style={{ display: 'contents' }}>
      {children}
    </span>
  );
}
