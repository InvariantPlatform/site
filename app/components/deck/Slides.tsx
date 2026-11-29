// Slide renderers for the talk deck. Server components: every slide is in the
// static export, readable without script; DeckControls only switches which one
// is on screen. Sizes inside a slide are in em, so one layout serves both the
// scrolling page and the scaled 16:9 stage (see .deck in globals.css).

import Terminal from "../Terminal";
import { HUES, Module } from "../instrument";
import { TalkFigure } from "../talk-figures";
import CopyButton from "./CopyButton";
import { postureRun } from "@/content/home";
import { talk, type Check, type Slide } from "@/content/talks/k8s-security-controls";

const CONTROLS = 6;

/** `code` spans in plain strings; the content modules carry no other markup. */
export function Inline({ text }: { text: string }) {
  const parts = text.split(/`([^`]+)`/);
  return <>{parts.map((p, i) => (i % 2 ? <code key={i} className="dk-ic">{p}</code> : p))}</>;
}

/** Table marks differ in shape as well as colour, so they read without colour. */
const MARK = { on: "●", opt: "◐", off: "○" } as const;
const MARK_LABEL = { on: "On by default", opt: "There, but you turn it on", off: "Not there, or wide open" } as const;

function Eyebrow({ children }: { children: React.ReactNode }) {
  return <p className="dk-eyebrow">{children}</p>;
}

/** "Read more: ADR-063": a pointer to the full decision, not a citation. Each
 *  links to its page on the members site, behind the gate (ADR-210). */
function ReadMore({ ids }: { ids?: string[] }) {
  if (!ids?.length) return null;
  return (
    <p className="dk-more">
      Read more:{" "}
      {ids.map((id, i) => (
        <span key={id}>
          {i > 0 && ", "}
          <a href={`/members/decisions/${id.replace(/^ADR-/, "")}/`}>{id}</a>
        </span>
      ))}
    </p>
  );
}

function CheckBlock({ check }: { check: Check }) {
  return (
    <div className="dk-check">
      <div className="dk-check-head">
        <span className="dk-check-label">Check yours</span>
        <CopyButton text={check.cmd} />
      </div>
      <pre className="dk-cmd"><span className="text-amber">$ </span>{check.cmd}</pre>
      <p className="dk-check-read"><Inline text={check.read} /></p>
    </div>
  );
}

function Body({ slide }: { slide: Slide }) {
  switch (slide.kind) {
    case "title":
      return (
        <div className="dk-title-slide">
          <Eyebrow>A talk</Eyebrow>
          <h1 className="dk-h1">{talk.title}</h1>
          <p className="dk-subtitle">{talk.subtitle}</p>
          <p className="dk-speaker">{talk.speaker}</p>
          <p className="dk-example">{talk.example}</p>
        </div>
      );

    case "statement": {
      const text = (
        <>
          {slide.body.length > 0 && <div className="dk-paras">{slide.body.map((b) => <p key={b.slice(0, 40)}><Inline text={b} /></p>)}</div>}
        </>
      );
      if (slide.figure && slide.layout === "wide") {
        return (
          <div className="dk-frame dk-wide">
            <header>
              <Eyebrow>{slide.eyebrow}</Eyebrow>
              <h2 className="dk-h2">{slide.title}</h2>
            </header>
            <div className="dk-fig"><TalkFigure id={slide.figure} /></div>
            <div className="dk-cols">{slide.body.map((b) => <p key={b.slice(0, 40)}><Inline text={b} /></p>)}</div>
            <ReadMore ids={slide.more} />
          </div>
        );
      }
      if (slide.figure) {
        return (
          <div className="dk-split">
            <div>
              <Eyebrow>{slide.eyebrow}</Eyebrow>
              <h2 className="dk-h2">{slide.title}</h2>
              {text}
              <ReadMore ids={slide.more} />
            </div>
            <div className="dk-fig"><TalkFigure id={slide.figure} /></div>
          </div>
        );
      }
      return (
        <div className="dk-frame">
          <header>
            <Eyebrow>{slide.eyebrow}</Eyebrow>
            <h2 className="dk-h2">{slide.title}</h2>
          </header>
          {text}
          {slide.rows && (
            <div className={`dk-rows ${slide.rows.length > 4 ? "dk-rows-3" : ""}`}>
              {slide.rows.map((r, i) => (
                <Module key={r.k} color={HUES[i % HUES.length]} className="dk-beat">
                  <span className="dk-beat-k"><Inline text={r.k} /></span>
                  <span className="dk-beat-v"><Inline text={r.v} /></span>
                </Module>
              ))}
            </div>
          )}
          <ReadMore ids={slide.more} />
          {slide.check && <CheckBlock check={slide.check} />}
        </div>
      );
    }

    case "beats":
      return (
        <div className="dk-solo">
          <Eyebrow>{slide.eyebrow}</Eyebrow>
          <h2 className="dk-h2">{slide.title}</h2>
          <div className="dk-beats">
            {slide.beats.map((b, i) => (
              <Module key={b.k} color={HUES[i]} className="dk-beat">
                <span className="dk-beat-k">{b.k}</span>
                <span className="dk-beat-v">{b.v}</span>
              </Module>
            ))}
          </div>
        </div>
      );

    case "control":
      return (
        <div className="dk-frame">
          <header>
            <Eyebrow>Control {slide.n} of {CONTROLS}</Eyebrow>
            <h2 className="dk-h2">{slide.name}</h2>
            <p className="dk-stops"><span className="dk-tag">Stops</span><Inline text={slide.stops} /></p>
          </header>
          <div className="dk-split">
            <div>
              {slide.why && <p className="dk-why"><Inline text={slide.why} /></p>}
              <p className="dk-tag">Turn it on</p>
              <ul className="dk-list">{slide.turnOn.map((t) => <li key={t.slice(0, 40)}><Inline text={t} /></li>)}</ul>
              {slide.code && slide.figure && <pre className="dk-code">{slide.code.text}</pre>}
              <ReadMore ids={slide.more} />
            </div>
            {slide.figure
              ? <div className="dk-fig"><TalkFigure id={slide.figure} /></div>
              : slide.code && <div><pre className="dk-code">{slide.code.text}</pre></div>}
          </div>
        </div>
      );

    case "incident":
      return (
        <div className="dk-frame">
          <header>
            <Eyebrow>Control {slide.n} of {CONTROLS} · the trap</Eyebrow>
            <h2 className="dk-h2"><Inline text={slide.mistake} /></h2>
          </header>
          <div className={slide.figure ? "dk-split" : "dk-solo"}>
            <div className="dk-paras">
              {slide.story.map((p) => <p key={p.slice(0, 40)}><Inline text={p} /></p>)}
              <ReadMore ids={slide.more} />
            </div>
            {slide.figure && <div className="dk-fig"><TalkFigure id={slide.figure} /></div>}
          </div>
          <CheckBlock check={slide.check} />
        </div>
      );

    case "distros":
      return (
        <div className="dk-frame dk-distros">
          <header>
            <Eyebrow>{slide.eyebrow}</Eyebrow>
            <h2 className="dk-h2">{slide.title}</h2>
          </header>
          <div className="dk-table-wrap">
            <table className="dk-table">
              <thead>
                <tr>
                  <th scope="col"><span className="sr-only">Distribution</span></th>
                  {slide.columns.map((c) => <th key={c} scope="col">{c}</th>)}
                </tr>
              </thead>
              <tbody>
                {slide.rows.map((r) => (
                  <tr key={r.name}>
                    <th scope="row">{r.name}<span>{r.kind}</span></th>
                    {r.cells.map((c, i) => (
                      <td key={slide.columns[i]} data-s={c.s}>
                        <span className="dk-mark" aria-label={MARK_LABEL[c.s]}>{MARK[c.s]}</span>
                        <Inline text={c.v} />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="dk-table-foot">
            <ul className="dk-legend">
              {(["on", "opt", "off"] as const).map((s) => (
                <li key={s} data-s={s}><span className="dk-mark" aria-hidden="true">{MARK[s]}</span>{MARK_LABEL[s]}</li>
              ))}
            </ul>
            <p>{slide.foot}</p>
          </div>
          <ReadMore ids={slide.more} />
        </div>
      );

    case "live":
      return (
        <div className="dk-frame dk-live">
          <header>
            <Eyebrow>{slide.eyebrow}</Eyebrow>
            <h2 className="dk-h2">{slide.title}</h2>
          </header>
          <Terminal {...postureRun} />
        </div>
      );

    case "checks":
      return (
        <div className="dk-frame">
          <header>
            <Eyebrow>{slide.eyebrow}</Eyebrow>
            <h2 className="dk-h2">{slide.title}</h2>
          </header>
          <div className="dk-checks">
            {slide.checks.map((c) => (
              <div key={c.name} className="dk-checks-row">
                <div className="dk-check-head">
                  <span className="dk-check-label">{c.name}</span>
                  <CopyButton text={c.cmd} />
                </div>
                <pre className="dk-cmd dk-cmd-sm"><span className="text-amber">$ </span>{c.cmd}</pre>
              </div>
            ))}
          </div>
        </div>
      );

    case "end":
      return (
        <div className="dk-solo dk-end">
          <h2 className="dk-h1">{slide.title}</h2>
          <div className="dk-paras">{slide.body.map((b) => <p key={b.slice(0, 40)}>{b}</p>)}</div>
          <ul className="dk-links">
            {slide.links.map((l) => (
              <li key={l.href}><a href={l.href} rel="noopener">{l.label}</a></li>
            ))}
          </ul>
          <p className="dk-example">invariant-platform.io/talks/{talk.slug}/</p>
        </div>
      );
  }
}

export function Deck({ slides }: { slides: Slide[] }) {
  return (
    <>
      {slides.map((s, i) => (
        <section key={i} id={String(i + 1)} data-slide={i + 1} className={`deck-slide dk-kind-${s.kind}`} aria-label={`Slide ${i + 1}`}>
          <div className="slide-stage"><Body slide={s} /></div>
          {s.notes.length > 0 && (
            <aside className="slide-notes">
              <span className="dk-tag">Notes</span>
              {s.notes.map((n) => <p key={n.slice(0, 40)}><Inline text={n} /></p>)}
            </aside>
          )}
        </section>
      ))}
    </>
  );
}
