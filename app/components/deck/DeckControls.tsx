"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Turns the slide sections into a deck. The slides are server-rendered; this
 * only sets attributes on them (data-mode on the deck, data-current on one
 * section), so it never re-renders their content. That matters: the closing
 * run is written into the page by the Worker, and React must not touch it.
 *
 * Read mode (default, and what a phone gets): the slides are a scrolling page.
 * Present mode (P, or the button): one 16:9 slide at a time, full screen.
 *   next      → PageDown Space j   (a clicker sends PageDown/PageUp)
 *   previous  ← PageUp k
 *   first/last Home End
 *   notes     N        fullscreen F        leave  Esc, and only Esc
 * The deck loops: past the last slide is the first, before the first is the
 * last, so a clicker can never fall out of the talk. Leaving full screen with
 * Esc (the browser takes that keypress itself) leaves present mode too; F
 * toggles full screen without leaving.
 * The slide number is the URL hash (#7), so a link or a reload lands on it.
 * A reload mid-talk stays in present mode (sessionStorage).
 */
const KEY = "deck-present";

export default function DeckControls({ count }: { count: number }) {
  const [present, setPresent] = useState(false);
  const [cur, setCur] = useState(1);
  const [notes, setNotes] = useState(false);
  const touch = useRef<number | null>(null);
  const fsByKey = useRef(false);
  // Phone reading: a diagram fits the column, too small to read, so a tap
  // opens it full screen at a readable size, panned with a finger.
  const [zoom, setZoom] = useState<string | null>(null);

  // Wraps in both directions: the talk is a loop, and only Esc leaves it.
  const go = useCallback((n: number) => setCur(((((n - 1) % count) + count) % count) + 1), [count]);

  const enter = useCallback(() => {
    // Start from the slide the reader has scrolled to.
    const slides = Array.from(document.querySelectorAll<HTMLElement>("[data-slide]"));
    const seen = slides.find((el) => el.getBoundingClientRect().bottom > 120);
    if (seen) setCur(Number(seen.dataset.slide));
    setPresent(true);
    sessionStorage.setItem(KEY, "1");
    document.documentElement.requestFullscreen?.().catch(() => {});
  }, []);

  const leave = useCallback(() => {
    setPresent(false);
    setNotes(false);
    sessionStorage.removeItem(KEY);
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  }, []);

  // On load: the hash picks the slide; a reload mid-talk resumes presenting.
  useEffect(() => {
    if (sessionStorage.getItem(KEY) !== "1") return;
    const m = /^#(\d+)$/.exec(location.hash);
    const n = m ? Number(m[1]) : 1;
    // After hydration, so the first client render matches the server's.
    const id = requestAnimationFrame(() => {
      setCur(Math.min(count, Math.max(1, n)));
      setPresent(true);
    });
    return () => cancelAnimationFrame(id);
  }, [count]);

  // Copy state onto the server-rendered DOM.
  useEffect(() => {
    const deck = document.querySelector<HTMLElement>("[data-deck]");
    if (!deck) return;
    deck.dataset.mode = present ? "present" : "read";
    deck.toggleAttribute("data-notes", notes);
    deck.querySelectorAll<HTMLElement>("[data-slide]").forEach((el) => {
      el.toggleAttribute("data-current", Number(el.dataset.slide) === cur);
    });
    document.documentElement.style.overflow = present ? "hidden" : "";
    if (present) history.replaceState(null, "", `#${cur}`);
  }, [present, cur, notes]);

  // Leaving present mode puts the reader back on the slide they were on.
  const wasPresent = useRef(false);
  useEffect(() => {
    if (wasPresent.current && !present) document.getElementById(String(cur))?.scrollIntoView();
    wasPresent.current = present;
  }, [present, cur]);

  useEffect(() => {
    if (present) return;
    const onClick = (e: MouseEvent) => {
      if (!window.matchMedia("(max-width: 699px)").matches) return;
      const fig = (e.target as Element | null)?.closest?.(".dk-fig .fig-scroll");
      if (fig) setZoom(fig.innerHTML);
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, [present]);

  useEffect(() => {
    if (!zoom) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setZoom(null); };
    window.addEventListener("keydown", onKey);
    document.documentElement.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.documentElement.style.overflow = "";
    };
  }, [zoom]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      const k = e.key;
      if ((k === "p" || k === "P") && !present) {
        e.preventDefault();
        enter();
        return;
      }
      if (!present) return;
      if (k === "ArrowRight" || k === "PageDown" || k === " " || k === "j" || k === "ArrowDown") { e.preventDefault(); go(cur + 1); }
      else if (k === "ArrowLeft" || k === "PageUp" || k === "k" || k === "ArrowUp") { e.preventDefault(); go(cur - 1); }
      else if (k === "Home") { e.preventDefault(); go(1); }
      else if (k === "End") { e.preventDefault(); go(count); }
      else if (k === "n" || k === "N") setNotes((v) => !v);
      else if (k === "f" || k === "F") {
        fsByKey.current = true;
        if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
        else document.documentElement.requestFullscreen?.().catch(() => {});
      } else if (k === "Escape") { e.preventDefault(); leave(); }
    };
    const onStart = (e: TouchEvent) => { touch.current = e.touches[0]?.clientX ?? null; };
    const onEnd = (e: TouchEvent) => {
      if (!present || touch.current === null) return;
      const dx = (e.changedTouches[0]?.clientX ?? touch.current) - touch.current;
      if (Math.abs(dx) > 50) go(cur + (dx < 0 ? 1 : -1));
      touch.current = null;
    };
    // Esc in full screen never reaches the page: the browser uses it to leave
    // full screen. Treat that as Esc. F toggling full screen off is not.
    const onFs = () => {
      if (!document.fullscreenElement && present && !fsByKey.current) leave();
      fsByKey.current = false;
    };
    document.addEventListener("fullscreenchange", onFs);
    window.addEventListener("keydown", onKey);
    window.addEventListener("touchstart", onStart, { passive: true });
    window.addEventListener("touchend", onEnd);
    return () => {
      document.removeEventListener("fullscreenchange", onFs);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("touchstart", onStart);
      window.removeEventListener("touchend", onEnd);
    };
  }, [present, cur, count, go, enter, leave]);

  if (!present) {
    return (
      <div className="deck-bar">
        <span className="font-mono text-xs text-dim">
          {count} slides.<span className="deck-keys"> Press <kbd>P</kbd> to present; arrow keys or a clicker move.</span>
          <span className="deck-tap"> Tap a diagram to enlarge it.</span>
        </span>
        <button type="button" className="btn btn-outline" onClick={enter}>Present</button>
        {zoom && (
          <div className="deck-zoom" role="dialog" aria-modal="true" aria-label="Diagram, enlarged">
            <button type="button" className="btn btn-outline deck-zoom-close" onClick={() => setZoom(null)}>Close</button>
            <div className="deck-zoom-body" dangerouslySetInnerHTML={{ __html: zoom }} />
          </div>
        )}
      </div>
    );
  }
  return (
    <>
      <div className="deck-progress" style={{ width: `${(cur / count) * 100}%` }} aria-hidden="true" />
      <nav className="deck-hud" aria-label="Slide controls">
        <button type="button" onClick={() => go(cur - 1)} aria-label="Previous slide">‹</button>
        <span>{cur} / {count}</span>
        <button type="button" onClick={() => go(cur + 1)} aria-label="Next slide">›</button>
        <button type="button" onClick={() => setNotes((v) => !v)}>{notes ? "hide notes" : "notes"}</button>
        <span>esc to leave</span>
      </nav>
    </>
  );
}
