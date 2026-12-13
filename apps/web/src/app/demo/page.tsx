import type { Metadata } from "next";
import { Card, CardTitle } from "@/components/ui";
import { STRINGS } from "@/lib/strings";

const T = STRINGS.demo;

export const metadata: Metadata = {
  title: T.title,
  robots: { index: false },
};

/** "/demo": the presenter's guide to the two demo sellers (manual and connected). */
export default function DemoPage() {
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-ink">{T.title}</h1>
        <p className="mt-1 text-sm text-ink/70">{T.lead}</p>
        <p className="mt-1 text-xs text-ink/60">{T.note}</p>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {T.personas.map((persona) => (
          <Card key={persona.title}>
            <span className="inline-block rounded-full bg-primary-tint px-2.5 py-0.5 text-xs font-semibold text-primary">
              {persona.tag}
            </span>
            <div className="mt-2">
              <CardTitle>{persona.title}</CardTitle>
            </div>
            <p className="-mt-1 mb-3 text-sm text-ink/70">{persona.who}</p>
            <ol className="space-y-2">
              {persona.steps.map((step, index) => (
                <li key={step.href + step.action}>
                  <a
                    href={step.href}
                    target="_blank"
                    rel="noopener"
                    className="flex items-center gap-3 rounded-xl border border-card-border p-3 transition-colors hover:bg-surface"
                  >
                    <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-primary text-sm font-bold text-white">
                      {index + 1}
                    </span>
                    <span className="text-sm">
                      <span className="block font-semibold text-ink">
                        {step.label}
                      </span>
                      <span className="text-ink/70">{step.action}</span>
                    </span>
                  </a>
                </li>
              ))}
            </ol>
          </Card>
        ))}
      </div>
    </div>
  );
}
