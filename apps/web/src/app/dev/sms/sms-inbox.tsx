"use client";

/** Demo phone inbox: the review SMS messages the mock courier "sent", with tappable links. */
import { Notice } from "@/components/ui";
import { NotAvailableError, errorMessage, listSms } from "@/lib/api";
import { formatDateTime } from "@/lib/format";
import { STRINGS } from "@/lib/strings";
import { useApi } from "@/lib/use-api";

const T = STRINGS.sms;
const POLL_MS = 3000;

/** A phone-shaped list of messages. */
export function SmsInbox() {
  const inbox = useApi(listSms, "sms", POLL_MS);
  return (
    <div className="mx-auto max-w-sm">
      <h1 className="text-2xl font-extrabold tracking-tight text-ink">
        {T.title}
      </h1>
      <p className="mb-4 mt-1 text-sm text-ink/70">{T.lead}</p>
      <div className="min-h-[480px] rounded-[2rem] border-8 border-slate-800 bg-slate-100 p-3 shadow-lg">
        <div className="mx-auto mb-3 h-1.5 w-16 rounded-full bg-slate-300" />
        {inbox.error && !inbox.data ? (
          <Notice tone="error">
            {inbox.error instanceof NotAvailableError
              ? T.off
              : errorMessage(inbox.error)}
          </Notice>
        ) : null}
        {inbox.data && inbox.data.length === 0 ? (
          <p className="p-4 text-center text-sm text-slate-500">{T.empty}</p>
        ) : null}
        <ul className="space-y-3">
          {inbox.data?.map((sms) => (
            <li
              key={sms.id}
              className="rounded-2xl rounded-tl-sm bg-white p-3 text-sm shadow-sm"
            >
              <div className="mb-1 flex justify-between text-xs text-slate-500">
                <span className="font-semibold text-ink">{T.from}</span>
                <span>{formatDateTime(sms.sentAt)}</span>
              </div>
              <p>{sms.body}</p>
              <a
                href={sms.link}
                className="mt-2 block rounded-xl bg-primary px-3 py-2 text-center font-semibold text-white transition-colors hover:bg-primary-dark"
              >
                {T.open}
              </a>
              <p className="mt-1 text-xs text-slate-500">
                {T.to} {sms.toMasked}
              </p>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
