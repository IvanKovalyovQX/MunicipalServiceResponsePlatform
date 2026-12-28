import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { run } from './machine.ts';
import { REPOSITORY } from './system.ts';

const FORM = join(REPOSITORY, 'tests/human/record-form.md');
export const RECORD = join(REPOSITORY, 'reviews/human-check.stage1-human-check.md');

/** What was built, in the head of the record. Answers that are there already stay. */
export async function writeBuildIntoRecord(now: Date, path = RECORD): Promise<void> {
  const git = (...args: string[]) => run('git', ['-C', REPOSITORY, ...args]);
  const isChanged = (await git('status', '--porcelain', '--untracked-files=no')) !== '';
  const line = `Built: ${now.toISOString()}, commit ${await git('rev-parse', '--short', 'HEAD')}, ${isChanged ? 'with changes that are not committed' : 'no other changes'}`;
  let text: string;
  try {
    text = readFileSync(path, 'utf8');
  } catch {
    text = readFileSync(FORM, 'utf8');
  }
  writeFileSync(path, text.replace(/^Built:.*$/m, line));
}
