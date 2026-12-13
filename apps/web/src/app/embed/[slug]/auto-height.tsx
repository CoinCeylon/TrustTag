"use client";

/**
 * Tells the page around the widget how tall it is, so widget.js can size the iframe with no
 * scrollbar. Also makes the iframe background see-through, so the widget sits on any site.
 */
import { useEffect } from "react";

/** Message type widget.js listens for. Keep in step with public/widget.js. */
export const HEIGHT_MESSAGE = "trusttag:height";

/** Posts the page height to the parent window whenever it changes. */
export function AutoHeight({ slug }: { slug: string }) {
  useEffect(() => {
    document.documentElement.style.background = "transparent";
    document.body.style.background = "transparent";
    document.body.style.minHeight = "0";
    if (window.parent === window) return;

    const post = () =>
      window.parent.postMessage(
        {
          type: HEIGHT_MESSAGE,
          slug,
          // The body, not the window: the window is as tall as the iframe already is.
          height: Math.ceil(document.body.getBoundingClientRect().height),
        },
        // Only the height and the public slug are sent, so any parent page may read it.
        "*",
      );
    const observer = new ResizeObserver(post);
    observer.observe(document.body);
    post();
    return () => observer.disconnect();
  }, [slug]);
  return null;
}
