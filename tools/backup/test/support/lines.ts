/** The words that start the line of each proof. */
export const verdicts = (output: string): Record<string, string> =>
  Object.fromEntries(
    [...output.matchAll(/^(PASS|FAIL|NOTHING TO CHECK) ([A-Za-z0-9-]+(?: key)?)/gm)].map(
      ([, verdict = '', name = '']) => [name, verdict],
    ),
  );

const ALL = [
  'Databases',
  'Rows',
  'Migrations',
  'Files',
  'Map',
  'Evidence',
  'Append-only',
  '2FA key',
];
/** Every proof passes except those named here. */
export const allPassBut = (others: Record<string, string> = {}) => ({
  ...Object.fromEntries(ALL.map((name) => [name, 'PASS'])),
  ...others,
});
