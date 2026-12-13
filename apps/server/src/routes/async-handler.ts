/** Express 4 does not catch rejected promises; this passes them to the error handler. */
import type { NextFunction, Request, RequestHandler, Response } from "express";

/** Wraps an async route handler so its errors reach the error handler. */
export function asyncHandler(
  handler: (req: Request, res: Response) => Promise<void>,
): RequestHandler {
  return (req: Request, res: Response, next: NextFunction) => {
    handler(req, res).catch(next);
  };
}
