// Ctrl+C in a terminal goes to every program of its group, also to the docker commands that are
// just removing something. So the run gets a group of its own, and only it is told to stop.
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// Nothing of the caller may change what is measured or where: no address, no token, no number.
const KEPT = /^(PATH|HOME|USER|LOGNAME|SHELL|LANG|LC_.*|TERM|TMPDIR|DOCKER_(HOST|CONTEXT|CONFIG))$/;
const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => KEPT.test(name)));
const program = fileURLToPath(new URL('speed/cli.ts', import.meta.url));
const tsx = import.meta.resolve('tsx');
const run = spawn(process.execPath, ['--import', tsx, program, ...process.argv.slice(2)], {
  ...{ env, detached: true, stdio: 'inherit' },
});
for (const name of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(name, () => run.kill(name));
run.on('error', () => process.exit(1));
run.on('close', (code) => process.exit(code ?? 1));
