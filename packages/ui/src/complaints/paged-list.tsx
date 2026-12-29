import { useTranslation } from '@msrp/i18n';
import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { Alert } from '../alert.tsx';
import { problemText } from '../app/problem-text.ts';
import { Button } from '../button.tsx';
import { revealFocus } from '../reveal-focus.ts';
import type { Paged } from './paged.ts';
import styles from './complaints.module.css';

export interface PagedListProps<T> {
  readonly page: Paged<T>;
  /** Shown instead of an empty list. */
  readonly empty: string;
  readonly children: (items: readonly T[]) => ReactNode;
}

/** The entries, how many there are, and the button for more. */
export function PagedList<T>({ page, empty, children }: PagedListProps<T>) {
  const { t } = useTranslation();
  const { items, hasMore, isLoadingMore, moreFailed, onMore } = page;
  const place = useRef<HTMLDivElement>(null);
  const shown = useRef(items.length);
  useLayoutEffect(() => {
    // The button had the focus and is gone: the reader goes on with the first new entry.
    // Before the window around it, which would start again from its title.
    if (items.length > shown.current && !hasMore && document.activeElement === document.body) {
      // An entry can have more than one link.
      const entry = place.current?.querySelectorAll('[data-entry]')[shown.current];
      entry?.querySelector('a')?.focus();
    }
    shown.current = items.length;
    // It was pressed, and what has been added above it has moved it out of sight.
    if (place.current?.contains(document.activeElement)) revealFocus();
  }, [items.length, hasMore, moreFailed]);
  const count = t(hasMore ? 'search.shownMore' : 'search.shown', { number: items.length });
  return (
    <div ref={place} className={styles.block}>
      {items.length > 0 && children(items)}
      <p role="status" className={styles.note}>
        {items.length === 0 ? empty : count}
      </p>
      {moreFailed && <Alert kind="error">{problemText(t, undefined)}</Alert>}
      {hasMore && (
        <Button variant="secondary" pending={isLoadingMore} onClick={onMore}>
          {t('complaint.more')}
        </Button>
      )}
    </div>
  );
}
