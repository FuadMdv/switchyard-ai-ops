/** Something that may work on the next try: a timeout, a rate limit, an answer in the wrong shape. */
export class RetryableError extends Error {
  constructor(message: string, readonly retryAfterMs = 0) {
    super(message);
  }
}

/** Trying again cannot help: a missing policy, a tool the workflow may not use, a refused payment. */
export class PermanentError extends Error {}

/** Another writer saved the run first, or this worker's lease was taken over. Nothing was saved. */
export class StaleWriteError extends Error {}
