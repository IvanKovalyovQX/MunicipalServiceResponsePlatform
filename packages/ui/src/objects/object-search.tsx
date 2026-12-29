import type { ObjectSearchItem } from '@msrp/contracts';
import { toLocale, useTranslation } from '@msrp/i18n';
import { useEffect, useRef, useState, type Ref } from 'react';
import { Button } from '../button.tsx';
import { TextField } from '../fields.tsx';
import form from '../form.module.css';
import { StateMessage } from '../state-message.tsx';
import { ObjectList, type LinkTo } from './object-list.tsx';
import styles from './objects.module.css';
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
  }, [items.length, proceeding, button]);

  const problem = state.status === 'tooShort' || state.status === 'tooLong' ? state.status : null;
  return (
    <div className={styles.block}>
      <form
        ref={searchForm}
        role="search"
        className={styles.search}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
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
        {failed && <StateMessage kind="error" text={t('state.error')} />}
        {button && (
          <Button variant="secondary" pending={state.status === 'loading'} onClick={proceed}>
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
