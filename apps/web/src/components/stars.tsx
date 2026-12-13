"use client";

/** The one shared star rating: <Stars value={4.6} /> to show, <Stars value={n} onChange={…} /> to pick. */
import { Star } from "lucide-react";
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

/** Star size in pixels. */
const SIZES = { sm: 16, md: 20, lg: 36 } as const;

/** Five stars, filled up to `value`. */
export function Stars({
  value,
  onChange,
  size = "md",
  label = "Rating",
}: StarsProps) {
  const [hover, setHover] = useState<number | null>(null);
  const shown = hover ?? value;
  const px = SIZES[size];

  if (!onChange) {
    return (
      <span
        role="img"
        aria-label={`${label}: ${value.toFixed(1)} out of 5`}
        className="inline-flex leading-none"
      >
        {[1, 2, 3, 4, 5].map((n) => {
          const fill = Math.max(0, Math.min(1, shown - (n - 1)));
          return (
            <span key={n} className="relative inline-block text-slate-300">
              <StarIcon px={px} />
              <span
                aria-hidden
                className="absolute inset-y-0 left-0 overflow-hidden text-accent"
                style={{ width: `${fill * 100}%` }}
              >
                <StarIcon px={px} />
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
      className="inline-flex gap-1 leading-none"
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
            n <= shown ? "text-accent" : "text-slate-300"
          }`}
        >
          <StarIcon px={px} />
        </button>
      ))}
    </div>
  );
}

/** One filled lucide star in the current text colour. */
function StarIcon({ px }: { px: number }) {
  return (
    <Star
      size={px}
      strokeWidth={1.75}
      fill="currentColor"
      className="block shrink-0"
      aria-hidden
    />
  );
}
