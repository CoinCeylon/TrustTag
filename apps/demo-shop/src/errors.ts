/** Express error helpers: every failure becomes the error body of INTERFACES §6. */
import { TrustTagError } from "@trusttag/shared";
import type {
  ErrorRequestHandler,
  NextFunction,
  Request,
  RequestHandler,
  Response,
} from "express";
import type { Logger } from "pino";

/** Wraps an async route handler so its errors reach the error handler. */
export function asyncHandler(
  handler: (req: Request, res: Response) => Promise<void>,
): RequestHandler {
  return (req: Request, res: Response, next: NextFunction) => {
    handler(req, res).catch(next);
  };
}

/** True for body-parser errors (malformed JSON, body too large). */
function isBodyParserError(err: unknown): boolean {
  return err instanceof Error && "type" in err && "status" in err;
}

/** Turns any error into an HTTP error body; logs only the code, never the request. */
export function errorHandler(logger: Logger): ErrorRequestHandler {
  return (err: unknown, req, res, _next) => {
    let error = new TrustTagError("INTERNAL", "Something went wrong.");
    if (err instanceof TrustTagError) error = err;
    else if (isBodyParserError(err)) {
      error = new TrustTagError("VALIDATION_FAILED", "Invalid JSON body.");
    }
    logger.warn({ code: error.code, path: req.path }, "request failed");
    res.status(error.httpStatus).json(error.toBody());
  };
}
