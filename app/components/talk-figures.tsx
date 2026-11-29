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
  const s = new Svg("tk-open", 900, 430, "Upstream Kubernetes ships a core and few opinions",
    "Upstream ships the API server, scheduler, controllers and kubelet. Networking, storage, ingress, load balancing, secrets and policy engines are choices, made by you or by your distribution. Until you change them, the security defaults are open.");
  s.zone(10, 20, 250, 390, "core", "UPSTREAM SHIPS");
  (["API server", "Scheduler", "Controllers", "kubelet"] as const).forEach((t, i) => s.box(30, 55 + i * 86, 210, 70, t, "", "core"));
  s.zone(280, 20, 610, 220, "neutral", "YOU, OR YOUR DISTRIBUTION, CHOOSE");
  ([["CNI", "pod networking, and whether NetworkPolicy is enforced"], ["CSI", "storage"], ["Ingress", "traffic in"],
    ["Load balancer", "on bare metal, nothing answers by default"], ["Secrets", "where they live"], ["Policy engine", "admission beyond the built-ins"]] as const)
    .forEach(([t, sub], i) => s.box(296 + (i % 3) * 197, 52 + Math.floor(i / 3) * 92, 182, 80, t, sub, "neutral"));
  s.zone(280, 260, 610, 150, "bad", "SO SECURITY IS LARGELY LEFT TO YOU");
  ([["Any pod spec", "no Pod Security label"], ["Every pod to every pod", "no NetworkPolicy"], ["system:masters", "RBAC never consulted"]] as const)
    .forEach(([t, sub], i) => s.box(296 + i * 197, 295, 182, 95, t, sub, "bad"));
  return <Figure s={s} caption="Few opinions is why it runs anywhere, and why most security controls start off. Each one is yours to turn on." />;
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

function ConfiguredOn() {
  const s = new Svg("tk-on", 900, 400, "Four places a control can be, and the trap between each",
    "A control is in git, then in the cluster, then in force, then still in force tomorrow. It can be reconciled away, never enforced, or stop later, while the earlier stages still look correct. Review sees git, kubectl sees the cluster; only a test or a scheduled check sees the last two.");
  const stages = [
    ["In git", "the manifest is correct", "ok", "CONFIGURED"],
    ["In the cluster", "the object exists, status Ready", "ok", "APPLIED"],
    ["In force", "the component acts on it", "core", "ENFORCED"],
    ["Tomorrow", "nothing has undone it since", "core", "STILL ON"],
  ] as const;
  const traps = [
    ["Seen in review", "the only stage most changes are checked at", "dim"],
    ["Reconciled away", "a second owner, a hand edit, a pruned file", "bad"],
    ["Never enforced", "fails open, a CNI without policy, a config never re-read", "bad"],
    ["Stopped since", "an image gone, a reaper down, a pod restarted", "bad"],
  ] as const;
  const seen = ["git diff, CI", "kubectl get", "a test that tries a violation", "a scheduled check"];
  stages.forEach(([t, sub, k, tag], i) => {
    const x = 20 + i * 222;
    s.box(x, 40, 196, 100, t, sub, k, tag);
    if (i < 3) s.arrow([[x + 196, 90], [x + 222, 90]], "core");
    const [tt, ts, tk] = traps[i];
    s.box(x, 190, 196, 100, tt, ts, tk);
    if (i > 0) s.arrow([[x + 98, 140], [x + 98, 190]], "bad");
    s.text(x + 98, 330, "seen by", "t-tag");
    s.text(x + 98, 352, seen[i], "t-mono");
  });
  return <Figure s={s} caption="Most checks stop at the second box. Every trap in this talk lives in the gaps after it." />;
}

function ControlPath() {
  const s = new Svg("tk-path", 1080, 300, "Six controls along one path, from a commit to a running pod",
    "Top band: the path a change takes, from a commit to a signed artifact, through the API server and admission, to a running pod. Bottom band: the control that guards each step. Signed deployments guard the artifact; no standing cluster-admin guards the API server; Pod Security Admission and admission that fails closed guard admission; default-deny NetworkPolicy and sealed secrets guard the running pod. The commit has no control yet: it is only a proposal.");
  s.zone(6, 6, 1068, 124, "dim", "THE PATH A CHANGE TAKES");
  s.zone(6, 148, 1068, 146, "core");
  s.text(20, 170, "GUARDED BY", "t-tag", "start");
  // Six control slots; a step spans as many slots as it has controls.
  const slot = 136, gap = 12, step = 22;
  const stages: [string, string, string[][]][] = [
    ["A commit", "reviewed, in git", []],
    ["Signed artifact", "built by one workflow", [["Signed deployments", "what the cluster will run"]]],
    ["API server", "authenticate, authorize", [["No standing cluster-admin", "who may change it"]]],
    ["Admission", "mutate, then validate", [["Pod Security Admission", "what a pod may ask for"], ["Admission that fails closed", "what Pod Security misses"]]],
    ["A running pod", "its network, its secrets", [["Default-deny, both ways", "who it may talk to"], ["Secrets, sealed at rest", "what it reads and stores"]]],
  ];
  let x = 20;
  stages.forEach(([t, sub, controls], i) => {
    const w = controls.length ? controls.length * slot + (controls.length - 1) * gap : 120;
    s.box(x, 36, w, 82, t, sub, "neutral");
    if (i < stages.length - 1) s.arrow([[x + w, 77], [x + w + step, 77]], "neutral");
    if (!controls.length) s.lines(x + w / 2, 224, ["nothing yet:", "a commit is", "only a proposal"], "t-sub", "middle", 16);
    controls.forEach(([ct, csub], j) => {
      const cx = x + j * (slot + gap);
      s.box(cx, 182, slot, 100, ct, csub, "core");
      const mid = x + w / 2, top = cx + slot / 2;
      s.arrow(controls.length === 1 ? [[mid, 118], [top, 182]] : [[mid, 118], [mid, 150], [top, 150], [top, 182]], "dim");
    });
    x += w + step;
  });
  return <Figure s={s} caption="Top: the steps a change passes through. Bottom: the control that guards each step." />;
}

const FIGURES: Record<FigureId, () => React.ReactElement> = {
  "ships-open": ShipsOpen,
  "configured-on": ConfiguredOn,
  "control-path": ControlPath,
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
