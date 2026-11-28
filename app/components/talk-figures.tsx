// Figures for the Kubernetes security talk, drawn with the house kit (fig.ts).
// Each label is a fact the slide or its decision record states; nothing names
// a machine or an address. Built at export time and inlined, no client script.

import { Svg } from "./fig";
import { PostureAnswers, PostureVantage } from "./figures";
import type { FigureId } from "@/content/talks/k8s-security-controls";

function Figure({ s, caption }: { s: Svg; caption: string }) {
  return (
    <figure className="fig">
      <div className="fig-scroll" dangerouslySetInnerHTML={{ __html: s.svg() }} />
      <figcaption>{caption}</figcaption>
    </figure>
  );
}

function ShipsOpen() {
  const s = new Svg("tk-open", 900, 270, "Three defaults a new cluster starts with",
    "Admission accepts any pod spec without a Pod Security label; the network lets every pod reach every pod; the first kubeconfig is often in system:masters, which RBAC never consults.");
  ([[20, "ADMISSION", "Any pod spec", "no Pod Security label: a privileged pod is admitted"],
    [320, "NETWORK", "Every pod to every pod", "no NetworkPolicy: all ingress and all egress allowed"],
    [620, "IDENTITY", "system:masters", "RBAC is never consulted, and the certificate cannot be revoked"]] as const)
    .forEach(([x, tag, t, sub]) => {
      s.box(x, 50, 260, 190, t, sub, "bad", tag);
      s.mark(x + 238, 72, false);
    });
  return <Figure s={s} caption="Each is a default chosen so a new cluster works on the first try. Each is one control away from closed." />;
}

function PsaOwners() {
  const s = new Svg("tk-owners", 900, 400, "Two owners for one Namespace",
    "One Kustomization applies the Namespace bare, another applies it with Pod Security labels. Each reconcile undoes the other, and both report Ready=True. The fix: one object, one owner.");
  s.box(20, 50, 230, 110, "Kustomization A", "declares the Namespace bare", "neutral", "OWNER ONE");
  s.box(650, 50, 230, 110, "Kustomization B", "adds the Pod Security labels", "neutral", "OWNER TWO");
  s.box(345, 50, 210, 110, "The Namespace", "labels: whichever reconciled last", "bad", "ONE OBJECT");
  s.arrow([[250, 105], [345, 105]], "bad", "strips", -10);
  s.arrow([[650, 105], [555, 105]], "core", "adds", -10);
  s.box(20, 200, 230, 64, "Ready=True", "", "ok");
  s.box(650, 200, 230, 64, "Ready=True", "", "ok");
  s.mark(232, 214, true);
  s.mark(862, 214, true);
  s.box(20, 300, 860, 80, "One object, one owner", "labels live in the file that declares the Namespace; an admission policy denies a namespace with no enforce label", "ok", "THE FIX");
  return <Figure s={s} caption="Both status lights stay green while enforcement depends on which reconcile ran last." />;
}

function EgressDelay() {
  const s = new Svg("tk-egress", 900, 350, "The egress failure is scheduled, not immediate",
    "A policy applied at T0 leaves established connections alive, so every check passes. Days later the pod restarts, and its new connection to the API server is refused.");
  s.box(30, 40, 260, 100, "Policy applied", "DNS and HTTPS allowed, the API server not", "core", "T0");
  s.box(610, 40, 260, 100, "The pod restarts", "a node drain, an upgrade, anything", "neutral", "T + DAYS");
  s.arrow([[160, 190], [600, 190]], "ok", "the open connection survives the policy", -12);
  s.mark(620, 190, false);
  s.box(30, 240, 260, 90, "Every check passes", "the workload keeps running", "ok");
  s.box(610, 240, 260, 90, "New connection refused", "nothing links it back to T0", "bad");
  s.arrow([[740, 140], [740, 172]], "dim");
  s.arrow([[740, 208], [740, 240]], "bad");
  return <Figure s={s} caption="Test a NetworkPolicy from a fresh pod. A running one proves only that its old connections are still open." />;
}

function AuthzBypass() {
  const s = new Svg("tk-authz", 900, 400, "system:masters goes around RBAC",
    "A request is authenticated, then authorized by RBAC, then acted on. A certificate in system:masters skips the RBAC step entirely. A named identity goes through it, read-only by default, with write access as an expiring grant that an in-cluster reaper removes.");
  s.zone(225, 20, 665, 360, "core", "THE API SERVER");
  s.box(20, 150, 180, 100, "A request", "a client certificate", "neutral");
  s.box(250, 150, 150, 100, "Authenticate", "who is this?", "neutral");
  s.box(460, 150, 140, 100, "RBAC", "may they do this?", "auth");
  s.box(690, 150, 180, 100, "The action", "", "core");
  s.arrow([[200, 200], [250, 200]], "neutral");
  s.arrow([[400, 200], [460, 200]], "neutral");
  s.arrow([[600, 200], [690, 200]], "ok", "named", -10);
  s.arrow([[430, 150], [430, 80], [780, 80], [780, 150]], "bad", "system:masters: RBAC never asked", -10);
  s.box(450, 290, 160, 72, "Write grant", "expires on its own", "auth");
  s.box(690, 290, 180, 72, "Reaper", "in the cluster, every 2 min", "core");
  s.arrow([[690, 326], [610, 326]], "core", "removes", -10);
  s.arrow([[530, 290], [530, 250]], "auth");
  return <Figure s={s} caption="Read-only is permanent. Write access is a grant with an end time, and the end time is enforced inside the cluster." />;
}

function AdmissionPipeline() {
  const s = new Svg("tk-admission", 900, 390, "Where admission policy runs",
    "A write is authenticated, authorized, mutated, validated and persisted. ValidatingAdmissionPolicy runs inside the API server. A webhook is a call out to a separate service, and with failurePolicy Ignore an unanswered call skips the check.");
  s.zone(10, 30, 880, 190, "core", "INSIDE THE API SERVER");
  ([["Authenticate", ""], ["Authorize", ""], ["Mutate", "defaults and injected fields"], ["Validate", "VAP and CEL, in process"], ["Persist", "to etcd"]] as const)
    .forEach(([t, sub], i) => {
      const x = 30 + i * 172;
      s.box(x, 80, 150, 110, t, sub, i === 3 ? "ok" : "neutral");
      if (i < 4) s.arrow([[x + 150, 135], [x + 172, 135]], "core");
    });
  s.box(250, 270, 260, 90, "A webhook engine", "a separate service the API server must reach", "neutral", "OUTSIDE");
  s.arrow([[375, 190], [375, 270]], "neutral");
  s.text(387, 236, "call out", "t-edge", "start");
  s.arrow([[510, 315], [721, 315], [721, 190]], "bad", "Ignore: no answer, no check", -10);
  return <Figure s={s} caption="In process, the policy has nothing to be unreachable. Out of process, Ignore turns an outage into an absent policy." />;
}

function SecretsPath() {
  const s = new Svg("tk-secrets", 900, 380, "Where a Secret travels",
    "From the manager to a Secret, into etcd, into a snapshot and offsite. Before: plaintext from etcd onward, every night. After: sealed from etcd onward.");
  const lanes = [
    [20, "BEFORE", "bad", ["the source", "base64 is not encryption", "plaintext", "plaintext", "plaintext, nightly"]],
    [205, "AFTER", "ok", ["the source", "synced by the operator", "sealed: secretbox", "sealed", "sealed"]],
  ] as const;
  const names = ["Manager", "Secret", "etcd", "Snapshot", "Offsite"];
  for (const [y, label, k, subs] of lanes) {
    s.zone(10, y, 880, 160, k, label);
    names.forEach((t, i) => {
      const x = 24 + i * 176;
      s.box(x, y + 38, 156, 100, t, subs[i], i < 2 ? "neutral" : k);
      if (i < names.length - 1) s.arrow([[x + 156, y + 88], [x + 176, y + 88]], i < 1 ? "neutral" : k);
    });
  }
  return <Figure s={s} caption="The backup that works is the one that carries every Secret offsite. Seal them before it runs." />;
}

function TwoSigners() {
  const s = new Svg("tk-signers", 900, 380, "Two signers, one registry",
    "The publish workflow and an attacker's workflow both produce valid Sigstore signatures. With the subject pinned, only the publish workflow is accepted. With provider cosign alone, both are.");
  s.box(20, 40, 240, 110, "The publish workflow", "the one identity the cluster pins", "core");
  s.box(20, 230, 240, 110, "Anyone's workflow", "a valid Sigstore certificate of their own", "bad");
  s.box(330, 135, 200, 110, "Registry", "two artifacts, both signed", "neutral");
  s.arrow([[260, 95], [295, 95], [295, 170], [330, 170]], "core");
  s.arrow([[260, 285], [295, 285], [295, 210], [330, 210]], "bad");
  s.box(600, 40, 280, 110, "Subject pinned", "only the publish workflow is accepted", "ok");
  s.box(600, 230, 280, 110, "provider: cosign alone", "any valid signature is accepted", "bad");
  s.arrow([[530, 170], [565, 170], [565, 95], [600, 95]], "ok");
  s.arrow([[530, 210], [565, 210], [565, 285], [600, 285]], "bad");
  s.mark(862, 58, true);
  s.mark(862, 248, false);
  return <Figure s={s} caption="A valid signature proves someone signed it. Only the identity pin says who." />;
}

const FIGURES: Record<FigureId, () => React.ReactElement> = {
  "ships-open": ShipsOpen,
  "psa-owners": PsaOwners,
  "egress-delay": EgressDelay,
  "authz-bypass": AuthzBypass,
  "admission-pipeline": AdmissionPipeline,
  "secrets-path": SecretsPath,
  "two-signers": TwoSigners,
  "posture-vantage": PostureVantage,
  "posture-answers": PostureAnswers,
};

export function TalkFigure({ id }: { id: FigureId }) {
  const F = FIGURES[id];
  return <F />;
}
