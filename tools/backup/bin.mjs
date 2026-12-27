// One process, so that signals and the exit code reach the caller unchanged.
import { register } from 'tsx/esm/api';

const env = { ...process.env };
// The first start compiles the code with another program. It gets no key, password or address.
for (const name of Object.keys(process.env)) {
  if (/(KEY|SECRET|PASSWORD|TOKEN|URL)$/.test(name)) delete process.env[name];
}
register();
const { main } = await import('./src/main.ts');
await main({ env });
