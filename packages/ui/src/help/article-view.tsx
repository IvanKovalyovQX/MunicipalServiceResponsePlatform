import { toLocale, useTranslation } from '@msrp/i18n';
import type { ReactNode } from 'react';
import { LinkList } from '../link-list.tsx';
import { relatedTo, type HelpArticle } from './articles.ts';
import styles from './help.module.css';
import type { Block, Inline } from './markdown.ts';

/** The blocks of an article never change their places, so the place is the key. */
const Text = ({ text }: { text: Inline }) =>
  text.map((part, place) =>
    part.bold ? <strong key={place}>{part.text}</strong> : <span key={place}>{part.text}</span>,
  );

/** Wide content scrolls here, so that the page does not scroll sideways. */
const Scroll = ({ label, children }: { label: string; children: ReactNode }) => (
  <div role="group" aria-label={label} tabIndex={0} className={styles.scroll}>
    {children}
  </div>
);

function BlockView({ block, heading }: { block: Block; heading: string }) {
  const { t } = useTranslation();
  switch (block.kind) {
    case 'heading':
      return block.level === 2 ? <h2>{block.text}</h2> : <h3>{block.text}</h3>;
    case 'paragraph':
      return (
        <p>
          <Text text={block.text} />
        </p>
      );
    case 'list': {
      const items = block.items.map((item, place) => (
        <li key={place}>
          <Text text={item} />
        </li>
      ));
      return block.ordered ? <ol>{items}</ol> : <ul>{items}</ul>;
    }
    case 'table':
      return (
        <Scroll label={t('help.table', { heading })}>
          <table>
            <thead>
              <tr>
                {block.head.map((cell, place) => (
                  <th key={place} scope="col">
                    <Text text={cell} />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row, line) => (
                <tr key={line}>
                  {row.map((cell, place) => (
                    <td key={place}>
                      <Text text={cell} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </Scroll>
      );
    case 'code':
      return (
        <Scroll label={t('help.command', { heading })}>
          <pre>
            <code>{block.text}</code>
          </pre>
        </Scroll>
      );
  }
}

/** The heading that a block stands under, or the title. */
const headingAbove = ({ title, blocks }: HelpArticle, place: number) =>
  blocks.slice(0, place).findLast((block) => block.kind === 'heading')?.text ?? title;

export interface ArticleViewProps {
  readonly article: HelpArticle;
  /** A link to a related article, with its title. */
  readonly link: (article: HelpArticle) => ReactNode;
  /** The text stands in a block with its own edge. */
  readonly framed?: boolean;
}

/** The text of an article and the articles that it names. The title is the heading of the page. */
export function ArticleView({ article, link, framed = false }: ArticleViewProps) {
  const { t, i18n } = useTranslation();
  const related = relatedTo(toLocale(i18n.language), article);
  return (
    <>
      <div className={`${styles.article} ${framed ? styles.box : ''}`}>
        {article.blocks.map((block, place) => (
          <BlockView key={place} block={block} heading={headingAbove(article, place)} />
        ))}
      </div>
      {related.length > 0 && (
        <div className={styles.related}>
          <h2>{t('help.related')}</h2>
          <LinkList
            label={t('help.related')}
            items={related.map((other) => ({ id: other.slug, link: link(other) }))}
          />
        </div>
      )}
    </>
  );
}
