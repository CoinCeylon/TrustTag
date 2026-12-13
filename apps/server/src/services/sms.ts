/**
 * Mock SMS inbox, in memory only (MOCK_SMS=true). It is the one place a review link (and so
 * the review pass secret) is kept after a delivery, for the demo phone at /dev/sms.
 */
import { randomUUID } from "node:crypto";
import type { MockSms } from "@trusttag/shared";

/** Masks a phone number for display: "0771234567" → "07X XXX 4567". */
export function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 6) return "XXX";
  return `${digits.slice(0, 2)}X XXX ${digits.slice(-4)}`;
}

/** The demo phone's inbox. Lost on restart, never written to disk or the log. */
export class SmsInbox {
  private readonly messages: MockSms[] = [];

  /** "Sends" the review SMS: keeps it in memory and returns it. */
  sendReviewLink(input: {
    toPhone: string;
    sellerName: string;
    link: string;
  }): MockSms {
    const sms: MockSms = {
      id: randomUUID(),
      toMasked: maskPhone(input.toPhone),
      body: `Your parcel from ${input.sellerName} was delivered. Tell other buyers how it went, anonymously. Your one-time review link:`,
      link: input.link,
      sentAt: new Date().toISOString(),
    };
    this.messages.unshift(sms);
    return sms;
  }

  /** All messages, newest first. */
  list(): MockSms[] {
    return this.messages.map((sms) => ({ ...sms }));
  }
}
