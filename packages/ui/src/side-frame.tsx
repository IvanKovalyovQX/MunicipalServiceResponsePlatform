import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { buttonClass } from './button.tsx';
import { Icon } from './icon.tsx';
import styles from './side-frame.module.css';

/** From this width the menu is a column beside the page. The same number is in the styles. */
const WIDE = '(min-width: 1024px)';

export interface SideFrameProps {
  /** The application name, as a link to the first page. */
  readonly name: ReactNode;
  readonly language: ReactNode;
  /** The name of the navigation for screen readers. */
  readonly label: string;
  /** The text of the button that opens the menu in a narrow window. */
  readonly menu: string;
  /** Who is signed in. */
  readonly person?: ReactNode;
  /** The present address. The menu closes when it changes. */
  readonly place: string;
  /** Links with an icon each. */
  readonly children: ReactNode;
}

/**
 * The header of an application with many sections: a column beside the page, and in a narrow window
 * a short header whose button opens the same links above the page. It stands before `main`.
 */
export function SideFrame(props: SideFrameProps) {
  const { name, language, label, menu, person, place, children } = props;
  const [isOpen, setIsOpen] = useState(false);
  const [lastPlace, setLastPlace] = useState(place);
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  /** The browser takes the focus from what disappears before anybody hears of the new width. */
  const lastFocus = useRef<Element>(null);
  const id = useId();
  if (place !== lastPlace) {
    setLastPlace(place);
    setIsOpen(false);
  }

  // A closed menu cannot keep the focus. In a wide window there is no button, and nothing happens.
  useLayoutEffect(() => {
    if (!isOpen && panel.current?.contains(document.activeElement)) button.current?.focus();
  }, [isOpen]);

  // What has the focus may be gone at the new width.
  useEffect(() => {
    const width = matchMedia(WIDE);
    const onChange = () => {
      const { activeElement, body } = document;
      const focus = activeElement === body ? lastFocus.current : activeElement;
      if (width.matches) {
        if (focus === button.current) panel.current?.querySelector('a')?.focus();
      } else if (panel.current?.contains(focus)) button.current?.focus();
      setIsOpen(false);
    };
    width.addEventListener('change', onChange);
    return () => width.removeEventListener('change', onChange);
  }, []);

  return (
    <header
      className={styles.frame}
      // Safari gives no focus to what the mouse presses, and then Escape would not come here.
      onClickCapture={({ target }) => {
        if (target instanceof Element) target.closest<HTMLElement>('a, button')?.focus();
      }}
      onFocus={({ target }) => {
        lastFocus.current = target;
      }}
      onBlur={({ relatedTarget }) => {
        if (relatedTarget) lastFocus.current = null;
      }}
      onKeyDown={({ key }) => {
        if (key !== 'Escape' || !isOpen) return;
        setIsOpen(false);
        button.current?.focus();
      }}
    >
      <span className={styles.name}>{name}</span>
      {language}
      <button
        ref={button}
        type="button"
        className={`${buttonClass('secondary')} ${styles.toggle}`}
        aria-expanded={isOpen}
        aria-controls={id}
        onClick={() => setIsOpen(!isOpen)}
      >
        <Icon name="menu" />
        {menu}
      </button>
      <div ref={panel} id={id} className={`${styles.panel} ${isOpen ? styles.open : ''}`}>
        <nav className={styles.links} aria-label={label}>
          {children}
        </nav>
        {person && <div className={styles.person}>{person}</div>}
      </div>
    </header>
  );
}
