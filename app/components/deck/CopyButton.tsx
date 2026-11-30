"use client";

import { useState } from "react";

/**
 * The async Clipboard API exists only in a secure context (HTTPS, or
 * localhost). Anywhere else, such as a preview served over plain HTTP on the
 * LAN, fall back to selecting a hidden textarea and copying the selection.
 */
function fallbackCopy(text: string): boolean {
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.setAttribute("readonly", "");
  ta.style.position = "fixed";
  ta.style.top = "0";
  ta.style.left = "0";
  ta.style.opacity = "0";
  document.body.appendChild(ta);
  ta.select();
  ta.setSelectionRange(0, text.length);
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch {
    ok = false;
  }
  ta.remove();
  return ok;
}

async function copy(text: string): Promise<boolean> {
  if (window.isSecureContext && navigator.clipboard) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Permission refused: try the selection route before giving up.
    }
  }
  return fallbackCopy(text);
}

/** Copies a check command or a code example, so it can go straight into a terminal or a file. */
export default function CopyButton({ text, label = "Copy command" }: { text: string; label?: string }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  return (
    <button
      type="button"
      className="dk-copy"
      onClick={async () => {
        setState((await copy(text)) ? "copied" : "failed");
        setTimeout(() => setState("idle"), 1500);
      }}
      aria-label={label}
    >
      {state === "idle" ? "copy" : state === "copied" ? "copied" : "copy failed"}
    </button>
  );
}
