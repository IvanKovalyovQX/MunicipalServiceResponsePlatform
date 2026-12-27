import type { HelpArticle } from './articles.ts';

/** One form for capitals, apostrophes and letters that are written in two ways. */
const normal = (text: string) =>
  text
    .normalize('NFC')
    .toLowerCase()
    .replaceAll(/[’ʼ‘′]/g, "'");

const partsOf = (query: string) => normal(query).split(/\s+/).filter(Boolean);

/** Whether the person has typed something to look for. */
export const isQuery = (query: string) => partsOf(query).length > 0;

/** The articles that contain every part of the query; first those whose title does. */
export function searchArticles(articles: readonly HelpArticle[], query: string): HelpArticle[] {
  const parts = partsOf(query);
  const has = (text: string) => {
    const words = normal(text);
    return parts.every((part) => words.includes(part));
  };
  const found = articles.filter(({ title, text }) => has(`${title}\n${text}`));
  return [...found.filter(({ title }) => has(title)), ...found.filter(({ title }) => !has(title))];
}
