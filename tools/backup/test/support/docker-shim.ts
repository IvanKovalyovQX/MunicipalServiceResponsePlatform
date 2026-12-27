import { execFileSync } from 'node:child_process';
import { chmod, mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { until } from './containers.ts';

export interface Rule {
  /** A part of the arguments, for example `--dbname=geo`. */
  readonly match: string;
  /**
   * `hold` waits before the command starts, once. `fail` never starts it. `stall` starts it and
   * gives it the first kilobytes of its input only, as long as the caller lives.
   */
  readonly action: 'hold' | 'fail' | 'stall';
  readonly stderr?: string;
}

const whereIs = (name: string) => execFileSync('which', [name], { encoding: 'utf8' }).trim();
const real = whereIs('docker');
const realGit = whereIs('git');
const quote = (text: string) => `'${text.replaceAll("'", `'\\''`)}'`;

/** A `docker` in front of the real one. It writes down every call and never reaches shared ones. */
export class DockerShim {
  private constructor(
    readonly folder: string,
    private readonly rules: readonly Rule[],
  ) {}

  static async create(folder: string, rules: readonly Rule[] = []): Promise<DockerShim> {
    await mkdir(folder, { recursive: true });
    const shim = new DockerShim(folder, rules);
    const at = (name: string) => quote(join(folder, name));
    const script = [
      '#!/bin/sh',
      `printf '%s\\n' "$*" | tr '\\n' ' ' >> ${at('calls')}; echo >> ${at('calls')}`,
      `env >> ${at('environments')}`,
      `if printf '%s ' "$*" | grep -Eq '(^| )(msrp-[a-z]+-[0-9]+|compose|prune) '; then`,
      `  printf '%s\\n' "$*" >> ${at('refused')}; exit 97`,
      'fi',
      ...rules.flatMap(({ match, action, stderr = '' }, index) => [
        `case "$*" in *${quote(match)}*)`,
        ...(action === 'fail'
          ? [`  : > ${at(`${index}.hit`)}; printf '%s' ${quote(stderr)} >&2; exit 1;;`]
          : action === 'stall'
            ? [
                `  if mkfifo ${at(`${index}.hit`)} 2>/dev/null; then`,
                // The program takes the place of this script, so whoever ends it ends the program.
                `    exec 3<&0; { head -c 4096 <&3; while kill -0 $$; do sleep 0.05; done; } >${at(`${index}.hit`)} 2>/dev/null &`,
                `    exec ${quote(real)} "$@" <${at(`${index}.hit`)}`,
                '  fi;;',
              ]
            : [
                `  if mkdir ${at(`${index}.hit`)} 2>/dev/null; then`,
                `    while [ ! -e ${at(`${index}.go`)} ] && kill -0 $PPID 2>/dev/null; do sleep 0.05; done`,
                '  fi;;',
              ]),
        'esac',
      ]),
      `exec ${quote(real)} "$@"`,
    ].join('\n');
    // Every other program that the tool may start is seen as well.
    const git = `#!/bin/sh\nenv >> ${at('environments')}\nexec ${quote(realGit)} "$@"`;
    await writeFile(join(folder, 'git'), git);
    await chmod(join(folder, 'git'), 0o755);
    await writeFile(join(folder, 'calls'), '');
    await writeFile(join(folder, 'environments'), '');
    await writeFile(join(folder, 'docker'), script);
    await chmod(join(folder, 'docker'), 0o755);
    return shim;
  }

  private indexOf(match: string): number {
    const index = this.rules.findIndex((rule) => rule.match === match);
    if (index === -1) throw new Error(`No rule for ${match}`);
    return index;
  }

  /** Resolves when the held or failed call was made. */
  arrived = (match: string) =>
    until(`docker ${match}`, () => this.has(`${this.indexOf(match)}.hit`));

  release = (match: string) => writeFile(join(this.folder, `${this.indexOf(match)}.go`), '');

  calls = async () =>
    (await readFile(join(this.folder, 'calls'), 'utf8')).split('\n').filter(Boolean);
  /** Of every `docker` and `git` that was started. */
  environments = () => readFile(join(this.folder, 'environments'), 'utf8');
  refused = () => readFile(join(this.folder, 'refused'), 'utf8').catch(() => '');

  private has = (name: string) =>
    stat(join(this.folder, name)).then(
      () => true,
      () => false,
    );
}
