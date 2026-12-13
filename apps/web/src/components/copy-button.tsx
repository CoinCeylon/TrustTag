"use client";

/** Button that copies text to the clipboard and says "Copied" for a moment. */
import { useState } from "react";
import { STRINGS } from "@/lib/strings";
import { Button } from "./ui";

/** Copy-to-clipboard button. */
export function CopyButton({
  text,
  label = STRINGS.common.copy,
}: {
  text: string;
  label?: string;
}) {
  const [copied, setCopied] = useState(false);
  async function copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard blocked (e.g. plain http on a phone): the text is still visible to copy by hand.
    }
  }
  return (
    <Button
      variant="secondary"
      onClick={() => void copy()}
      className="shrink-0"
    >
      {copied ? STRINGS.common.copied : label}
    </Button>
  );
}
