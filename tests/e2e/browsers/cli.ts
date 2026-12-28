/** `pnpm test:webkit`: the browser journeys in WebKit, over https on this computer. */
import { programs } from './programs.ts';
import { runWebKit } from './run.ts';

if (process.argv.length > 2) {
  console.error('pnpm test:webkit takes no arguments. Nothing was run.');
  process.exitCode = 2;
} else {
  process.loadEnvFile(new URL('../../../.env', import.meta.url));
  process.exitCode = await runWebKit(programs());
}
