import type { ukHelp } from './uk-help.ts';

export const enHelp: typeof ukHelp = {
  title: 'Help',
  search: 'Search the help',
  searchHint:
    'Searches the titles and text of the articles for your role. Part of a word is enough.',
  list: 'Help articles',
  found: 'Articles found: {{number}}',
  none: 'Nothing found. Try a shorter part of a word, for example without its ending.',
  all: 'All help articles',
  related: 'Related articles',
  notFoundTitle: 'Article not found',
  notFound: 'This article does not exist or is not for your role.',
  link: 'Help: {{title}} (opens in a new tab)',
  table: 'Table: {{heading}}',
  command: 'Command: {{heading}}',
};
