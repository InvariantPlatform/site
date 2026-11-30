// The Worker in front of the static export (ADR-194). On every request:
//   1. a non-canonical hostname (invariant-platform.dev, www.) or plain http
//      is sent to https on the canonical one with a 301; *.workers.dev
//      previews are left alone. Every canonical response carries HSTS, so a
//      browser that has seen the site once never asks for http again;
//   2. a members path (/members/…) or a sign-in path (/auth/…) is answered by
//      the gate (src/gate, ADR-210) and goes no further: members content is
//      never in the static export;
//   3. otherwise the asset is served;
//   4. if it is a public HTML page, one page view is counted on the server
//      (src/analytics.ts): path, referring host, country. No script, no cookie;
//   5. if it is HTML, the status strip's `data-status` placeholders are
//      filled from Cloudflare KV — the document the nightly posture-check
//      published from the host tier. No document: the strip says so. A
//      document older than STALE_AFTER_HOURS: the strip says that, in amber.

import { terminalHtml, runSummary, type TermLine } from "../lib/terminal-html";
import { gate, isSignedInMember, type GateEnv } from "./gate/index.ts";
import { countView, viewOf, type ViewsEnv } from "./analytics.ts";

interface Env extends GateEnv, ViewsEnv {
  ASSETS: Fetcher;
  CANONICAL_HOST: string;
  // Bound in wrangler.jsonc once the namespace exists. Optional so a build
  // without the binding still serves; the strip then reads "no run recorded".
  STATUS?: KVNamespace;
}

/** The contract with `substrate publish-status` (ADR-194). Key: `posture`. */
interface Posture {
  ran_at: string; // RFC 3339
  invariants: number;
  held: number;
  findings: string[];
  provisioner: string;
  /** Every line of the run, for the hero terminal. Absent from older documents. */
  lines: TermLine[];
}

const STATUS_KEY = "posture";
const STALE_AFTER_HOURS = 26;
const KV_CACHE_SECONDS = 60;

type State = "ok" | "finding" | "stale" | "none";

function parsePosture(raw: string | null): Posture | null {
  if (!raw) return null;
  try {
    const p = JSON.parse(raw) as Partial<Posture>;
    if (typeof p.ran_at !== "string" || typeof p.invariants !== "number" || typeof p.held !== "number") return null;
    return {
      ran_at: p.ran_at,
      invariants: p.invariants,
      held: p.held,
      findings: Array.isArray(p.findings) ? p.findings.filter((f): f is string => typeof f === "string") : [],
      provisioner: typeof p.provisioner === "string" ? p.provisioner : "",
      lines: Array.isArray(p.lines)
        ? p.lines
            .filter((l): l is TermLine => typeof l === "object" && l !== null && typeof (l as TermLine).text === "string")
            .map((l) => ({ status: l.status === "FAIL" ? "FAIL" : "ok", text: l.text }))
        : [],
    };
  } catch {
    return null;
  }
}

function ageHours(ranAt: string, now: Date): number {
  const t = Date.parse(ranAt);
  return Number.isNaN(t) ? Infinity : (now.getTime() - t) / 3_600_000;
}

/** "2026-09-14 03:12 ADT" in the platform's own timezone; the reader can judge staleness by eye. */
function formatRanAt(ranAt: string): string {
  const t = Date.parse(ranAt);
  if (Number.isNaN(t)) return ranAt;
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Halifax",
    year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false, timeZoneName: "short",
  }).formatToParts(new Date(t));
  const get = (type: string) => parts.find((x) => x.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")} ${get("hour")}:${get("minute")} ${get("timeZoneName")}`;
}

/** Everything the strip shows, decided once per request; the rewriter only copies it in. */
type Terminal = { html: string; title: string; caption: string };

function describe(p: Posture | null, now: Date): { state: State; ranAt: string; findings: string; provisioner: string; held?: number; invariants?: number; terminal?: Terminal } {
  if (!p) return { state: "none", ranAt: "no run recorded", findings: "", provisioner: "–" };
  // The hero terminal shows the published run only when the document carries
  // its lines; an older document leaves the static sample in place.
  const terminal: Terminal | undefined = p.lines.length > 0
    ? {
        html: terminalHtml(p.lines, runSummary(p.held, p.invariants, p.findings.length)),
        // Never the hostname: the document may carry one for the operator's
        // journal, and a machine name is exactly the kind of detail the
        // architecture views are checked for before publication.
        title: `${formatRanAt(p.ran_at)} · from the host tier · read-only identity`,
        caption: p.findings.length === 0
          ? "The most recent run, published by the host that ran it. A check that only ever says ok is not a check; this one can say FAIL, and has."
          : "The most recent run, published by the host that ran it, findings included. A check that only ever says ok is not a check.",
      }
    : undefined;
  const age = ageHours(p.ran_at, now);
  const n = p.findings.length;
  const findingsText = n === 0 ? "no findings" : n === 1 ? "1 finding, paged" : `${n} findings, paged`;
  if (age > STALE_AFTER_HOURS) {
    const days = Math.floor(age / 24);
    const since = days >= 1 ? `${days} day${days === 1 ? "" : "s"}` : `${Math.floor(age)} h`;
    return { state: "stale", ranAt: formatRanAt(p.ran_at), findings: `stale: no run for ${since}`, provisioner: p.provisioner || "–", held: p.held, invariants: p.invariants, terminal };
  }
  return { state: n === 0 ? "ok" : "finding", ranAt: formatRanAt(p.ran_at), findings: findingsText, provisioner: p.provisioner || "–", held: p.held, invariants: p.invariants, terminal };
}

async function readPosture(env: Env): Promise<Posture | null> {
  if (!env.STATUS) return null;
  try {
    return parsePosture(await env.STATUS.get(STATUS_KEY, { cacheTtl: KV_CACHE_SECONDS }));
  } catch {
    return null; // a KV outage is not a reason to break the page; the strip reads "no run recorded"
  }
}

function fillStatus(html: Response, d: ReturnType<typeof describe>, member: boolean): Response {
  const text = (value: string) => ({ element(el: Element) { el.setInnerContent(value); } });
  const show = { element(el: Element) { el.removeAttribute("hidden"); } };
  let rw = new HTMLRewriter()
    .on('[data-status="root"]', { element(el) { el.setAttribute("data-state", d.state); } })
    .on('[data-status="ran_at"]', text(d.ranAt))
    .on('[data-status="provisioner"]', text(d.provisioner));
  if (d.state !== "none") {
    rw = rw
      .on('[data-status="held-line"]', show)
      .on('[data-status="held"]', text(String(d.held)))
      .on('[data-status="invariants"]', text(String(d.invariants)))
      .on('[data-status="findings"]', { element(el) { el.removeAttribute("hidden"); el.setInnerContent(d.findings); } });
  }
  if (d.terminal) {
    const t = d.terminal;
    rw = rw
      // Shown only once a real run has replaced the kept example, so a page
      // served without one never claims to be live (the talk's run slide).
      .on('[data-status="live-note"]', show)
      .on('[data-status="terminal"]', { element(el) { el.setInnerContent(t.html, { html: true }); } })
      .on('[data-status="terminal-title"]', text(t.title))
      .on('[data-status="terminal-caption"]', text(t.caption));
  }
  if (member) {
    rw = rw.on('[data-member="cta"]', { element(el) { el.setAttribute("href", "/members/"); el.setInnerContent("Members"); } });
  }
  return rw.transform(html);
}

// One year, subdomains included, preload-eligible. Only ever sent over https
// on the canonical host, which is the only place the header means anything.
const HSTS = "max-age=31536000; includeSubDomains; preload";

function withHsts(res: Response): Response {
  const out = new Response(res.body, res);
  out.headers.set("Strict-Transport-Security", HSTS);
  return out;
}

const worker = {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const canonical = env.CANONICAL_HOST;
    const preview = url.hostname.endsWith(".workers.dev");
    if (canonical && !preview && (url.hostname !== canonical || url.protocol !== "https:")) {
      url.hostname = canonical;
      url.protocol = "https:";
      url.port = "";
      return Response.redirect(url.toString(), 301);
    }
    const gated = await gate(request, env, url);
    if (gated) return canonical && !preview ? withHsts(gated) : gated;
    const asset = await env.ASSETS.fetch(request);
    // The social card is written by the static export with no extension
    // (/opengraph-image), so the asset store cannot infer its type. Crawlers
    // want image/png and some refuse an octet-stream.
    if (url.pathname === "/opengraph-image") {
      const png = new Response(asset.body, asset);
      png.headers.set("content-type", "image/png");
      return canonical && !preview ? withHsts(png) : png;
    }
    let res = asset;
    const contentType = asset.headers.get("content-type") ?? "";
    if (canonical && !preview) countView(env, viewOf(request, url, asset.status, contentType, canonical));
    if (contentType.includes("text/html")) {
      const member = await isSignedInMember(request, env);
      res = fillStatus(asset, describe(await readPosture(env), new Date()), member);
      // The header now depends on who is asking: no shared cache may keep it.
      if (member) {
        res = new Response(res.body, res);
        res.headers.set("cache-control", "private, no-store");
        res.headers.set("vary", "cookie");
      }
    }
    return canonical && !preview ? withHsts(res) : res;
  },
};

export default worker;
