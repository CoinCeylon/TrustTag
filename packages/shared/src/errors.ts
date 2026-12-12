/** Error codes and the error class used everywhere. See docs/INTERFACES.md §7. */

export const ERROR_CODES = {
  VALIDATION_FAILED: 400,
  SELLER_NOT_FOUND: 404,
  SLUG_TAKEN: 409,
  ORDER_NOT_FOUND: 404,
  ORDER_NOT_DELIVERABLE: 409,
  UNKNOWN_COURIER: 403,
  INVALID_PASS: 400,
  PASS_ALREADY_USED: 409,
  REVIEW_NOT_ON_LEDGER: 400,
  REVIEW_ALREADY_EXISTS: 409,
  CHAIN_UNAVAILABLE: 503,
  INTERNAL: 500,
} as const;

export type ErrorCode = keyof typeof ERROR_CODES;

/** Shape of every non-2xx HTTP response body. */
export interface ErrorBody {
  error: { code: ErrorCode; message: string };
}

/** The one error class for TrustTag. The server turns it into an ErrorBody. */
export class TrustTagError extends Error {
  readonly code: ErrorCode;
  readonly httpStatus: number;

  constructor(code: ErrorCode, message: string) {
    super(message);
    this.name = 'TrustTagError';
    this.code = code;
    this.httpStatus = ERROR_CODES[code];
  }

  /** Converts the error into the HTTP response body shape. */
  toBody(): ErrorBody {
    return { error: { code: this.code, message: this.message } };
  }
}
