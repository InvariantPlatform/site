"use client";

import { useState } from "react";

/**
 * The talk's recording, loaded only when the reader asks for it. Until the
 * button is pressed nothing is requested from YouTube (no iframe, no
 * thumbnail), so the page keeps the privacy page's promise: no third-party
 * request on reading. After the press it loads from youtube-nocookie.com.
 */
export default function Recording({ id, title, event, date, minutes }: {
  id: string;
  title: string;
  event: string;
  date: string;
  minutes: number;
}) {
  const [on, setOn] = useState(false);
  return (
    <section className="talk-recording" aria-label="Recording of the talk">
      <p className="dk-tag">The recording</p>
      <p className="talk-recording-meta">
        {event}, {date} · {minutes} minutes ·{" "}
        <a href={`https://www.youtube.com/watch?v=${id}`} rel="noopener">watch on YouTube</a>
      </p>
      <div className="talk-recording-frame">
        {on ? (
          <iframe
            src={`https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`}
            title={title}
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
          />
        ) : (
          <button type="button" onClick={() => setOn(true)}>
            <span className="talk-recording-play" aria-hidden="true">▶</span>
            <span>Play the recording</span>
            <span className="talk-recording-note">Loads from YouTube when pressed</span>
          </button>
        )}
      </div>
    </section>
  );
}
