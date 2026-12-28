/* `pnpm test:speed`: shows that all reads and the district maps keep their limits. */
import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { platform } from 'node:os';
import { join } from 'node:path';
import { REPOSITORY } from './checks.ts';
import { orchestrate } from './orchestrate.ts';
import { partOf, verdictOf, type Part } from './plan.ts';
import { clean, computerNow, loadNow, reportOf } from './report.ts';
import { Run } from './run.ts';

const say = (text: string) => console.log(text);

async function main(args: readonly string[]): Promise<number> {
  let part: Part | undefined;
  try {
    part = partOf(args);
  } catch (error) {
    say(`- ${error instanceof Error ? error.message : 'wrong arguments'}\nSPEED: FAILED`);
    return 1;
  }
  // `test-files` and the services name the image by this setting.
  process.env.MEDIA_TOOLS_IMAGE = 'msrp-media-tools';
  if (platform() === 'darwin') {
    spawn('caffeinate', ['-i', '-w', String(process.pid)], { stdio: 'ignore' })
      .on('error', () => undefined)
      .unref();
  }
  const startedAt = new Date();
  const [computer, before] = [await computerNow(), loadNow()];
  const run = new Run(part);
  const { reasons, seconds, isInterrupted } = await orchestrate(run.stages(), run.remove, {
    say: (name) => say(`${new Date().toISOString().slice(11, 19)} ${name}`),
  });
  const verdict = verdictOf(part, reasons, isInterrupted);
  if (isInterrupted) {
    for (const reason of reasons) say(clean(`- ${reason}`));
    say(verdict.lines.join('\n'));
    return verdict.code;
  }
  const load = { before, after: loadNow() };
  const text = reportOf({ computer, part, startedAt, load, ...run.found, seconds, verdict });
  // Failed checks have measured nothing, so there is nothing to keep.
  if (run.found.map || run.found.reads || run.found.mix || run.found.waiting) {
    const folder = join(REPOSITORY, '.cache/speed', startedAt.toISOString().replace(/[:.]/g, '-'));
    await mkdir(folder, { recursive: true });
    await writeFile(join(folder, 'record.md'), `${text}\n`);
    say(`Record: .cache/speed/${folder.split('/').at(-1)}/record.md\n`);
  }
  say(text);
  return verdict.code;
}

process.exit(await main(process.argv.slice(2)));
