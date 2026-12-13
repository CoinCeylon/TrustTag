/** Landing page: the one-screen pitch, plus links into the demo. */
import Link from "next/link";
import { DEMO_SELLER } from "@trusttag/shared";
import { Card } from "@/components/ui";
import { STRINGS } from "@/lib/strings";

const T = STRINGS.landing;

/** "/" */
export default function LandingPage() {
  const demoLinks = [
    { href: "/demo", label: T.demoLinks.guide },
    { href: `/s/${DEMO_SELLER.slug}`, label: T.demoLinks.trustPage },
    { href: `/dashboard/${DEMO_SELLER.slug}`, label: T.demoLinks.dashboard },
    { href: "/rider", label: T.demoLinks.rider },
    { href: "/dev/sms", label: T.demoLinks.sms },
    // A plain HTML file, not a Next.js page, so it opens with a normal link.
    { href: "/demo-shop", label: T.demoLinks.shop, plain: true },
  ];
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
            href="/demo"
            className="inline-flex rounded-xl border border-white px-5 py-3 font-bold text-white transition-colors hover:bg-white/10"
          >
            {T.demoGuideCta}
          </Link>
        </div>
      </section>

      <Card>
        <h2 className="mb-3 text-base font-bold text-ink">
          {T.stepsTitle}
        </h2>
        <ol className="grid gap-4 sm:grid-cols-3">
          {T.steps.map((step, i) => (
            <li key={step.title}>
              <span className="grid h-8 w-8 place-items-center rounded-full bg-primary-tint font-bold text-primary">
                {i + 1}
              </span>
              <h3 className="mt-2 font-bold text-ink">{step.title}</h3>
              <p className="text-sm text-ink/70">{step.body}</p>
            </li>
          ))}
        </ol>
      </Card>

      <Card>
        <h2 className="mb-2 text-base font-bold text-ink">
          {T.demoTitle}
        </h2>
        <ul className="grid gap-2 sm:grid-cols-2">
          {demoLinks.map((link) => (
            <li key={link.href}>
              {"plain" in link ? (
                <a
                  href={link.href}
                  className="font-semibold text-primary underline-offset-2 hover:underline"
                >
                  {link.label} →
                </a>
              ) : (
                <Link
                  href={link.href}
                  className="font-semibold text-primary underline-offset-2 hover:underline"
                >
                  {link.label} →
                </Link>
              )}
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
