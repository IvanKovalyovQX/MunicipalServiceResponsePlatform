import type { ObjectSearchItem } from '@msrp/contracts';
import { toLocale, useTranslation } from '@msrp/i18n';
import { useEffect, useRef, useState, type Ref } from 'react';
import { Button } from '../button.tsx';
import { TextField } from '../fields.tsx';
import form from '../form.module.css';
import { revealFocus } from '../reveal-focus.ts';
import { StateMessage } from '../state-message.tsx';
import { ObjectList, type LinkTo } from './object-list.tsx';
import styles from './objects.module.css';
import { showAnswer } from './show-answer.ts';
import { useObjectSearch, type SearchObjects, type SearchState } from './use-object-search.ts';

export interface ObjectSearchProps {
  readonly search: SearchObjects;
  /** Whether too little is typed to search for. Then nothing is requested. */
  readonly isTooShort: (query: string) => boolean;
  readonly link: LinkTo<ObjectSearchItem>;
  readonly inputRef?: Ref<HTMLInputElement>;
}

/** Search for objects by address or name. It starts on Enter or the button, not while typing. */
export function ObjectSearch({ search, isTooShort, link, inputRef }: ObjectSearchProps) {
  const { t, i18n } = useTranslation();
  const locale = toLocale(i18n.language);
  const [query, setQuery] = useState('');
  const { state, start, proceed } = useObjectSearch(search, isTooShort);
  const place = useRef<HTMLDivElement>(null);
  const results = useRef<HTMLDivElement>(null);
  const searchForm = useRef<HTMLFormElement>(null);

  const items = 'items' in state ? state.items : [];
  const more = 'nextCursor' in state && state.nextCursor !== null;
  const failed = state.status === 'error';
  const proceeding = 'proceeding' in state && state.proceeding;
  // One button for the next page and for another attempt, so that it keeps the focus.
  const button = more || failed || (proceeding && state.status === 'loading');
  const count = useRef(0);
  useEffect(() => {
    // Without the button, the focus moves to the first new result, or back to the field.
    if (proceeding && !button && document.activeElement === document.body) {
      const links = results.current?.querySelectorAll<HTMLElement>('li a');
      const field = searchForm.current?.querySelector('input');
      (links?.[count.current] ?? field)?.focus();
    }
    count.current = items.length;
    // It was pressed, and what has been added above it has moved it out of sight.
    if (results.current?.contains(document.activeElement)) revealFocus();
  }, [items.length, proceeding, button, failed]);

  /** What had the focus when a first answer was asked for. */
  const askedAt = useRef<Element | null>(undefined);
  useEffect(() => {
    if (askedAt.current === undefined || state.status === 'loading') return;
    const { activeElement } = document;
    // Somebody who has gone on to something else meanwhile is left alone.
    const isWaiting = activeElement === askedAt.current || !askedAt.current?.isConnected;
    askedAt.current = undefined;
    if (isWaiting && place.current) showAnswer(place.current);
  }, [state]);

  const problem = state.status === 'tooShort' || state.status === 'tooLong' ? state.status : null;
  return (
    <div ref={place} className={styles.block}>
      <form
        ref={searchForm}
        role="search"
        className={styles.search}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          askedAt.current = document.activeElement;
          start(query);
        }}
      >
        <TextField
          name="q"
          label={t('search.label')}
          value={query}
          onChange={setQuery}
          error={problem ? t(`search.${problem}`) : undefined}
          inputRef={inputRef}
          optional
        />
        <Button type="submit">{t('search.submit')}</Button>
      </form>
      {/* Always present, so that screen readers notice every change. */}
      <div role="status" className={problem ? form.announcement : styles.status}>
        {problem ? t(`search.${problem}`) : <Progress state={state} />}
      </div>
      <div ref={results} className={styles.block}>
        {items.length > 0 && (
          <ObjectList
            label={t('search.results')}
            items={items}
            title={({ title }) => title[locale]}
            notes={({ kind, type, districtName, segmentCount }) => [
              kind === 'STREET' ? t('object.street') : t(`object.types.${type}`),
              districtName[locale],
              segmentCount ? t('object.sectionCount', { number: segmentCount }) : undefined,
            ]}
            link={link}
          />
        )}
        {failed && <StateMessage compact kind="error" text={t('state.error')} />}
        {button && (
          <Button
            variant="secondary"
            pending={state.status === 'loading'}
            onClick={() => {
              // Another attempt at the first page, and not the next one.
              if (items.length === 0) askedAt.current = document.activeElement;
              proceed();
            }}
          >
            {t(failed || !more ? 'state.retry' : 'search.more')}
          </Button>
        )}
      </div>
    </div>
  );
}

function Progress({ state }: { state: SearchState }) {
  const { t } = useTranslation();
  if (state.status === 'loading') return <p>{t('search.loading')}</p>;
  if (state.status !== 'ready') return null;
  const { items, nextCursor } = state;
  if (items.length === 0) return <p>{t('search.none')}</p>;
  return <p>{t(nextCursor ? 'search.shownMore' : 'search.shown', { number: items.length })}</p>;
}
