"use client";

import { useState } from "react";

/** Copies a check command or a code example, so it can go straight into a terminal or a file. */
export default function CopyButton({ text, label = "Copy command" }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="dk-copy"
      onClick={() => {
        navigator.clipboard?.writeText(text).then(() => {
          setDone(true);
          setTimeout(() => setDone(false), 1500);
        }).catch(() => {});
      }}
      aria-label={label}
    >
      {done ? "copied" : "copy"}
    </button>
  );
}
