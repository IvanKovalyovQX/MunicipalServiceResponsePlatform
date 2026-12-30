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
  readonly order?: string;
  readonly columns: readonly string[];
  /** Of each column, where it has a fixed one. Without it they fit a complaint and its status. */
  readonly widths?: readonly (string | undefined)[];
  readonly items: readonly T[];
  /** One cell for each column. The first names the row. */
  readonly cells: (item: T) => readonly ReactNode[];
  /** The same facts for a narrow window, with the same link or buttons. */
  readonly card: (item: T) => ReactNode;
  /** What the only link of an entry does, for a press beside it. Without it a press does nothing. */
  readonly onOpen?: (item: T) => void;
  /** Holds the entries, each with `data-entry`. */
  readonly place: RefObject<HTMLDivElement | null>;
}

/** A press on the link is its own, one with a key means the link, and marked text is to be copied. */
function isForEntry({ target, metaKey, ctrlKey, shiftKey, altKey }: PressEvent): boolean {
  const isControl = target instanceof Element && target.closest('a, button') !== null;
  const isMarked = getSelection()?.isCollapsed === false;
  return !isControl && !isMarked && !metaKey && !ctrlKey && !shiftKey && !altKey;
}

const controlsIn = (entry: Element | undefined) => [
  ...(entry?.querySelectorAll<HTMLElement>('a, button') ?? []),
];
const entriesIn = (place: Element | null) => [...(place?.querySelectorAll('[data-entry]') ?? [])];

/**
 * Entries that lead to a page each, or have buttons: a table in a wide window, cards in a narrow one. Only one of
 * them is on the page. The keyboard meets only the link or the buttons.
 */
export function DataList<T extends { readonly id: string }>(props: DataListProps<T>) {
  const { label, order, columns, widths, items, cells, card, onOpen, place } = props;
  const focused = useRef({ entry: -1, control: -1 });
  const isWide = useWide(() => {
    const entries = entriesIn(place.current).map(controlsIn);
    const isFocused = (control: Element) => control === document.activeElement;
    const entry = entries.findIndex((controls) => controls.some(isFocused));
    focused.current = { entry, control: entries[entry]?.findIndex(isFocused) ?? -1 };
  });
  useLayoutEffect(() => {
    // Only another width replaces the entries.
    const { entry, control } = focused.current;
    controlsIn(entriesIn(place.current)[entry])[control]?.focus();
    focused.current = { entry: -1, control: -1 };
  }, [isWide, place]);

  const entry = (item: T) => ({
    'data-entry': true,
    ...(onOpen && {
      className: styles.opens,
      onClick: (event: PressEvent) => {
        if (isForEntry(event)) onOpen(item);
      },
    }),
  });
  return (
    <div ref={place} className={styles.place} data-list>
      {order && <p className={styles.note}>{order}</p>}
      {isWide ? (
        <table className={`${styles.table} ${widths ? '' : styles.numbered}`} aria-label={label}>
          <thead>
            <tr>
              {columns.map((column, index) => (
                <th
                  key={column}
                  scope="col"
                  className={styles.note}
                  style={{ width: widths?.[index] }}
                >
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
