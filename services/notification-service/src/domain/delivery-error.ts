/** A failed attempt. The code goes to the database and log, so it never holds a value. */
export class DeliveryError extends Error {
  constructor(
    readonly code: string,
    options?: ErrorOptions,
  ) {
    super(code, options);
  }
}
