import { Ajv2020, type ValidateFunction } from 'ajv/dist/2020.js';
import type { MediaFailure } from './index.ts';

export type EmailRequestKind =
  | 'email-confirmation'
  | 'account-exists'
  | 'password-reset'
  | 'staff-account-exists'
  | 'staff-request-pending'
  | 'staff-password-reset';

export interface EventData {
  'identity.email-requested.v1': { emailRequestId: string; kind: EmailRequestKind };
  'staff.access-decided.v1': { accessRequestId: string; decision: 'APPROVED' | 'REJECTED' };
  'staff.blocked.v1': { staffId: string };
  'citizen.deleted.v1': { citizenId: string };
  'media.ready.v1': { mediaId: string };
  'media.failed.v1': { mediaId: string; reason: MediaFailure };
  'complaint.created.v1': {
    complaintId: string;
    cityId: string;
    districtId: string;
    categoryId: string;
    /** Null when no department is configured for the category and district. */
    unitId: string | null;
  };
}
export type EventType = keyof EventData;

export type DomainEvent = {
  [Type in EventType]: {
    readonly eventId: string;
    readonly type: Type;
    readonly occurredAt: string;
    readonly correlationId: string;
    readonly data: EventData[Type];
  };
}[EventType];

const id = {
  type: 'string',
  pattern: '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$',
} as const;
const idOrNull = { ...id, type: ['string', 'null'] } as const;
const object = (properties: Record<string, object>) => ({
  type: 'object',
  additionalProperties: false,
  required: Object.keys(properties),
  properties,
});

/** JSON Schemas of event data. An incompatible change needs a new version (ARCHITECTURE 9). */
export const eventDataSchemas: Record<EventType, object> = {
  'identity.email-requested.v1': object({
    emailRequestId: id,
    kind: {
      enum: [
        'email-confirmation',
        'account-exists',
        'password-reset',
        'staff-account-exists',
        'staff-request-pending',
        'staff-password-reset',
      ] satisfies EmailRequestKind[],
    },
  }),
  'staff.access-decided.v1': object({
    accessRequestId: id,
    decision: { enum: ['APPROVED', 'REJECTED'] },
  }),
  'staff.blocked.v1': object({ staffId: id }),
  'citizen.deleted.v1': object({ citizenId: id }),
  'media.ready.v1': object({ mediaId: id }),
  'media.failed.v1': object({
    mediaId: id,
    reason: {
      enum: [
        'TOO_LARGE',
        'UNSUPPORTED_FORMAT',
        'TOO_LONG',
        'DAMAGED',
        'UNSAFE',
        'PROCESSING_FAILED',
      ] satisfies MediaFailure[],
    },
  }),
  'complaint.created.v1': object({
    complaintId: id,
    cityId: id,
    districtId: id,
    categoryId: id,
    unitId: idOrNull,
  }),
};
export const EVENT_TYPES = Object.keys(eventDataSchemas) as EventType[];

const ajv = new Ajv2020();
const validators = new Map<string, ValidateFunction>(
  EVENT_TYPES.map((type) => [
    type,
    ajv.compile(
      object({
        eventId: id,
        type: { const: type },
        occurredAt: { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}T[\\d:.]+Z$' },
        correlationId: id,
        data: eventDataSchemas[type],
      }),
    ),
  ]),
);

/** The message can never be processed. `reason` names the failed rule and never holds a value. */
export class InvalidEventError extends Error {
  constructor(readonly reason: string) {
    super(`Invalid event: ${reason}`);
  }
}

export function parseEvent(value: unknown): DomainEvent {
  const type =
    typeof value === 'object' && value !== null ? (value as { type?: unknown }).type : undefined;
  const validate = typeof type === 'string' ? validators.get(type) : undefined;
  if (!validate) throw new InvalidEventError('unknown type or version');
  if (!validate(value)) {
    const failed = validate.errors?.[0];
    throw new InvalidEventError(`${failed?.instancePath || '/'} ${failed?.keyword ?? ''}`.trim());
  }
  return value as DomainEvent;
}

export const EVENT_EXCHANGE = 'msrp.events';

/** A queue with its dead-letter queue. The relay and the consumer assert the same objects. */
export interface EventQueue {
  readonly name: string;
  readonly deadLetterName: string;
  readonly bindings: readonly EventType[];
  readonly arguments: Readonly<Record<string, string | number>>;
  readonly deadLetterArguments: Readonly<Record<string, string | number>>;
}

/** Shared by the outbox relay and the consumer: both assert the same queue. */
export const NOTIFICATION_QUEUE = {
  name: 'notification.events',
  deadLetterName: 'notification.events.dlq',
  bindings: ['identity.email-requested.v1', 'staff.access-decided.v1'] satisfies EventType[],
  arguments: {
    'x-queue-type': 'quorum',
    // RabbitMQ 4 drops or dead-letters after 20 deliveries by default. Outages must not do that.
    'x-delivery-limit': -1,
    'x-dead-letter-exchange': '',
    'x-dead-letter-routing-key': 'notification.events.dlq',
  },
  deadLetterArguments: { 'x-queue-type': 'quorum', 'x-delivery-limit': -1 },
} as const;

/** What media-service listens to. The relay of identity-service declares it as well. */
export const MEDIA_QUEUE = {
  name: 'media.events',
  deadLetterName: 'media.events.dlq',
  bindings: ['citizen.deleted.v1'] satisfies EventType[],
  arguments: {
    'x-queue-type': 'quorum',
    'x-delivery-limit': -1,
    'x-dead-letter-exchange': '',
    'x-dead-letter-routing-key': 'media.events.dlq',
  },
  deadLetterArguments: { 'x-queue-type': 'quorum', 'x-delivery-limit': -1 },
} as const;

const complaintQueue = (name: string, bindings: readonly EventType[]): EventQueue => ({
  name,
  deadLetterName: `${name}.dlq`,
  bindings,
  arguments: {
    'x-queue-type': 'quorum',
    'x-delivery-limit': -1,
    'x-dead-letter-exchange': '',
    'x-dead-letter-routing-key': `${name}.dlq`,
  },
  deadLetterArguments: { 'x-queue-type': 'quorum', 'x-delivery-limit': -1 },
});

/**
 * What complaint-service listens to. Two queues, so that a file event that keeps failing never
 * holds up the deletion of an account. The relays of the senders declare them as well.
 */
export const COMPLAINT_ACCOUNTS_QUEUE = complaintQueue('complaint.accounts', [
  'citizen.deleted.v1',
]);
export const COMPLAINT_MEDIA_QUEUE = complaintQueue('complaint.media', [
  'media.ready.v1',
  'media.failed.v1',
]);
