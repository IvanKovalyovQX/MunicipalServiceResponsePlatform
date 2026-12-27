/** 1: the work failed or a proof failed. 2: nothing was started. */
export type ExitCode = 0 | 1 | 2;

/** An expected end of a command. Its message is written by us and safe to print. */
export class Failure extends Error {
  constructor(
    message: string,
    readonly exitCode: 1 | 2 = 1,
  ) {
    super(message);
  }
}

export const refuse = (message: string) => new Failure(message, 2);

/** A restore has begun to write and did not end. The system stays closed until it is repeated. */
export class Unfinished extends Error {
  constructor(readonly reason: unknown) {
    super('The restore is not finished');
  }
}

/** The backup was looked at and cannot be trusted. Its message names the set. */
export class RefusedSet extends Failure {
  constructor(
    set: string,
    reason: string,
    /** False when only the given key is wrong: the set itself may be good. */
    readonly isDamaged = true,
  ) {
    super(`Refused: ${reason}. Set ${set}`);
  }
}
