import { distrustCommand, trustCommand } from './certificate.ts';
import type { Removal } from './remove.ts';
import { UNDER_WAY, type State } from './state.ts';
import { privateFile, publicCertificate, url, type Notes } from './system.ts';

export const messageOf = (error: unknown) =>
  error instanceof Error ? error.message : 'unknown error';

/** Addresses and paths only. The password and the keys are in the private file. */
export function describe({ system, certificate }: Notes): string {
  if (!system) return '';
  const { web, mailbox } = system;
  return [
    `Residents:       ${url(web.citizen)}`,
    `Staff portal:    ${url(web.portal)}`,
    `Admin panel:     ${url(web.admin)}`,
    `Emails:          http://127.0.0.1:${mailbox}`,
    `People, private: ${privateFile()}`,
    `Certificate:     ${publicCertificate()}`,
    `To trust it:     ${trustCommand({ authority: publicCertificate() })}`,
    `To remove it:    ${distrustCommand(certificate)}`,
    'Do not continue past a warning of the browser: then the certificate is not trusted yet.',
    'The eight services of this system can be reached from your network. Stay in one you trust.',
  ].join('\n');
}

export interface Steps {
  say(text: string): void;
  /** Rejects when the person stops the command. */
  readonly interrupted: Promise<never>;
  /** Why the start must not begin. Makes nothing. */
  check(): Promise<string | undefined>;
  make(): Promise<Notes>;
  /** Waits until nothing new can appear. */
  stop(): Promise<void>;
  look(): Promise<State>;
  finish(): Promise<void>;
  remove(): Promise<Removal>;
}

/** Either everything runs, or everything that was made is removed. */
export async function startSystem(steps: Steps): Promise<'RUNNING' | 'NOT STARTED'> {
  const { interrupted } = steps;
  const say = (text: string) => steps.say(text);
  const reason = await steps.check().catch(messageOf);
  if (reason) {
    say(`- ${reason}`);
    return 'NOT STARTED';
  }
  try {
    const notes = await Promise.race([steps.make(), interrupted]);
    const { broken } = await Promise.race([steps.look(), interrupted]);
    // This command itself is the start that is under way.
    const real = broken.filter((it) => it !== UNDER_WAY);
    if (real.length > 0) throw new Error(real.join('; '));
    await Promise.race([steps.finish(), interrupted]);
    say(`\n${describe(notes)}\n`);
    return 'RUNNING';
  } catch (error) {
    say(`- ${messageOf(error)}`);
    say('Removing what was made');
    await steps.stop();
    for (const it of (await steps.remove()).left) say(`- ${it}`);
    return 'NOT STARTED';
  }
}
