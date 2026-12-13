/** Landing page: one line, two buttons, a live example, three steps. Shows the idea in 5 seconds. */
import Link from "next/link";
import {
  ArrowUpRight,
  BadgeCheck,
  Lock,
  MessageSquareText,
  PackageCheck,
  Share2,
  ShieldCheck,
} from "lucide-react";
import { DEMO_SELLER } from "@trusttag/shared";
import { Card } from "@/components/ui";
import { STRINGS } from "@/lib/strings";
import { ExampleCard } from "./example-card";

const T = STRINGS.landing;
const STROKE = 1.75;
const STEP_ICONS = [PackageCheck, MessageSquareText, Share2];
const TRUST_ICONS = [BadgeCheck, ShieldCheck, Lock];

/** "/" */
export default function LandingPage() {
  const examplePath = `/s/${DEMO_SELLER.slug}`;
  return (
    <div className="space-y-6">
      <section className="rounded-2xl bg-primary px-6 py-8 shadow-sm sm:px-8">
        <h1 className="text-3xl font-extrabold leading-tight tracking-tight text-white sm:text-4xl">
          {T.titlePrefix}
          <span className="text-accent">{T.titleAccent}</span>
        </h1>
        <p className="mt-3 text-lg text-white/85">{T.lead}</p>
        <div className="mt-5 flex flex-wrap gap-3">
          <Link
            href="/signup"
            className="inline-flex rounded-xl bg-accent px-5 py-3 font-bold text-ink shadow-md transition-colors hover:bg-accent-dark"
          >
            {T.cta}
          </Link>
          <Link
            href={examplePath}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white px-5 py-3 font-bold text-white transition-colors hover:bg-white/10"
          >
            {T.exampleCta}
            <ArrowUpRight size={20} strokeWidth={STROKE} aria-hidden />
          </Link>
        </div>
      </section>

      <ExampleCard slug={DEMO_SELLER.slug} href={examplePath} />

      <Card>
        <h2 className="mb-4 text-base font-bold text-ink">{T.stepsTitle}</h2>
        <ol className="grid gap-5 sm:grid-cols-3">
          {T.steps.map((step, i) => {
            const Icon = STEP_ICONS[i] ?? PackageCheck;
            return (
              <li key={step.title} className="flex items-center gap-3">
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-primary-tint text-primary">
                  <Icon size={28} strokeWidth={STROKE} aria-hidden />
                </span>
                <span>
                  <span className="block font-bold text-ink">{step.title}</span>
                  <span className="text-sm text-ink/70">{step.body}</span>
                </span>
              </li>
            );
          })}
        </ol>
      </Card>

      <ul className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-sm font-semibold text-primary">
        {T.trust.map((label, i) => {
          const Icon = TRUST_ICONS[i] ?? BadgeCheck;
          return (
            <li key={label} className="inline-flex items-center gap-1.5">
              <Icon size={20} strokeWidth={STROKE} aria-hidden />
              {label}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
