/** Small building blocks so every page looks like one product: cards, buttons, notices. */
import type { ButtonHTMLAttributes, ReactNode } from "react";

/** White rounded card. */
export function Card({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`rounded-2xl border border-card-border border-t-4 border-t-primary bg-white p-4 shadow-sm ${className}`}
    >
      {children}
    </section>
  );
}

/** Section heading inside a card. */
export function CardTitle({ children }: { children: ReactNode }) {
  return (
    <h2 className="mb-3 text-base font-bold text-ink">{children}</h2>
  );
}

/** Primary (filled) or secondary (outlined) button. */
export function Button({
  variant = "primary",
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary";
}) {
  const styles =
    variant === "primary"
      ? "bg-primary text-white hover:bg-primary-dark disabled:bg-slate-400"
      : "border border-primary text-primary hover:bg-primary-tint disabled:border-slate-300 disabled:text-slate-400";
  return (
    <button
      type="button"
      {...props}
      className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors disabled:cursor-not-allowed ${styles} ${className}`}
    />
  );
}

/** Coloured message box. */
export function Notice({
  tone = "info",
  children,
}: {
  tone?: "info" | "success" | "warning" | "error";
  children: ReactNode;
}) {
  const styles = {
    info: "border-primary/20 bg-primary-tint text-primary",
    success: "border-success/30 bg-success/10 text-success",
    warning: "border-warning/30 bg-warning/10 text-warning",
    error: "border-red-200 bg-red-50 text-red-800",
  }[tone];
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={`rounded-xl border px-3 py-2 text-sm ${styles}`}
    >
      {children}
    </div>
  );
}

/** Label + input wrapper for forms. */
export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: ReactNode;
  children: ReactNode;
}) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-medium text-ink">{label}</span>
      {children}
      {hint ? (
        <span className="mt-1 block text-xs text-slate-500">{hint}</span>
      ) : null}
    </label>
  );
}

/** Shared input styles. */
export const INPUT_CLASS =
  "w-full rounded-xl border border-card-border bg-white px-3 py-2.5 text-base outline-none focus:border-primary focus:ring-2 focus:ring-primary/20";
