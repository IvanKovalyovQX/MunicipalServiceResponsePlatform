/* `pnpm test:look [--update]`: the look of the main pages against the committed pictures. */
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { problemsOf } from './problems.ts';
import { STORIES } from './stories.ts';

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const PICTURES = at('../pictures');

function run(command: string, args: readonly string[], cwd: string): boolean {
  return spawnSync(command, args, { cwd, stdio: 'inherit' }).status === 0;
}

function end(verdict: 'PASSED' | 'FAILED' | 'NOT RUN' | 'UPDATED', reasons: string[] = []): never {
  for (const reason of reasons) console.error(`- ${reason}`);
  console.log(`LOOK: ${verdict}`);
  process.exit(verdict === 'PASSED' || verdict === 'UPDATED' ? 0 : 1);
}

const args = process.argv.slice(2);
const isUpdate = args.length === 1 && args[0] === '--update';
if (args.length > 0 && !isUpdate) end('NOT RUN', ['use: pnpm test:look [--update]']);

const pictures = () =>
  existsSync(PICTURES) ? readdirSync(PICTURES).filter((name) => name.endsWith('.png')) : [];
const found = { platform: process.platform, wanted: STORIES, built: STORIES };
const early = problemsOf({ ...found, pictures: pictures() }, isUpdate);
if (early.length > 0) end('NOT RUN', early);

if (!run('pnpm', ['--filter', '@msrp/ui', 'build:storybook'], at('../../..'))) {
  end('NOT RUN', ['Storybook was not built']);
}
const index = readFileSync(at('../../../packages/ui/storybook-static/index.json'), 'utf8');
const { entries } = JSON.parse(index) as { entries: Record<string, unknown> };
const late = problemsOf({ ...found, built: Object.keys(entries), pictures: pictures() }, isUpdate);
if (late.length > 0) end('NOT RUN', late);

const update = `--update-snapshots=${isUpdate ? 'changed' : 'none'}`;
const isPassed = run('pnpm', ['exec', 'playwright', 'test', update], at('..'));
end(isPassed ? (isUpdate ? 'UPDATED' : 'PASSED') : 'FAILED');
