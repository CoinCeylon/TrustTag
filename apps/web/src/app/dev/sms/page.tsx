import type { Metadata } from "next";
import { STRINGS } from "@/lib/strings";
import { SmsInbox } from "./sms-inbox";

export const metadata: Metadata = {
  title: STRINGS.sms.title,
  robots: { index: false },
};

/** "/dev/sms": the demo phone that shows the mock SMS messages. */
export default function SmsPage() {
  return <SmsInbox />;
}
