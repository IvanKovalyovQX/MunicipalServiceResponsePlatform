import { DATABASES, type Database } from './databases.ts';
import { objectName, type ObjectId } from './manifest.ts';

/** The marker of a restore that has not ended. It is a database, so it is where the data is. */
export const MARKER_DATABASE = 'msrp_restore';
export const temporaryName = (database: Database) => `${MARKER_DATABASE}_${database}`;

/** What the marker says. Nothing yet when the restore ended between making and filling it. */
export interface Marker {
  readonly set: string;
  /** `IN_PLACE`: all seven databases are restored and have their real names. */
  readonly phase: 'RESTORING' | 'IN_PLACE';
}

export const markerText = (marker: Marker) => `msrp-restore ${JSON.stringify(marker)}`;
/** Null when somebody else has made this database. */
export function parseMarker(text: string | null): Marker | 'EMPTY' | null {
  if (text === null) return 'EMPTY';
  try {
    const { set, phase } = JSON.parse(/^msrp-restore (.*)$/.exec(text)?.[1] ?? '') as Marker;
    const isKnown = typeof set === 'string' && ['RESTORING', 'IN_PLACE'].includes(phase);
    return isKnown ? { set, phase } : null;
  } catch {
    return null;
  }
}

/** What keeps a restore away: the platform is running, or a message waits. */
export interface Activity {
  /** Connections of others, by database name. */
  readonly connections: readonly { readonly database: string; readonly count: number }[];
  /** Every queue that exists, dead-letter queues included. */
  readonly queues: readonly {
    readonly name: string;
    readonly messages: number;
    readonly consumers: number;
  }[];
  readonly openPorts: readonly number[];
}

/** Null when nothing runs. */
export function describeRunning({ connections, queues, openPorts }: Activity): string | null {
  const signs = [
    ...connections
      .filter(({ count }) => count > 0)
      .map(({ database, count }) => `${count} connections to ${database}`),
    ...queues
      .filter(({ consumers }) => consumers > 0)
      .map(({ name, consumers }) => `${consumers} consumers on ${name}`),
    ...openPorts.map((port) => `port ${port}`),
  ];
  return signs.length > 0 ? `the platform is running (${signs.join(', ')})` : null;
}

export const waitingQueue = ({ queues }: Pick<Activity, 'queues'>) =>
  queues.find(({ messages }) => messages > 0);

export interface TargetFacts {
  /** Null when connections are refused, or when there is no such database. */
  readonly databases: Readonly<
    Record<Database, { readonly isClosed: boolean; readonly relations: number } | null>
  >;
  readonly names: Readonly<Record<Database, string>>;
  /** Every object of the three buckets. */
  readonly objects: readonly ObjectId[];
}

/**
 * The first thing that is not ours, or null. After an unfinished restore, closed databases and the
 * objects of its set are ours. Everything else makes the target "not empty" (D-02).
 */
export function findForeign(
  { databases, names, objects }: TargetFacts,
  marker: Marker | null,
  ownObjects: ReadonlySet<string>,
): string | null {
  for (const name of DATABASES) {
    const found = databases[name];
    if (marker && (!found || found.isClosed)) continue;
    if (!found || found.isClosed || found.relations > 0) return names[name];
  }
  const foreign = objects.find((it) => !marker || !ownObjects.has(objectName(it)));
  return foreign ? foreign.bucket : null;
}
