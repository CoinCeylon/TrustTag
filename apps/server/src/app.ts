/** Express app: JSON body, CORS, request log, routes under /api, error handler. */
import cors from "cors";
import express, {
  type ErrorRequestHandler,
  type Express,
  type RequestHandler,
} from "express";
import { TrustTagError, type ErrorBody } from "@trusttag/shared";
import { ZodError } from "zod";
import type { MidnightClient } from "./chains.js";
import type { PrismaClient } from "./db.js";
import type { ServerEnv } from "./env.js";
import type { Logger } from "./logger.js";
import { courierRouter } from "./routes/courier.js";
import { devSmsRouter } from "./routes/dev-sms.js";
import { healthRouter } from "./routes/health.js";
import { integrationsRouter } from "./routes/integrations.js";
import { midnightRouter } from "./routes/midnight.js";
import { ordersRouter } from "./routes/orders.js";
import { reviewsRouter } from "./routes/reviews.js";
import { sellersRouter } from "./routes/sellers.js";
import { SmsInbox } from "./services/sms.js";

/** Largest JSON body accepted (review text is at most 1000 characters). */
export const JSON_BODY_LIMIT = "100kb";

/** Everything the app needs; tests pass their own. */
export interface AppDeps {
  env: ServerEnv;
  logger: Logger;
  prisma: PrismaClient;
  /** Created once in chains.ts. */
  midnight: MidnightClient;
  /** Override the 120 s chain timeout (tests only). */
  chainTimeoutMs?: number;
  /** Demo SMS inbox; created here when MOCK_SMS=true and none is passed. */
  sms?: SmsInbox | null;
  /** Override how long POST /reviews waits for the indexer (tests only). */
  ledgerWaitMs?: number;
}

/** Builds the Express app without listening, so tests can use Supertest. */
export function createApp(deps: AppDeps): Express {
  const app = express();
  app.disable("x-powered-by");
  app.use(corsPolicy(deps.env.WEB_BASE_URL));
  app.use(express.json({ limit: JSON_BODY_LIMIT }));
  app.use(requestLog(deps.logger));

  const sms =
    deps.sms !== undefined
      ? deps.sms
      : deps.env.MOCK_SMS
        ? new SmsInbox()
        : null;

  const api = express.Router();
  api.use(healthRouter(deps.midnight.mode));
  api.use(sellersRouter(deps));
  api.use(ordersRouter(deps));
  const relayDeps = { ...deps, sms, webBaseUrl: deps.env.WEB_BASE_URL };
  api.use(courierRouter(relayDeps));
  api.use(integrationsRouter(relayDeps));
  api.use(devSmsRouter(sms));
  api.use(midnightRouter(deps));
  api.use(reviewsRouter(deps));
  app.use("/api", api);

  // No NOT_FOUND code exists in ERROR_CODES, so unknown routes get a bare 404.
  app.use((_req, res) => {
    res.sendStatus(404);
  });
  app.use(errorHandler(deps.logger));
  return app;
}

/**
 * Public read routes any website or app may call from the browser, so sellers can show their
 * own reviews: seller profile, trust summary, reviews and badge. They hold only public data.
 */
const PUBLIC_READ_PATH = /^\/api\/sellers\/[^/]+(?:\/(?:trust|reviews|badge\.svg))?\/?$/;

/** True if this request is a GET (or its preflight) to a public read route. */
export function isPublicRead(method: string, path: string): boolean {
  return (
    (method === "GET" || method === "HEAD" || method === "OPTIONS") &&
    PUBLIC_READ_PATH.test(path)
  );
}

/** CORS: public read routes are open to every origin; everything else only to our web app. */
function corsPolicy(webBaseUrl: string): RequestHandler {
  const open = cors({ origin: "*", methods: ["GET", "HEAD"] });
  const strict = cors({ origin: webBaseUrl });
  return (req, res, next) => {
    const path = req.originalUrl.split("?")[0] ?? "";
    if (isPublicRead(req.method, path)) {
      open(req, res, next);
    } else {
      strict(req, res, next);
    }
  };
}

/** Logs method, path (no query string, no body) and status of each request. */
function requestLog(logger: Logger): RequestHandler {
  return (req, res, next) => {
    const start = Date.now();
    res.on("finish", () => {
      logger.info(
        {
          method: req.method,
          path: req.originalUrl.split("?")[0],
          status: res.statusCode,
          ms: Date.now() - start,
        },
        "request",
      );
    });
    next();
  };
}

/** True for body-parser errors (malformed JSON, body too large). */
function isBodyParserError(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "type" in err &&
    typeof (err as { type: unknown }).type === "string" &&
    (err as { type: string }).type.startsWith("entity.")
  );
}

/** Formats zod issues as "field: message; field: message" (never echoes values). */
function describeZodError(err: ZodError): string {
  return err.issues
    .map((issue) =>
      issue.path.length > 0
        ? `${issue.path.join(".")}: ${issue.message}`
        : issue.message,
    )
    .join("; ");
}

/** Maps errors to the INTERFACES §6 error shape. Only 500s are logged, without the request body. */
export function errorHandler(logger: Logger): ErrorRequestHandler {
  return (err: unknown, _req, res, _next) => {
    let error: TrustTagError;
    if (err instanceof TrustTagError) {
      error = err;
    } else if (err instanceof ZodError) {
      error = new TrustTagError("VALIDATION_FAILED", describeZodError(err));
    } else if (isBodyParserError(err)) {
      error = new TrustTagError(
        "VALIDATION_FAILED",
        "The request body is not valid JSON or is too large.",
      );
    } else {
      logger.error(
        {
          err:
            err instanceof Error
              ? { name: err.name, message: err.message, stack: err.stack }
              : String(err),
        },
        "unhandled error",
      );
      error = new TrustTagError("INTERNAL", "Something went wrong.");
    }
    const body: ErrorBody = error.toBody();
    res.status(error.httpStatus).json(body);
  };
}
