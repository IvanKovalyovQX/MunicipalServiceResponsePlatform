import { randomUUID } from 'node:crypto';
import type { DomainEvent } from '@msrp/contracts/events';
import type { ComplaintEmail, ComplaintResult, ResidentContact } from '@msrp/contracts/internal';
import { uniqueAddress } from './environment.ts';
import { InternalStub, type IdentityStub } from './identity-stub.ts';

export const COMPLAINT_TOKEN = 'integration-example-complaint-credential';

/** A resident known to identity-service, with an address of their own. */
export interface Person {
  readonly residentId: string;
  readonly role: ComplaintEmail['role'];
  readonly contact: ResidentContact;
}

/** What complaint-service answers for this role, as its own tests assert (spec 5.3). */
function contentFor(kind: ComplaintResult, role: Person['role']): ComplaintEmail {
  const isAuthor = role === 'AUTHOR';
  return {
    role,
    category: { uk: 'Дорожнє покриття', en: 'Road surfacing' },
    // Already 25 December in Kyiv.
    submittedAt: '2026-12-24T22:30:00.000Z',
    timeZone: 'Europe/Kyiv',
    ...(isAuthor && { number: 1207 }),
    ...((isAuthor || kind !== 'rejected') && {
      object: {
        title: { uk: 'Тестова вулиця, 1', en: '1 Test Street' },
        detail: { uk: 'під’їзд 2', en: 'entrance 2' },
      },
    }),
    ...(kind === 'closed' && { closedAt: '2026-12-25T10:00:00.000Z' }),
    ...(kind === 'rejected' && {
      rejectedAt: '2026-12-25T10:00:00.000Z',
      reason: { uk: 'Спам', en: 'Spam' },
    }),
  };
}

const eventOf = (kind: ComplaintResult, complaintId: string, resolutionNo: number): DomainEvent => {
  const occurredAt = '2026-12-25T10:00:00.000Z';
  const envelope = { eventId: randomUUID(), correlationId: randomUUID(), occurredAt };
  const place = { complaintId, cityId: randomUUID(), districtId: randomUUID() };
  const where = { ...place, categoryId: randomUUID(), unitId: randomUUID() };
  switch (kind) {
    case 'received':
      return { ...envelope, type: 'complaint.created.v1', data: where };
    case 'closed': {
      const times = { slaStartedAt: occurredAt, dueAt: occurredAt, closedAt: occurredAt };
      const data = { ...where, version: 3, resolutionNo, ...times };
      return { ...envelope, type: 'complaint.closed.v1', data };
    }
    case 'rejected': {
      const data = { ...where, version: 2, reasonCode: 'SPAM' };
      return { ...envelope, type: 'complaint.rejected.v1', data };
    }
  }
};

export const deletionOf = ({ residentId }: Person): DomainEvent => ({
  ...{ eventId: randomUUID(), correlationId: randomUUID() },
  ...{ occurredAt: '2026-12-25T10:00:00.000Z', type: 'citizen.deleted.v1' },
  data: { citizenId: residentId },
});

/** The internal API of complaint-service. */
export class ComplaintStub extends InternalStub {
  constructor(private readonly identity: IdentityStub) {
    super(COMPLAINT_TOKEN);
  }

  person(name: string, role: Person['role'], locale: ResidentContact['locale'] = 'uk'): Person {
    const contact = { email: uniqueAddress(name), locale };
    const person = { residentId: randomUUID(), role, contact };
    this.identity.contact(person.residentId, { status: 200, body: contact });
    return person;
  }

  /** A result of a complaint about which these people are to be told. */
  result(
    kind: ComplaintResult,
    people: readonly Person[],
    { complaintId = String(randomUUID()), resolutionNo = 1 } = {},
  ) {
    const query = `?event=${kind}${kind === 'closed' ? `&resolutionNo=${resolutionNo}` : ''}`;
    const listPath = `/internal/complaints/${complaintId}/recipients${query}`;
    const emailPath = ({ residentId }: Person) =>
      `/internal/complaints/${complaintId}/recipients/${residentId}${query}`;
    const recipients = people.map(({ residentId, role }) => ({ residentId, role }));
    this.respond(listPath, { status: 200, body: { recipients } });
    for (const person of people) {
      this.respond(emailPath(person), { status: 200, body: contentFor(kind, person.role) });
    }
    const event = eventOf(kind, complaintId, resolutionNo);
    return { complaintId, event, eventId: event.eventId, listPath, emailPath };
  }
}
