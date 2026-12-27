import { video } from 'media-service/test-files';
import { PASSWORD, type Person, type StaffPerson } from './client.ts';
import { until } from './containers.ts';
import { CITY, type Scenario } from './scenario.ts';

const HOUR = 60 * 60 * 1000;

export interface Story {
  /** The backups, oldest first. The last one is the newest. */
  readonly sets: readonly string[];
  /** Everything that a tester has to know about the saved system. */
  readonly text: string;
}
export interface StoryOptions {
  /** Changes that only one side has seen: files, a blocked executor, emails that wait. */
  readonly hasLosses: boolean;
  /** Age of one more, older backup in days. */
  readonly olderDays?: number | undefined;
}

const cookies = ({ visitor }: Person) =>
  [...visitor.cookies].map(([name, value]) => `${name}=${value}`).join('; ');

/**
 * Invented people with work in progress, for testers of a restore. The account of one resident is
 * deleted after the older backup and before the newest one.
 */
export async function tellStory(it: Scenario, options: StoryOptions): Promise<Story> {
  const { people, root, portal } = it;
  const { processes } = it.source;
  const sets: string[] = [];
  const [stays, leaves] = [await people.resident('stays'), await people.resident('leaves')];
  const files = [
    await people.file(stays, await it.photo(), { cityId: CITY }),
    await people.file(stays, await video({ name: 'work.mp4' }), { kind: 'VIDEO', cityId: CITY }),
  ];
  const closed = await it.complaint(stays, 'Closed, with a photo, a video and evidence', files);
  const open = await it.complaint(stays, 'Waits in the queue');
  const taken = await it.complaint(stays, 'Taken by the second executor');
  const orphan = await it.complaint(leaves, 'Of the resident whose account is deleted');
  await leaves.visitor.do(204, 'PUT', `/complaints/${closed.id}/subscription`);
  for (const { id } of [closed, orphan]) await it.approve(portal, id);
  const staff = { cityId: CITY, unitIds: [await it.unitOf(closed.id)] };
  const executor = await people.staff(root, 'EXECUTOR', staff);
  const second = await people.staff(root, 'EXECUTOR', staff);
  await people.act(executor, closed.id, 'take');
  await people.act(second, taken.id, 'take');
  const evidence = async () => [await people.file(executor, await it.photo(), {})];
  await people.act(executor, closed.id, 'close', { evidenceMediaIds: await evidence() });
  for (const name of ['complaint', 'identity', 'media'] as const) await it.published(name);

  if (options.olderDays) {
    const now = new Date(Date.now() - options.olderDays * 24 * HOUR);
    sets.push(await it.backup({ now }));
  }

  const notes: string[] = [];
  if (options.hasLosses)
    notes.push(...(await lose(it, { stays, executor, second, taken, evidence })));
  else await processes.stop('complaint', 'media', 'notification');
  await leaves.visitor.do(204, 'DELETE', '/me');
  await it.published('identity');
  const emails = (await it.mail.to(stays.email)).length;
  if (!options.hasLosses) {
    await processes.start('notification');
    await stays.visitor.do(202, 'POST', '/auth/password/forgot', { email: stays.email });
    const token = await it.mail.token(stays.email, emails + 1);
    notes.push(`- Unused link for a new password of ${stays.email}, one hour: token \`${token}\``);
  }
  const half = await people.halfSignedIn(root.email);
  sets.push(await it.backup());

  const person = (who: string, { email }: Person) => `| ${who} | ${email} | |`;
  const member = (who: string, { email, secret, codes }: StaffPerson) =>
    `| ${who} | ${email} | 2FA secret \`${secret}\`, recovery code \`${codes[0]}\` |`;
  const text = [
    '# Invented people and complaints of the saved system',
    '',
    `Password of everybody: \`${PASSWORD}\`. The backups, oldest first: ${sets.join(', ')}.`,
    '',
    '| Who | Email | |',
    '|---|---|---|',
    member('Platform admin', root),
    member('Portal admin', portal),
    member('Executor', executor),
    member('Second executor', second),
    person('Resident', stays),
    person('Resident who deleted the account before the newest backup', leaves),
    '',
    '| Complaint | ID | Number |',
    '|---|---|---|',
    `| Closed, public, with evidence and a video | ${closed.id} | ${closed.number} |`,
    `| New | ${open.id} | ${open.number} |`,
    `| Taken by the second executor | ${taken.id} | ${taken.number} |`,
    `| Of the deleted account, public | ${orphan.id} | ${orphan.number} |`,
    '',
    'Signed in when the backup was made. Send these as the `cookie` header:',
    '',
    `- Resident: \`${cookies(stays)}\``,
    `- Platform admin: \`${cookies(root)}\``,
    `- Platform admin before the second step, ten minutes: \`${[...half.cookies].map((it) => it.join('=')).join('; ')}\``,
    ...notes,
    '',
  ].join('\n');
  return { sets, text };
}

interface Cast {
  readonly stays: Person;
  readonly executor: StaffPerson;
  readonly second: StaffPerson;
  readonly taken: { readonly id: string };
  readonly evidence: () => Promise<string[]>;
}

/** Ends with `complaint`, `media` and `notification` stopped. */
async function lose(it: Scenario, { stays, executor, second, taken, evidence }: Cast) {
  const { people, root } = it;
  const { processes } = it.source;
  const young = await it.complaint(stays, 'Its closing email has waited for 23 hours');
  const old = await it.complaint(stays, 'Its closing email has waited for 25 hours');
  for (const { id } of [young, old]) await people.act(executor, id, 'take');
  await it.published('complaint');
  await it.cutMail();
  for (const { id } of [young, old]) {
    await people.act(executor, id, 'close', { evidenceMediaIds: await evidence() });
  }
  await until(
    'two emails that wait',
    async () => {
      const rows = await it.sql(
        'notification',
        `SELECT 1 FROM complaint_delivery WHERE status = 'PENDING' AND attempts > 0`,
      );
      return rows.length === 2;
    },
    60_000,
  );
  const { scanner } = it.world.parts;
  await scanner.suspend();
  const upload = await people.upload(stays, await video({ name: 'late.mp4' }), {
    ...{ kind: 'VIDEO' as const, cityId: CITY },
  });
  const late = await it.complaint(stays, 'With a video that gets ready later', [upload]);
  await processes.stop('notification', 'complaint');
  for (const [{ id }, hours] of [
    [young, 23],
    [old, 25],
  ] as const) {
    await it.sql(
      'notification',
      `UPDATE complaint_notice SET created_at = $2 WHERE complaint_id = $1 AND kind = 'closed'`,
      [id, new Date(Date.now() - hours * HOUR)],
    );
  }
  await scanner.resume();
  await until(
    'the video is ready',
    async () => {
      const [row] = await it.sql<{ status: string }>(
        ...(['media', 'SELECT status FROM media WHERE id = $1', [upload]] as const),
      );
      return row?.status === 'READY';
    },
    120_000,
  );
  await it.published('media');
  await root.visitor.do(200, 'POST', `/staff/accounts/${second.id}/block`, {});
  await it.published('identity');
  await processes.stop('media');
  return [
    '',
    'What only one part of the saved system knows:',
    '',
    `- The second executor is blocked. Complaint ${taken.id} does not know it yet`,
    `- The video of complaint ${late.id} (${late.number}) is ready. The complaint does not know it yet`,
    `- Closing emails wait: of ${young.id} for 23 hours, of ${old.id} for 25 hours`,
  ];
}
