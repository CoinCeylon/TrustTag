/** Landing page for sellers: hero with a phone mockup, live example, why, how, and a final call. */
import Link from "next/link";
import {
  ArrowUpRight,
  BadgeCheck,
  Clock,
  Lock,
  MessageSquareText,
  PackageCheck,
  Share2,
  ShieldCheck,
  TrendingUp,
  TriangleAlert,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { DEMO_SELLER } from "@trusttag/shared";
import { Card } from "@/components/ui";
import { STRINGS } from "@/lib/strings";
import { ExampleCard } from "./example-card";
import { PhoneMockup } from "./phone-mockup";

const T = STRINGS.landing;
const STROKE = 1.75;
const STEP_ICONS = [PackageCheck, MessageSquareText, Share2];
const WHY_ICONS = [Wallet, TrendingUp, Clock];
const TRUST_ICONS = [BadgeCheck, ShieldCheck, Lock];
const CTA_CLASS =
  "inline-flex rounded-xl bg-accent px-5 py-3 font-bold text-ink shadow-md transition-colors hover:bg-accent-dark";

/** A 28px feature icon inside a 48px circle (teal on light teal unless told otherwise). */
function FeatureIcon({
  icon: Icon,
  className = "bg-primary-tint text-primary",
}: {
  icon: LucideIcon;
  className?: string;
}) {
  return (
    <span
      className={`grid h-12 w-12 shrink-0 place-items-center rounded-full ${className}`}
    >
      <Icon size={28} strokeWidth={STROKE} aria-hidden />
    </span>
  );
}

/** "/" */
export default function LandingPage() {
  const examplePath = `/s/${DEMO_SELLER.slug}`;
  return (
    <div className="space-y-6">
      <section className="grid items-center gap-8 rounded-2xl bg-primary px-6 py-8 shadow-sm sm:px-8 md:grid-cols-[1fr_auto]">
        <div>
          <h1 className="text-3xl font-extrabold leading-tight tracking-tight text-white sm:text-4xl">
            {T.titlePrefix}
            <span className="text-accent">{T.titleAccent}</span>
          </h1>
          <p className="mt-3 text-lg text-white/85">{T.lead}</p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link href="/signup" className={CTA_CLASS}>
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
          <p className="mt-3 text-sm text-white/70">{T.perks}</p>
        </div>
        <PhoneMockup />
      </section>

      <ExampleCard slug={DEMO_SELLER.slug} href={examplePath} />

      <div className="grid gap-4 sm:grid-cols-2">
        <Card>
          <FeatureIcon
            icon={TriangleAlert}
            className="bg-[#EEF1F0] text-ink/60"
          />
          <h2 className="mt-3 font-bold text-ink">{T.compare[0].title}</h2>
          <p className="mt-1 text-sm text-ink/70">{T.compare[0].body}</p>
        </Card>
        <Card>
          <FeatureIcon icon={ShieldCheck} />
          <h2 className="mt-3 font-bold text-ink">{T.compare[1].title}</h2>
          <p className="mt-1 text-sm text-ink/70">{T.compare[1].body}</p>
        </Card>
      </div>

      <section>
        <h2 className="mb-3 text-base font-bold text-ink">{T.whyTitle}</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          {T.why.map((item, i) => (
            <Card key={item.title}>
              <FeatureIcon icon={WHY_ICONS[i] ?? Wallet} />
              <h3 className="mt-3 font-bold text-ink">{item.title}</h3>
              <p className="mt-1 text-sm text-ink/70">{item.body}</p>
            </Card>
          ))}
        </div>
      </section>

      <Card>
        <h2 className="mb-4 text-base font-bold text-ink">{T.stepsTitle}</h2>
        <ol className="grid gap-5 sm:grid-cols-3">
          {T.steps.map((step, i) => (
            <li key={step.title} className="flex items-center gap-3">
              <FeatureIcon icon={STEP_ICONS[i] ?? PackageCheck} />
              <span>
                <span className="block font-bold text-ink">{step.title}</span>
                <span className="text-sm text-ink/70">{step.body}</span>
              </span>
            </li>
          ))}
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

      <section className="rounded-2xl bg-primary px-6 py-8 text-center shadow-sm">
        <h2 className="text-2xl font-extrabold text-white">{T.finalTitle}</h2>
        <Link href="/signup" className={`mt-4 ${CTA_CLASS}`}>
          {T.cta}
        </Link>
      </section>
    </div>
  );
}
