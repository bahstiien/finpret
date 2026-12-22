"use client";

import { type ComponentProps, useEffect, useState } from "react";
import { Button } from "./Button";

/** Bouton « Copier » : les deux feuilles deviennent une coche qui se dessine, puis reviennent après 1,5 s. */
export function CopyButton({
  text,
  label,
  copiedLabel,
  ...props
}: Omit<ComponentProps<typeof Button>, "type" | "onClick" | "children"> & {
  text: string;
  label: string;
  copiedLabel: string;
}) {
  const [copied, setCopied] = useState(0);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(0), 1500);
    return () => clearTimeout(timer);
  }, [copied]);

  return (
    <>
      <Button
        type="button"
        {...props}
        onClick={() =>
          navigator.clipboard.writeText(text).then(
            () => setCopied((n) => n + 1),
            () => setCopied(0),
          )
        }
      >
        <svg viewBox="0 0 24 24" className="ic copy-ic" data-copied={copied > 0} aria-hidden="true">
          <path pathLength={1} d="M8 8h12v12H8z" />
          <path pathLength={1} d="M4 16V4h12" />
          <path pathLength={1} d="M4 12.5l5.5 5.5L20 6.5" />
        </svg>
        {copied ? copiedLabel : label}
      </Button>
      <span role="status" className="sr-only">
        {copied ? copiedLabel : ""}
      </span>
    </>
  );
}
