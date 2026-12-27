// The tool with an env file and a clock of the test. Everything else is the real start.
import { main } from '../../src/main.ts';

const { BKTEST_ENV_FILE: envFile = '', BKTEST_NOW: now } = process.env;
/** A given time stands still. */
await main({ envFile, clock: { now: () => (now === undefined ? new Date() : new Date(now)) } });
