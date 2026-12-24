import { Ajv2020, type ValidateFunction } from 'ajv/dist/2020.js';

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
