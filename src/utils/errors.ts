export class AppError extends Error {
  code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'AppError';
    this.code = code;
  }
}

const FRIENDLY_MESSAGES: Record<string, string> = {
  QuotaExceededError:
    'Device storage is full. Export a backup and free up browser storage before continuing.',
  InvalidStateError: 'The local database is not available in this browser context.',
  DatabaseClosedError: 'The local database connection was closed. Reload the application.',
  VersionError:
    'The local database was created by a newer version of the application. Update the application before opening this data.',
};

/** Converts unknown failures into a safe, user-facing message without stack traces. */
export function getErrorMessage(error: unknown): string {
  if (error instanceof AppError) return error.message;
  if (error instanceof Error) {
    const name = error.name;
    if (FRIENDLY_MESSAGES[name]) return FRIENDLY_MESSAGES[name];
    if (/quota/i.test(error.message)) return FRIENDLY_MESSAGES.QuotaExceededError;
    if (/indexeddb|database/i.test(error.message)) {
      return 'The local database could not complete the operation. Reload and try again.';
    }
    return error.message || 'Something went wrong. Please try again.';
  }
  return 'Something went wrong. Please try again.';
}
