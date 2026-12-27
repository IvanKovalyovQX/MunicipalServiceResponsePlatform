// One process, so that signals and the exit code reach the caller unchanged.
import { register } from 'tsx/esm/api';

register();
await import('./src/cli.ts');
