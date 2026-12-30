import { useEffect, useLayoutEffect, useRef, useState } from 'react';

/** From this width a page has room for a table, and the menu is a column beside it. */
const WIDE = '(min-width: 1024px)';

/**
 * Whether the window is that wide. `beforeChange` runs while the parts of the old width are still
 * on the page, so it can see what has the focus.
 */
export function useWide(beforeChange?: () => void): boolean {
  const [isWide, setIsWide] = useState(() => matchMedia(WIDE).matches);
  const before = useRef(beforeChange);
  useLayoutEffect(() => {
    before.current = beforeChange;
  });
  useEffect(() => {
    const width = matchMedia(WIDE);
    const onChange = () => {
      before.current?.();
      setIsWide(width.matches);
    };
    width.addEventListener('change', onChange);
    return () => width.removeEventListener('change', onChange);
  }, []);
  return isWide;
}
