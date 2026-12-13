/** GET /dev/sms: the demo phone inbox. Only when MOCK_SMS=true, otherwise a bare 404. */
import { Router } from "express";
import type { SmsInbox } from "../services/sms.js";

/** Creates the demo SMS route. */
export function devSmsRouter(sms: SmsInbox | null): Router {
  const router = Router();
  router.get("/dev/sms", (_req, res) => {
    if (!sms) {
      res.sendStatus(404);
      return;
    }
    res.json(sms.list());
  });
  return router;
}
