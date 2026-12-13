/** Landing page: the one-screen pitch, plus links into the demo. */
import Link from "next/link";
import { DEMO_SELLER } from "@trusttag/shared";
import { Card } from "@/components/ui";
import { STRINGS } from "@/lib/strings";

const T = STRINGS.landing;

/** "/" */
export default function LandingPage() {
  const demoLinks = [
    { href: `/s/${DEMO_SELLER.slug}`, label: T.demoLinks.trustPage },
    { href: `/dashboard/${DEMO_SELLER.slug}`, label: T.demoLinks.dashboard },
    { href: "/rider", label: T.demoLinks.rider },
    { href: "/dev/sms", label: T.demoLinks.sms },
    // A plain HTML file, not a Next.js page, so it opens with a normal link.
    { href: "/demo-shop", label: T.demoLinks.shop, plain: true },
  ];
  return (
    <div className="space-y-6">
      <section className="pt-4">
        <h1 className="text-3xl font-bold leading-tight text-brand sm:text-4xl">
          {T.title}
        </h1>
        <p className="mt-3 text-lg text-slate-700">{T.lead}</p>
        <Link
          href="/signup"
          className="mt-5 inline-flex rounded-xl bg-brand px-5 py-3 font-semibold text-white hover:bg-brand/90"
        >
          {T.cta}
        </Link>
      </section>

      <Card>
        <h2 className="mb-3 text-base font-semibold text-brand">
          {T.stepsTitle}
        </h2>
        <ol className="grid gap-4 sm:grid-cols-3">
          {T.steps.map((step, i) => (
            <li key={step.title}>
              <span className="grid h-8 w-8 place-items-center rounded-full bg-brand-soft font-semibold text-brand">
                {i + 1}
              </span>
              <h3 className="mt-2 font-semibold">{step.title}</h3>
              <p className="text-sm text-slate-600">{step.body}</p>
            </li>
          ))}
        </ol>
      </Card>

      <Card>
        <h2 className="mb-2 text-base font-semibold text-brand">
          {T.demoTitle}
        </h2>
        <ul className="grid gap-2 sm:grid-cols-2">
          {demoLinks.map((link) => (
            <li key={link.href}>
              {"plain" in link ? (
                <a
                  href={link.href}
                  className="text-brand underline underline-offset-2"
                >
                  {link.label} →
                </a>
              ) : (
                <Link
                  href={link.href}
                  className="text-brand underline underline-offset-2"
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
