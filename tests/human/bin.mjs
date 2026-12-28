// Ctrl+C in a terminal goes to every program of its group, also to the docker commands that are
// just removing something. So the command gets a group of its own, and only it is told to stop.
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// Nothing of the caller may change what is started or where: no address, no token, no number.
const KEPT = /^(PATH|HOME|USER|LOGNAME|SHELL|LANG|LC_.*|TERM|TMPDIR|DOCKER_(HOST|CONTEXT|CONFIG))$/;
const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => KEPT.test(name)));
const args = process.argv.slice(2).filter((it) => it !== '--');
const program = fileURLToPath(new URL('src/cli.ts', import.meta.url));
const folder = fileURLToPath(new URL('../../.cache/try', import.meta.url));
// The title by which `remove` finds a start that is under way.
const title = args[0] === 'start' ? [`--title=msrp-try:${folder}#start`] : [];
const options = [...title, '--import', import.meta.resolve('tsx'), program, ...args];
const run = spawn(process.execPath, options, { env, detached: true, stdio: 'inherit' });
for (const name of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(name, () => run.kill(name));
run.on('error', () => process.exit(1));
run.on('close', (code) => process.exit(code ?? 1));
