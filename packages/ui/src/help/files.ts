/** The articles of `docs/help`, built into the application: path to Markdown. */
export const HELP_FILES = import.meta.glob<string>('../../../../docs/help/{uk,en}/*.md', {
  query: '?raw',
  import: 'default',
  eager: true,
});
