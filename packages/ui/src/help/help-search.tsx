import type { StaffRole } from '@msrp/contracts';
import { toLocale, useTranslation } from '@msrp/i18n';
import { useState, type ReactNode } from 'react';
import { TextField } from '../fields.tsx';
import { LinkList } from '../link-list.tsx';
import { articlesFor, type HelpArticle } from './articles.ts';
import styles from './help.module.css';
import { isQuery, searchArticles } from './search.ts';

export interface HelpSearchProps {
  readonly role: StaffRole;
  /** A link to the article, with its title. */
  readonly link: (article: HelpArticle) => ReactNode;
}

/** The articles of a role, filtered while the person types. Nothing is sent anywhere. */
export function HelpSearch({ role, link }: HelpSearchProps) {
  const { t, i18n } = useTranslation();
  const [query, setQuery] = useState('');
  const isSearching = isQuery(query);
  const found = searchArticles(articlesFor(toLocale(i18n.language), role), query);
  let news = '';
  if (isSearching)
    news = found.length > 0 ? t('help.found', { number: found.length }) : t('help.none');
  return (
    <>
      <TextField
        label={t('help.search')}
        hint={t('help.searchHint')}
        name="help-search"
        optional
        value={query}
        onChange={setQuery}
      />
      <div className={styles.results}>
        {/* Always here: a region that appears together with its text may not be read out. */}
        <p role="status">{news}</p>
        {found.length > 0 && (
          <LinkList
            label={t('help.list')}
            items={found.map((article) => ({ id: article.slug, link: link(article) }))}
          />
        )}
      </div>
    </>
  );
}
