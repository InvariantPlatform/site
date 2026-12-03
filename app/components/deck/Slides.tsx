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

const CONTROLS = 5;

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

/** Profile icons, the same marks bradpenney.io uses in its header. */
const ICON = {
  github: { label: "GitHub", d: "M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.531 1.032 1.531 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z" },
  linkedin: { label: "LinkedIn", d: "M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z" },
} as const;

function Links({ links }: { links?: { kind: keyof typeof ICON | "web"; href: string }[] }) {
  if (!links?.length) return null;
  const profiles = links.filter((l): l is { kind: keyof typeof ICON; href: string } => l.kind !== "web");
  const sites = links.filter((l) => l.kind === "web");
  return (
    <div className="dk-social">
      <p>
        <span>Find me in the wild:</span>
        {profiles.map((l) => (
          <a key={l.kind} href={l.href} target="_blank" rel="noopener noreferrer" aria-label={ICON[l.kind].label}>
            <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path fillRule="evenodd" clipRule="evenodd" d={ICON[l.kind].d} /></svg>
          </a>
        ))}
        {profiles.length > 0 && <span className="dk-social-handle">bradpenney</span>}
      </p>
      {sites.length > 0 && (
        <p className="dk-social-sites">
          {sites.map((l) => (
            <a key={l.href} href={l.href} target="_blank" rel="noopener noreferrer">{l.href.replace(/^https:\/\//, "")}</a>
          ))}
        </p>
      )}
    </div>
  );
}

/**
 * A code example with its own copy button. One marked `example` illustrates a
 * design and is not meant to be run: it says so above the box and offers no
 * copy button, so nobody pastes it into a terminal.
 */
function CodeBlock({ text, copy, example, split }: { text: string; copy?: string; example?: string; split?: boolean }) {
  // `split`: each blank-line-separated step is its own box with its own copy
  // button, so a presenter copies one command at a time.
  if (split && !example) {
    return (
      <>
        {text.split(/\n\s*\n/).map((step, i) => (
          <div key={i} className="dk-codebox">
            <CopyButton text={step} label="Copy code" />
            <pre className="dk-code">{step}</pre>
          </div>
        ))}
      </>
    );
  }
  return (
    <div className="dk-codebox">
      {example && <p className="dk-example-label">{example}</p>}
      {!example && <CopyButton text={copy ?? text} label="Copy code" />}
      <pre className="dk-code">{text}</pre>
    </div>
  );
}

/**
 * A check command as a terminal shows it: a prompt before each command, none
 * before a continuation line, and comments dimmed with no prompt. Where a
 * heading already names each command, `comments={false}` leaves them out.
 */
function Cmd({ text, comments = true }: { text: string; comments?: boolean }) {
  const lines = text.split("\n").filter((l) => comments || !l.trimStart().startsWith("#"));
  return (
    <>
      {lines.map((l, i) => {
        const cont = i > 0 && lines[i - 1].trimEnd().endsWith("\\");
        const nl = i < lines.length - 1 ? "\n" : "";
        if (l.trimStart().startsWith("#")) return <span key={i} className="text-dim">{l}{nl}</span>;
        return <span key={i}>{cont ? "" : <span className="text-amber">$ </span>}{l}{nl}</span>;
      })}
    </>
  );
}

/**
 * Splits a check into its commands, each with the comment lines above it, so
 * every command gets its own box and copy button and two never paste as one.
 */
export function checkSteps(text: string): { comment: string[]; cmd: string[] }[] {
  const out: { comment: string[]; cmd: string[] }[] = [];
  let cur: { comment: string[]; cmd: string[] } | null = null;
  for (const l of text.split("\n")) {
    if (!l.trim()) continue;
    const last = cur?.cmd[cur.cmd.length - 1];
    if (last !== undefined && last.trimEnd().endsWith("\\")) {
      cur!.cmd.push(l);
      continue;
    }
    if (!cur || cur.cmd.length) {
      cur = { comment: [], cmd: [] };
      out.push(cur);
    }
    (l.trimStart().startsWith("#") ? cur.comment : cur.cmd).push(l);
  }
  return out.filter((st) => st.cmd.length);
}

function CmdBoxes({ text, comments = true, small = false }: { text: string; comments?: boolean; small?: boolean }) {
  return (
    <>
      {checkSteps(text).map((st, i) => (
        <div key={i} className="dk-cmdbox">
          <CopyButton text={st.cmd.join("\n")} />
          <pre className={small ? "dk-cmd dk-cmd-sm" : "dk-cmd"}>
            <Cmd text={[...(comments ? st.comment : []), ...st.cmd].join("\n")} />
          </pre>
        </div>
      ))}
    </>
  );
}

function CheckBlock({ check }: { check: Check }) {
  return (
    <div className="dk-check">
      <div className="dk-check-head">
        <span className="dk-check-label">Check yours</span>
      </div>
      <CmdBoxes text={check.cmd} />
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
            {slide.code && <CodeBlock {...slide.code} />}
            <ReadMore ids={slide.more} />
            {slide.check && <CheckBlock check={slide.check} />}
          </div>
        );
      }
      if (slide.figure) {
        const split = (
          <div className="dk-split">
            <div>
              <Eyebrow>{slide.eyebrow}</Eyebrow>
              <h2 className="dk-h2">{slide.title}</h2>
              {text}
              {slide.code && <CodeBlock {...slide.code} />}
              {slide.sites && (
                <p className="dk-sites">
                  {slide.sites.map((h) => <a key={h} href={`https://${h}`} target="_blank" rel="noopener noreferrer" aria-label={h}>{h.split(".")[0]}</a>)}
                </p>
              )}
              <Links links={slide.links} />
              <ReadMore ids={slide.more} />
            </div>
            <div className="dk-fig"><TalkFigure id={slide.figure} /></div>
          </div>
        );
        if (!slide.check) return split;
        return (
          <div className="dk-frame dk-frame-fig">
            {split}
            <CheckBlock check={slide.check} />
          </div>
        );
      }
      if (slide.code) {
        return (
          <div className="dk-frame">
            <header>
              <Eyebrow>{slide.eyebrow}</Eyebrow>
              <h2 className="dk-h2">{slide.title}</h2>
            </header>
            <div className="dk-split">
              <div>
                {text}
                <ReadMore ids={slide.more} />
              </div>
              <div><CodeBlock {...slide.code} /></div>
            </div>
            {slide.check && <CheckBlock check={slide.check} />}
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
      if (slide.figure && slide.layout === "wide") {
        // The figure spans the slide; the steps sit under it, side by side.
        return (
          <div className="dk-frame dk-wide dk-wide-control">
            <header>
              <Eyebrow>Control {slide.n} of {CONTROLS}</Eyebrow>
              <h2 className="dk-h2">{slide.name}</h2>
              <p className="dk-stops"><span className="dk-tag">Stops</span><Inline text={slide.stops} /></p>
            </header>
            <div className="dk-fig"><TalkFigure id={slide.figure} /></div>
            <p className="dk-tag">Turn it on</p>
            <ul className="dk-list dk-cols">{slide.turnOn.map((x) => <li key={x.slice(0, 40)}><Inline text={x} /></li>)}</ul>
            <ReadMore ids={slide.more} />
          </div>
        );
      }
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
              {slide.code && slide.figure && <CodeBlock {...slide.code} />}
              <ReadMore ids={slide.more} />
            </div>
            {slide.figure
              ? <div className="dk-fig"><TalkFigure id={slide.figure} /></div>
              : slide.code && <div><CodeBlock {...slide.code} /></div>}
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
            <p className="dk-live-note" data-status="live-note" hidden><Inline text={slide.body} /></p>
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
                </div>
                <CmdBoxes text={c.cmd} comments={false} small />
              </div>
            ))}
          </div>
        </div>
      );

    case "end":
      return (
        <div className="dk-solo dk-end">
          <h2 className="dk-h1">{slide.title}</h2>
          <div className="dk-paras">{slide.body.map((b) => <p key={b.slice(0, 40)}><Inline text={b} /></p>)}</div>
          {slide.prompts && (
            <ul className="dk-prompts">{slide.prompts.map((q) => <li key={q.slice(0, 40)}><Inline text={q} /></li>)}</ul>
          )}
          <div className="dk-end-links">
            {slide.linkGroups.map((g) => (
              <div key={g.heading}>
                <p className="dk-tag">{g.heading}</p>
                <ul className="dk-links">
                  {g.links.map((l) => (
                    <li key={l.href}><a href={l.href} rel="noopener">{l.label}</a></li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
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
        </section>
      ))}
    </>
  );
}
