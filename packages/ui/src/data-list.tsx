import {
  useLayoutEffect,
  useRef,
  type MouseEvent as PressEvent,
  type ReactNode,
  type RefObject,
} from 'react';
import styles from './data-list.module.css';
import { useWide } from './use-wide.ts';

export interface DataListProps<T extends { readonly id: string }> {
  /** The name of the table or of the list. */
  readonly label: string;
  /** Says how the entries are sorted. */
  readonly order: string;
  readonly columns: readonly string[];
  readonly items: readonly T[];
  /** One cell for each column. The first names the row and has its only link. */
  readonly cells: (item: T) => readonly ReactNode[];
  /** The same facts for a narrow window, with the same link. */
  readonly card: (item: T) => ReactNode;
  /** What the link does, for a press beside it. */
  readonly onOpen: (item: T) => void;
  /** Holds the entries, each with `data-entry`. */
  readonly place: RefObject<HTMLDivElement | null>;
}

/** A press on the link is its own, one with a key means the link, and marked text is to be copied. */
function isForEntry({ target, metaKey, ctrlKey, shiftKey, altKey }: PressEvent): boolean {
  const isControl = target instanceof Element && target.closest('a, button') !== null;
  const isMarked = getSelection()?.isCollapsed === false;
  return !isControl && !isMarked && !metaKey && !ctrlKey && !shiftKey && !altKey;
}

const entriesIn = (place: Element | null) => [...(place?.querySelectorAll('[data-entry]') ?? [])];

/**
 * Entries that lead to a page each: a table in a wide window, cards in a narrow one. Only one of
 * them is on the page. The link stays the only thing that the keyboard meets.
 */
export function DataList<T extends { readonly id: string }>(props: DataListProps<T>) {
  const { label, order, columns, items, cells, card, onOpen, place } = props;
  const focused = useRef(-1);
  const isWide = useWide(() => {
    focused.current = entriesIn(place.current).findIndex((entry) =>
      entry.contains(document.activeElement),
    );
  });
  useLayoutEffect(() => {
    // Only another width replaces the entries.
    entriesIn(place.current)[focused.current]?.querySelector('a')?.focus();
    focused.current = -1;
  }, [isWide, place]);

  const entry = (item: T) => ({
    'data-entry': true,
    onClick: (event: PressEvent) => {
      if (isForEntry(event)) onOpen(item);
    },
  });
  return (
    <div ref={place} className={styles.place} data-list>
      <p className={styles.note}>{order}</p>
      {isWide ? (
        <table className={styles.table} aria-label={label}>
          <thead>
            <tr>
              {columns.map((column) => (
                <th key={column} scope="col" className={styles.note}>
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {items.map((item) => {
              const [name, ...facts] = cells(item);
              return (
                <tr key={item.id} {...entry(item)}>
                  <th scope="row">
                    <div className={styles.cell}>{name}</div>
                  </th>
                  {facts.map((fact, index) => (
                    <td key={columns[index + 1]}>
                      <div className={styles.cell}>{fact}</div>
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      ) : (
        // The role by name: Safari takes it away from a list without markers.
        <ul role="list" className={styles.cards} aria-label={label}>
          {items.map((item) => (
            <li key={item.id} {...entry(item)}>
              {card(item)}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
