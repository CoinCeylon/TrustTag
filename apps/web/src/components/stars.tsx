"use client";

/** The one shared star rating: <Stars value={4.6} /> to show, <Stars value={n} onChange={…} /> to pick. */
import { useState } from "react";

/** Props for <Stars />. */
export interface StarsProps {
  /** Rating from 0 to 5; fractions show a partly filled star. */
  value: number;
  /** When given, the stars become buttons the user can tap. */
  onChange?: (rating: number) => void;
  size?: "sm" | "md" | "lg";
  /** Accessible label, e.g. "Rating". */
  label?: string;
}

const SIZES = { sm: "text-base", md: "text-xl", lg: "text-4xl" } as const;

/** Five stars, filled up to `value`. */
export function Stars({
  value,
  onChange,
  size = "md",
  label = "Rating",
}: StarsProps) {
  const [hover, setHover] = useState<number | null>(null);
  const shown = hover ?? value;

  if (!onChange) {
    return (
      <span
        role="img"
        aria-label={`${label}: ${value.toFixed(1)} out of 5`}
        className={`inline-flex leading-none ${SIZES[size]}`}
      >
        {[1, 2, 3, 4, 5].map((n) => {
          const fill = Math.max(0, Math.min(1, shown - (n - 1)));
          return (
            <span key={n} className="relative inline-block text-slate-300">
              ★
              <span
                aria-hidden
                className="absolute inset-0 overflow-hidden text-amber-500"
                style={{ width: `${fill * 100}%` }}
              >
                ★
              </span>
            </span>
          );
        })}
      </span>
    );
  }

  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={`inline-flex gap-1 leading-none ${SIZES[size]}`}
      onMouseLeave={() => setHover(null)}
    >
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          role="radio"
          aria-checked={value === n}
          aria-label={`${n} star${n === 1 ? "" : "s"}`}
          onClick={() => onChange(n)}
          onMouseEnter={() => setHover(n)}
          className={`rounded-md px-0.5 transition-transform active:scale-90 ${
            n <= shown ? "text-amber-500" : "text-slate-300"
          }`}
        >
          ★
        </button>
      ))}
    </div>
  );
}
