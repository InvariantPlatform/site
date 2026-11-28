"use client";

import { useState } from "react";

/** Copies a check command, so it can go straight into a terminal. */
export default function CopyButton({ text }: { text: string }) {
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
      aria-label="Copy command"
    >
      {done ? "copied" : "copy"}
    </button>
  );
}
