"use client";

/** Sign-up form: shop name, link (checked live) and phone. Creates the seller, then opens the dashboard. */
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { LIMITS, SLUG_PATTERN, TrustTagError } from "@trusttag/shared";
import { Button, Card, Field, INPUT_CLASS, Notice } from "@/components/ui";
import { createSeller, errorMessage, getSeller } from "@/lib/api";
import { webBaseUrl } from "@/lib/format";
import { STRINGS } from "@/lib/strings";

const T = STRINGS.signup;

type SlugState = "idle" | "invalid" | "checking" | "free" | "taken";

/** Turns a shop name into a suggested link: "Nimmi's Batiks" → "nimmis-batiks". */
function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, LIMITS.slugMax);
}

function isValidSlug(slug: string): boolean {
  return (
    slug.length >= LIMITS.slugMin &&
    slug.length <= LIMITS.slugMax &&
    SLUG_PATTERN.test(slug)
  );
}

/** The sign-up form. */
export function SignupForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugEdited, setSlugEdited] = useState(false);
  const [phone, setPhone] = useState("");
  const [slugState, setSlugState] = useState<SlugState>("idle");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [base, setBase] = useState("");

  useEffect(() => setBase(webBaseUrl()), []);

  // Suggest a link from the name until the seller edits the link themselves.
  useEffect(() => {
    if (!slugEdited) setSlug(slugify(name));
  }, [name, slugEdited]);

  // Live check: a 404 SELLER_NOT_FOUND means the link is free.
  useEffect(() => {
    if (!slug) return setSlugState("idle");
    if (!isValidSlug(slug)) return setSlugState("invalid");
    setSlugState("checking");
    let active = true;
    const timer = setTimeout(async () => {
      try {
        await getSeller(slug);
        if (active) setSlugState("taken");
      } catch (err) {
        if (!active) return;
        setSlugState(
          err instanceof TrustTagError && err.code === "SELLER_NOT_FOUND"
            ? "free"
            : "idle",
        );
      }
    }, 350);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [slug]);

  async function submit(event: FormEvent): Promise<void> {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const seller = await createSeller({
        name: name.trim(),
        slug,
        phone: phone.replace(/\s+/g, ""),
      });
      router.push(`/dashboard/${seller.slug}`);
    } catch (err) {
      setError(errorMessage(err));
      setSubmitting(false);
    }
  }

  const slugHint = {
    idle: T.slugHint,
    invalid: T.slugInvalid,
    checking: T.slugChecking,
    free: T.slugFree,
    taken: T.slugTaken,
  }[slugState];
  const canSubmit =
    !submitting &&
    name.trim().length >= LIMITS.sellerNameMin &&
    slugState !== "invalid" &&
    slugState !== "taken" &&
    phone.replace(/\s+/g, "").length >= 9;

  return (
    <Card>
      <form onSubmit={(e) => void submit(e)} className="space-y-4">
        <Field label={T.name}>
          <input
            className={INPUT_CLASS}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={T.namePlaceholder}
            maxLength={LIMITS.sellerNameMax}
            required
          />
        </Field>
        <Field
          label={T.slug}
          hint={
            <span
              className={
                slugState === "taken" || slugState === "invalid"
                  ? "text-red-700"
                  : slugState === "free"
                    ? "text-primary"
                    : undefined
              }
            >
              {slugHint}
            </span>
          }
        >
          <div className="flex items-center rounded-xl border border-slate-300 bg-white focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20">
            <span className="pl-3 text-sm text-slate-500">
              {base.replace(/^https?:\/\//, "")}/s/
            </span>
            <input
              className="w-full rounded-xl bg-transparent px-1 py-2.5 text-base outline-none"
              value={slug}
              onChange={(e) => {
                setSlugEdited(true);
                setSlug(e.target.value.toLowerCase());
              }}
              maxLength={LIMITS.slugMax}
              required
            />
          </div>
        </Field>
        <Field label={T.phone} hint={T.phoneHint}>
          <input
            className={INPUT_CLASS}
            type="tel"
            inputMode="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="07X XXX XXXX"
            required
          />
        </Field>
        {error ? <Notice tone="error">{error}</Notice> : null}
        {submitting ? <Notice>{T.submitting}</Notice> : null}
        <Button type="submit" disabled={!canSubmit} className="w-full">
          {T.submit}
        </Button>
      </form>
    </Card>
  );
}
