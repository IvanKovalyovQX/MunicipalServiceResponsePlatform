import { useEffect, useRef, type ReactNode } from 'react';
import styles from './form.module.css';
import { focusHeading } from './reveal-focus.ts';

export function useDocumentTitle(title: string): void {
  useEffect(() => {
    document.title = title;
  }, [title]);
}

/**
 * Moves the focus to the page heading after a route change, so that screen readers announce the new
 * page. The heading may appear later, when the data has loaded.
 */
export function useHeadingFocus(pathname: string): void {
  const previous = useRef(pathname);
  useEffect(() => {
    if (previous.current === pathname) return;
    previous.current = pathname;
    // A redirect while the application opens is not a navigation by the user.
    if (!navigator.userActivation.hasBeenActive) return;
    const focusNewPage = () => {
      // A dialog that opened together with the page keeps the focus.
      if (document.querySelector('dialog[open]')) return true;
      const heading = document.querySelector<HTMLElement>('main h1');
      if (!heading) return false;
      heading.tabIndex = -1;
      // A new page starts at its top, also where the heading stands under a map.
      scrollTo(0, 0);
      focusHeading(heading);
      return true;
    };
    if (focusNewPage()) return;
    const stop = () => {
      observer.disconnect();
      removeEventListener('keydown', stop);
    };
    const observer = new MutationObserver(() => {
      if (focusNewPage()) stop();
    });
    observer.observe(document.body, { childList: true, subtree: true });
    // Once the user has moved on, taking the focus back would be a surprise.
    addEventListener('keydown', stop);
    return stop;
  }, [pathname]);
}

export interface PageLayoutProps {
  readonly header: ReactNode;
  readonly title: string;
  readonly appName: string;
  readonly children: ReactNode;
  readonly wide?: boolean;
  /** For a table: wider than `wide`. */
  readonly broad?: boolean;
  /** One column for reading, wider than a form. */
  readonly reading?: boolean;
  /** On a phone the buttons of the page are as wide as what holds them. */
  readonly wideButtons?: boolean;
  /** For a page before sign-in: the content stands in one centred card. */
  readonly card?: boolean;
  /** For a result that replaces a form on the same address: its heading takes the focus. */
  readonly focusTitle?: boolean;
  /** The heading comes together with the content, and only then takes the focus. */
  readonly isLoading?: boolean;
}

export function PageLayout(props: PageLayoutProps) {
  const {
    header,
    title,
    appName,
    children,
    wide = false,
    broad = false,
    reading = false,
    wideButtons = false,
    card = false,
    focusTitle = false,
    isLoading = false,
  } = props;
  const heading = useRef<HTMLHeadingElement>(null);
  useDocumentTitle(`${title} – ${appName}`);
  useEffect(() => {
    if (focusTitle) heading.current?.focus();
  }, [focusTitle]);
  const classes = [
    styles.page,
    wide && styles.wide,
    broad && styles.broad,
    reading && styles.reading,
    wideButtons && styles.wideButtons,
    card && styles.card,
  ].filter(Boolean);
  return (
    <>
      {header}
      <main className={classes.join(' ')}>
        {!isLoading && (
          <h1 ref={heading} tabIndex={-1}>
            {title}
          </h1>
        )}
        {children}
      </main>
    </>
  );
}
