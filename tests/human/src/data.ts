/* Invented people and complaints, made the way people make them. */
import type { Person, StaffPerson } from 'backup/test/support/client.ts';
import { until } from 'backup/test/support/containers.ts';
import type { Scenario } from 'backup/test/support/scenario.ts';
import { photo, video } from 'media-service/test-files';

const mail = (name: string) => `${name}@example.test`;
interface Unit {
  readonly id: string;
  readonly districtId: string;
  readonly categoryId: string;
}
interface Place {
  readonly id: string;
  readonly title: { readonly uk: string };
  readonly districtName: { readonly uk: string };
}
interface Sent {
  readonly id: string;
  readonly number: number;
}
export interface Filled {
  readonly people: string;
  /** Public, with a file. */
  readonly complaintId: string;
}

/** The services copy the cities and categories of each other now and then. */
async function cityIsKnown({ people, sql }: Scenario, cityId: string): Promise<void> {
  for (const list of ['units', 'categories', 'rejection-reasons']) {
    await until(
      `the ${list} of Kyiv`,
      async () => {
        const path = `/cities/${cityId}/${list}`;
        const { status, body } = await people.visitor().ask<{ items?: unknown[] }>('GET', path);
        return status === 200 && (body.items?.length ?? 0) > 0;
      },
      120_000,
    );
  }
  const query = 'SELECT 1 FROM city WHERE id = $1 AND published';
  const isKnown = async () => (await sql('complaint', query, [cityId])).length > 0;
  await until('Kyiv in complaint-service', isKnown, 120_000);
}

/** A unit that takes the complaints of one category in its own district, and a building there. */
async function placeOf({ people, sql }: Scenario, cityId: string) {
  const [unit] = await sql<Unit>(
    'catalog',
    `SELECT u.id, u.district_id AS "districtId", r.category_id AS "categoryId"
     FROM routing_rule r JOIN unit u ON u.id = r.unit_id JOIN category c ON c.id = r.category_id
     WHERE c.city_id = $1 AND u.district_id = r.district_id ORDER BY r.category_id, u.id LIMIT 1`,
    [cityId],
  );
  const [building] = await sql<{ id: string }>(
    'geo',
    `SELECT id FROM geo_object WHERE type = 'BUILDING' AND status = 'ACTIVE' AND district_id = $1
     ORDER BY id LIMIT 1`,
    [unit?.districtId],
  );
  if (!unit || !building) throw new Error('Kyiv has no unit with a route and a building');
  const visitor = people.visitor();
  const object = await visitor.do<Place>(200, 'GET', `/objects/${building.id}`);
  const categories = await people.all<{ id: string; name: { uk: string } }>(
    ...([visitor, `/cities/${cityId}/categories`] as const),
  );
  const category = categories.find(({ id }) => id === unit.categoryId)?.name.uk ?? '';
  return { unit, object, category };
}

async function hide(it: Scenario, admin: StaffPerson, id: string): Promise<void> {
  const [row] = await it.sql<{ version: number }>(
    'complaint',
    'SELECT moderation_version AS version FROM complaint WHERE id = $1',
    [id],
  );
  const files = await it.sql<{ id: string }>(
    'complaint',
    `SELECT media_id AS id FROM complaint_media WHERE complaint_id = $1 AND kind = 'REPORT'`,
    [id],
  );
  const body = {
    ...{ moderationVersion: row?.version, text: 'HIDE' },
    files: files.map((file) => ({ id: file.id, hidden: false })),
  };
  await admin.visitor.do(200, 'POST', `/staff/complaints/${id}/moderation`, body);
}

/** The route is away only while this one is submitted. */
async function withoutUnit(
  it: Scenario,
  { districtId, categoryId }: Unit,
  send: () => Promise<Sent>,
) {
  const rules = await it.sql(
    'catalog',
    'DELETE FROM routing_rule WHERE district_id = $1 AND category_id = $2 RETURNING *',
    [districtId, categoryId],
  );
  try {
    return await send();
  } finally {
    await it.sql(
      'catalog',
      `INSERT INTO routing_rule
       SELECT * FROM jsonb_populate_recordset(NULL::routing_rule, $1::jsonb)`,
      [JSON.stringify(rules)],
    );
  }
}

export async function fill(it: Scenario, cityId: string, password: string): Promise<Filled> {
  await cityIsKnown(it, cityId);
  const { people, root, sql } = it;
  const { unit, object, category } = await placeOf(it, cityId);
  const staff = { cityId, unitIds: [unit.id] };
  const resident = await people.resident('', mail('resident'));
  const second = await people.resident('', mail('second'));
  const spare = await people.resident('', mail('spare'));
  // Not in the private file: only so that one person does not reach the limit of a day.
  const neighbour = await people.resident('', mail('neighbour'));
  const executor = await people.staff(root, 'EXECUTOR', {
    ...{ ...staff, email: mail('executor'), name: 'Олена Виконавиця' },
  });
  const controller = await people.staff(root, 'CONTROLLER', {
    ...{ cityId, email: mail('controller'), name: 'Марко Контролер' },
  });
  const admin = await people.staff(root, 'PORTAL_ADMIN', {
    ...{ cityId, email: mail('portal-admin'), name: 'Ірина Адміністраторка' },
  });
  const fresh = await people.invite(root, 'EXECUTOR', {
    ...{ ...staff, email: mail('new-executor'), name: 'Новий Виконавець' },
  });
  const spareExecutor = await people.staff(root, 'EXECUTOR', {
    ...{ ...staff, email: mail('spare-executor'), name: 'Запасний Виконавець' },
  });

  const picture = await photo('png', 800, 600);
  const send = async (author: Person, description: string, files?: readonly string[]) =>
    people.submit(author, {
      ...{ objectId: object.id, categoryId: unit.categoryId, description },
      mediaIds: files ?? [await people.file(author, picture, { cityId })],
    });
  const close = async ({ id }: Sent) => {
    await people.act(executor, id, 'take');
    const evidenceMediaIds = [await people.file(executor, picture, {})];
    await people.act(executor, id, 'close', { evidenceMediaIds });
  };

  const film = await video({ name: 'try.mp4', seconds: 5 });
  const closed = await send(resident, 'Біля входу велика вибоїна, після дощу стоїть вода.', [
    await people.file(resident, picture, { cityId }),
    await people.file(resident, film, { kind: 'VIDEO', cityId }),
  ]);
  await it.approve(admin, closed.id);
  await second.visitor.do(204, 'PUT', `/complaints/${closed.id}/subscription`);
  await close(closed);
  const open: Sent[] = [];
  for (const text of [
    'Не горить ліхтар над входом до під’їзду.',
    'Зламана лавка біля будинку, стирчать цвяхи.',
    'Відкритий люк на тротуарі, небезпечно для дітей.',
    'Сміття не вивозили вже другий тиждень.',
    'Просів асфальт на виїзді з двору.',
  ]) {
    const sent = await send(open.length < 2 ? resident : neighbour, text);
    await it.approve(admin, sent.id);
    open.push(sent);
  }
  const taken = await send(neighbour, 'Пошкоджений дорожній знак на розі будинку.');
  await people.act(executor, taken.id, 'take');
  const rejected = await send(resident, 'Те саме звернення надіслано вдруге помилково.');
  const reason = { reason: 'DUPLICATE', comment: 'Таке звернення вже є.' };
  await people.act(executor, rejected.id, 'reject', reason);
  const reopened = await send(resident, 'Бордюр зруйновано, важко проїхати з візком.');
  await close(reopened);
  const { version } = await resident.visitor.do<{ version: number }>(
    ...([200, 'GET', `/me/complaints/${reopened.id}`] as const),
  );
  await resident.visitor.do(200, 'POST', `/complaints/${reopened.id}/reopen`, {
    ...{ version, reason: 'Роботу не завершено.' },
  });
  const waiting = await send(neighbour, 'Чекає на перевірку: розбите скло на дитячому майданчику.');
  const hidden = await send(neighbour, 'Цей текст приховано від усіх, окрім автора і працівників.');
  await hide(it, admin, hidden.id);
  const unrouted = await withoutUnit(it, unit, () =>
    send(neighbour, 'Звернення, для якого ще не визначено підрозділ.'),
  );
  const overdue = await send(neighbour, 'Прострочене звернення: зламані поручні на сходах.');
  // The clock of the services is real, so the deadline is moved. The rest does the usual job.
  await sql('complaint', `UPDATE complaint SET due_at = now() - interval '1 day' WHERE id = $1`, [
    overdue.id,
  ]);
  const query = 'SELECT 1 FROM complaint WHERE id = $1 AND is_priority';
  await until('the overdue complaint', async () => {
    return (await sql('complaint', query, [overdue.id])).length > 0;
  });
  for (const name of ['complaint', 'identity', 'media'] as const) await it.published(name);

  const member = (who: string, { email, secret }: StaffPerson) =>
    `| ${who} | ${email} | \`${secret}\` |`;
  const row = (what: string, { id, number }: Sent) => `| ${what} | ${number} | ${id} |`;
  const text = [
    '# People and complaints of this try system',
    '',
    'Everything here is invented and is removed with the system. Do not send this file to anybody.',
    '',
    `Password of everybody: \`${password}\``,
    '',
    '| Role | Email | Key for the authenticator app |',
    '|---|---|---|',
    `| Resident | ${resident.email} | |`,
    `| Second resident, follows one complaint and has none | ${second.email} | |`,
    `| Spare resident | ${spare.email} | |`,
    member('Executor', executor),
    `| New executor, first sign-in with a picture code | ${fresh} | none yet |`,
    member('Spare executor', spareExecutor),
    member('Controller', controller),
    member('Portal admin', admin),
    member('Platform admin', root),
    '',
    `Building: ${object.title.uk}. District: ${object.districtName.uk}. Category: ${category}.`,
    '',
    '| Complaint | Number | ID |',
    '|---|---|---|',
    row('CLOSED with evidence and a video, followed by the second resident', closed),
    ...open.map((sent) => row('OPEN', sent)),
    row('IN_PROGRESS', taken),
    row('REJECTED', rejected),
    row('Reopened', reopened),
    row('Overdue, a priority', overdue),
    row('Waiting for moderation', waiting),
    row('With a hidden text', hidden),
    row('Without a unit', unrouted),
    '',
  ].join('\n');
  return { people: text, complaintId: closed.id };
}
