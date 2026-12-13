import type { Metadata } from "next";
import { STRINGS } from "@/lib/strings";
import { SignupForm } from "./signup-form";

export const metadata: Metadata = { title: STRINGS.signup.title };

/** "/signup": a seller creates their trust page. */
export default function SignupPage() {
  return (
    <div className="mx-auto max-w-md space-y-4">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-ink">
          {STRINGS.signup.title}
        </h1>
        <p className="mt-1 text-ink/70">{STRINGS.signup.lead}</p>
      </div>
      <SignupForm />
    </div>
  );
}
