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

function PsaDefault() {
  const s = new Svg("tk-psa-default", 900, 350, "The namespaces nobody in your repository declared",
    "Namespaces declared in your repository carry their Pod Security label, so review passes. Namespaces the platform creates for itself carry none. Without a cluster default they are judged privileged; with a restricted default they are judged restricted.");
  s.zone(10, 20, 270, 320, "ok", "DECLARED IN YOUR REPOSITORY");
  s.box(26, 54, 238, 80, "Your applications", "label: restricted", "ok");
  s.box(26, 148, 238, 80, "Vendored components", "label: baseline", "neutral");
  s.box(26, 242, 238, 84, "Review passes", "every file has its label", "ok");
  s.mark(246, 258, true);
  s.zone(300, 20, 270, 320, "dim", "CREATED BY THE PLATFORM");
  ([["The distribution's own", "e.g. k0s-autopilot"], ["The GitOps operator's", "e.g. flux-system"], ["An add-on's", "whatever it creates"]] as const)
    .forEach(([t, sub], i) => s.box(316, 54 + i * 94, 238, 80, t, sub + ": no label", "neutral"));
  s.box(630, 54, 260, 116, "Judged privileged", "the upstream default", "bad", "NO CLUSTER DEFAULT");
  s.box(630, 214, 260, 116, "Judged restricted", "the API server's PodSecurityConfiguration", "ok", "RESTRICTED BY DEFAULT");
  s.arrow([[570, 190], [600, 190], [600, 112], [630, 112]], "bad");
  s.arrow([[570, 190], [600, 190], [600, 272], [630, 272]], "ok");
  return <Figure s={s} caption="Review reads the left column. The outcome on the right is decided by the middle one, which no file in your repository declares." />;
}

function NetpolTemplate() {
  const s = new Svg("tk-netpol-template", 900, 330, "The default-deny ships with its namespace",
    "A folder in Git declares a Namespace and includes the default-deny component. CI renders every layer and refuses any namespace without a rule-free deny, before anything is signed. Only what passed is signed, so the cluster receives each Namespace and its deny together. A nightly check covers namespaces made outside Git.");
  s.box(10, 40, 190, 110, "A namespace folder", "the Namespace, plus the default-deny component", "net", "IN GIT");
  s.box(250, 40, 190, 110, "Render in CI", "every layer the cluster applies", "core", "BEFORE SIGNING");
  s.box(490, 40, 170, 110, "Signed artifact", "only what passed", "auth");
  s.box(710, 40, 180, 110, "The cluster", "Namespace and deny arrive together", "ok");
  s.arrow([[200, 95], [250, 95]], "neutral");
  s.arrow([[440, 95], [490, 95]], "ok");
  s.arrow([[660, 95], [710, 95]], "ok");
  s.box(250, 210, 190, 100, "Refused", "no rule-free deny: CI names the namespace", "bad");
  s.arrow([[345, 150], [345, 210]], "bad");
  s.box(710, 210, 180, 100, "Nightly check", "namespaces made outside Git", "dim", "BACKSTOP");
  s.arrow([[800, 210], [800, 150]], "dim");
  return <Figure s={s} caption="The deny is part of creating the namespace. A namespace without one fails the render, so it never reaches what the cluster pulls." />;
}

function NetpolAllow() {
  const s = new Svg("tk-netpol-allow", 900, 380, "Allows sit beside the deny, one per path",
    "A namespace holds the default-deny from the shared component and, beside it, one allow per path. Traffic in arrives from the ingress controller's namespace. Inside, a connection needs egress at the sender and ingress at the receiver. Outside the cluster, DNS is allowed on port 53 and public addresses by range, with the private ranges excepted. A team asks for a new allow through a reviewed change.");
  s.zone(260, 20, 400, 345, "core", "YOUR NAMESPACE");
  s.box(20, 60, 200, 90, "Ingress controller", "allowed by namespaceSelector", "net");
  s.box(285, 60, 140, 90, "web", "app: web", "neutral");
  s.box(500, 60, 140, 90, "db", "app: db", "neutral");
  s.arrow([[220, 105], [285, 105]], "ok");
  s.arrow([[425, 105], [500, 105]], "ok", "both ends", -10);
  s.box(285, 250, 160, 100, "The allows", "one per path, in the app's folder", "ok");
  s.box(480, 250, 160, 100, "default-deny", "from the component, never edited", "dim");
  s.box(20, 250, 200, 100, "A reviewed change", "adds an allow; review asks how narrow", "auth", "HOW A TEAM ASKS");
  s.arrow([[220, 300], [285, 300]], "neutral");
  s.box(710, 40, 180, 80, "Cluster DNS", "port 53, every pod", "ok");
  s.box(710, 160, 180, 80, "Outside services", "ipBlock: public addresses", "ok");
  s.box(710, 280, 180, 80, "Your internal network", "private ranges excepted", "bad");
  s.arrow([[660, 80], [710, 80]], "ok");
  s.arrow([[660, 200], [710, 200]], "ok");
  s.arrow([[660, 320], [710, 320]], "bad");
  s.mark(685, 320, false);
  return <Figure s={s} caption="Every arrow is an allow someone listed. Anything without one, including the internal network, stays denied." />;
}

function Deadman() {
  const s = new Svg("tk-deadman", 900, 360, "A dead-man's switch: silence is the alarm",
    "The check reports I ran at the end of every run, pass or fail. A separate system expects that report on a schedule. When it does not arrive in time, the separate system pages. A disabled timer, a host that is down and a run that hangs all produce the same silence, so all three page.");
  s.box(20, 50, 220, 120, "The check", "reports \"I ran\" at the end of every run, pass or fail", "core", "NIGHTLY");
  s.box(340, 50, 240, 120, "The switch", "expects a report every night, plus a grace period", "auth", "A SEPARATE SYSTEM");
  s.box(680, 50, 200, 120, "A phone", "paged when the report is late", "bad");
  s.arrow([[240, 110], [340, 110]], "ok", "I ran", -10);
  s.arrow([[580, 110], [680, 110]], "bad", "silence", -10, true);
  s.zone(20, 220, 560, 120, "dim", "EACH OF THESE IS SILENCE");
  ([["Timer disabled", "nothing runs"], ["Host down", "nothing can run"], ["Run hangs", "it never finishes"]] as const)
    .forEach(([t, sub], i) => s.box(36 + i * 182, 250, 166, 76, t, sub, "neutral"));
  s.arrow([[460, 220], [460, 170]], "dim");
  return <Figure s={s} caption="A failing check pages itself. A check that stopped running can only be noticed by something else expecting to hear from it." />;
}

function SaToken() {
  const s = new Svg("tk-sa-token", 900, 290, "Every pod gets a credential unless told not to",
    "By default a pod gets its ServiceAccount's token, so a compromised container can call the API with that ServiceAccount's rights. With automounting turned off on the default ServiceAccount and in the pod spec, there is no token in the pod, and a compromise stays in the container.");
  s.zone(10, 15, 880, 125, "bad", "BY DEFAULT");
  ([["A pod", "any workload", "neutral"], ["Token mounted", "the ServiceAccount's, in every container", "bad"],
    ["Container compromised", "a bug, a bad image", "neutral"], ["Calls the API", "with that ServiceAccount's rights", "bad"]] as const)
    .forEach(([t, sub, k], i) => {
      s.box(30 + i * 215, 40, 190, 80, t, sub, k);
      if (i > 0) s.arrow([[i * 215 + 5, 80], [30 + i * 215, 80]], i === 3 ? "bad" : "neutral");
    });
  s.zone(10, 155, 880, 125, "ok", "TURNED OFF IN TWO PLACES");
  ([["default ServiceAccount", "automounting off", "ok"], ["The pod spec", "automounting off", "ok"],
    ["No token in the pod", "nothing to steal", "ok"], ["Compromise stays put", "inside the container", "ok"]] as const)
    .forEach(([t, sub, k], i) => {
      s.box(30 + i * 215, 180, 190, 80, t, sub, k);
      if (i > 0) s.arrow([[i * 215 + 5, 220], [30 + i * 215, 220]], "ok");
    });
  return <Figure s={s} caption="Turn it off on the ServiceAccount too, so a workload added later that forgets is not handed a token." />;
}

function DefaultsFirst() {
  const s = new Svg("tk-defaults-first", 900, 330, "Mutating admission runs before validating admission",
    "A pod with no requests or limits reaches mutating admission first, where the LimitRange fills in the namespace defaults. Validating admission then checks that every container has limits, and the pod passes with a memory limit it never asked for.");
  s.box(20, 110, 170, 100, "A pod", "no requests or limits set", "neutral");
  s.zone(225, 30, 310, 280, "ok", "1  MUTATING ADMISSION");
  s.box(245, 110, 270, 100, "LimitRange", "fills in the namespace's default requests and limits", "ok");
  s.zone(565, 30, 325, 280, "auth", "2  VALIDATING ADMISSION");
  s.box(585, 60, 285, 100, "Every container has limits", "Deny where you own it; Warn and Audit in vendored", "auth");
  s.box(585, 210, 285, 80, "Admitted", "with a memory limit it never asked for", "ok");
  s.arrow([[190, 160], [245, 160]], "neutral");
  s.arrow([[515, 160], [550, 160], [550, 110], [585, 110]], "ok");
  s.arrow([[727, 160], [727, 210]], "ok");
  return <Figure s={s} caption="The defaults are filled in before the rule is checked, so the rule never sees a pod that only forgot its limits." />;
}

function AuditOrder() {
  const s = new Svg("tk-audit-order", 900, 430, "An audit policy: the first matching rule decides",
    "A request is compared with each rule in order, and the first rule that matches sets the level. Secrets, ConfigMaps and token reviews at Metadata. RBAC objects and certificate signing requests at RequestResponse. exec, attach and port-forward at RequestResponse. Control-plane reads and health checks at None. Every other write at RequestResponse.");
  s.box(20, 175, 170, 90, "A request", "compared top to bottom", "neutral");
  ([["Secrets, ConfigMaps, token reviews", "Metadata", "who and when; the body is the secret", "auth"],
    ["RBAC objects and CSRs", "RequestResponse", "how they got that access", "core"],
    ["exec, attach, port-forward", "RequestResponse", "code execution in the cluster", "core"],
    ["Control-plane reads, health checks", "None", "chatter that would bury the rest", "dim"],
    ["Every other write", "RequestResponse", "in full", "core"]] as const)
    .forEach(([rule, level, why, k], i) => {
      const y = 20 + i * 82;
      s.box(250, y, 340, 64, rule, "", "neutral", i === 0 ? "RULES, IN ORDER" : "");
      s.box(650, y, 230, 64, level, why, k, i === 0 ? "LEVEL" : "");
      s.arrow([[590, y + 32], [650, y + 32]], "ok", i === 0 ? "match" : undefined, -8);
      if (i < 4) s.arrow([[420, y + 64], [420, y + 82]], "dim");
    });
  s.arrow([[190, 220], [220, 220], [220, 52], [250, 52]], "neutral");
  return <Figure s={s} caption="Order is the policy. A broad rule above the Secret rule would log the Secret's value." />;
}

function NotifyPath() {
  const s = new Svg("tk-notify-path", 900, 320, "Two failures on the notification path that both exit 0",
    "The check hands its finding to a notifier, which posts it to a push service, which delivers it to a phone. curl without -f exits 0 on an HTTP error, and a typo in the topic delivers to nobody while still succeeding. Only reading the daily heartbeat back from the push service proves the whole path.");
  ([["The check", "found something", "core"], ["The notifier", "curl -fsS", "neutral"], ["Push service", "posts to a topic", "net"], ["A phone", "someone wakes up", "ok"]] as const)
    .forEach(([t, sub, k], i) => {
      const x = [20, 240, 480, 720][i];
      s.box(x, 40, i === 3 ? 160 : 190, 90, t, sub, k);
      if (i > 0) s.arrow([[[210, 430, 670][i - 1], 85], [x, 85]], "ok");
    });
  s.box(240, 200, 190, 90, "Without -f", "an HTTP error still exits 0", "bad", "FAILS SILENTLY");
  s.box(480, 200, 190, 90, "A typo in the topic", "delivered to nobody, exit 0", "bad", "FAILS SILENTLY");
  s.arrow([[335, 200], [335, 130]], "bad", "", -8, true);
  s.arrow([[575, 200], [575, 130]], "bad", "", -8, true);
  s.box(720, 200, 160, 90, "Read it back", "today's heartbeat arrived", "ok", "THE PROOF");
  s.arrow([[670, 110], [695, 110], [695, 245], [720, 245]], "ok");
  return <Figure s={s} caption="Both failures exit 0. Only a message read back from the far side proves the path works." />;
}

function AboutPath() {
  const s = new Svg("tk-about", 900, 360, "From application admin to Kubernetes platform technical lead",
    "Application admin, then infrastructure lead over application admins and DBAs, then DevOps engineer lead, now Kubernetes platform technical lead. Alongside: building Invariant Platform, teaching on the Exploring sites at bradpenney.io subdomains, and off the clock Lunenburg County Search and Rescue, trails and making things.");
  ([["Application admin", "learned on production fires", "STARTED", "neutral"],
    ["Infrastructure lead", "application admins and DBAs", "", "neutral"],
    ["DevOps engineer lead", "", "", "neutral"],
    ["Kubernetes platform technical lead", "", "NOW", "core"]] as const)
    .forEach(([t, sub, tag, kind], i) => {
      s.box(10 + i * 230, 30, 190, 120, t, sub, kind, tag);
      if (i > 0) s.arrow([[i * 230 - 30, 90], [10 + i * 230, 90]], "dim");
    });
  s.box(10, 200, 240, 130, "Invariant Platform", "a cluster that checks its own security posture nightly", "ok", "BUILDING");
  s.box(270, 200, 390, 130, "The Exploring sites", "a learning site per subject, for engineers who need something working", "net", "TEACHING");
  s.box(680, 200, 210, 130, "Off the clock", "Lunenburg County Search and Rescue, trails, and a maker", "dim", "AND");
  return <Figure s={s} caption="Invariant Platform, bottom left, is our sample platform in this talk." />;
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
  s.box(450, 290, 160, 72, "Just-in-time grant", "expires on its own", "auth");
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

function K8s101() {
  const s = new Svg("tk-k8s101", 1080, 470, "Kubernetes 101: the platform team's view",
    "Clients (kubectl, and Flux pulling signed config from a registry) talk only to the API server. The API server authenticates, authorizes with RBAC and runs admission, and stores every object, Secrets included, in etcd. The scheduler and controllers watch the API server. On each node the kubelet pulls images and starts the pods it is assigned; pods live in namespaces, and the CNI is the pod network that enforces NetworkPolicy. Tags mark where each of the six controls acts: 1, 3 and 4 at the API server, 2 in the CNI, 5 in etcd, 6 at Flux.");
  s.zone(230, 10, 840, 200, "core", "CONTROL PLANE");
  s.zone(230, 240, 840, 220, "dim", "EACH NODE");
  s.box(20, 85, 180, 90, "kubectl", "you, with a kubeconfig", "auth");
  s.box(20, 225, 180, 90, "Flux", "applies config from git", "neutral", "CONTROL 6");
  s.box(20, 360, 180, 90, "A registry", "images and signed config", "dim");
  s.box(250, 85, 290, 110, "API server", "the only door: authenticate, authorize (RBAC), then admission", "core", "CONTROLS 1, 3, 4");
  s.box(580, 85, 190, 110, "etcd", "every object, Secrets too", "core", "CONTROL 5");
  s.box(800, 85, 120, 110, "Scheduler", "picks a node", "neutral");
  s.box(940, 85, 115, 110, "Controllers", "make it so", "neutral");
  s.box(250, 310, 190, 115, "kubelet", "pulls images, starts the pods it is given", "neutral");
  s.zone(475, 275, 390, 170, "ok", "A NAMESPACE");
  s.box(495, 315, 165, 100, "Pod", "containers and a token", "ok");
  s.box(680, 315, 165, 100, "Pod", "reads a Secret", "ok");
  s.box(895, 310, 160, 115, "CNI", "the pod network; enforces NetworkPolicy", "net", "CONTROL 2");
  s.arrow([[200, 130], [250, 130]], "auth");
  s.arrow([[200, 270], [225, 270], [225, 175], [250, 175]], "neutral");
  s.arrow([[110, 360], [110, 315]], "dim");
  s.arrow([[540, 140], [580, 140]], "core");
  s.arrow([[860, 85], [860, 50], [470, 50], [470, 85]], "dim", "watch the API server", -7);
  s.arrow([[345, 195], [345, 310]], "neutral");
  s.text(357, 229, "assigns pods", "t-edge", "start");
  s.arrow([[200, 405], [250, 405]], "dim");
  s.arrow([[440, 365], [495, 365]], "neutral");
  s.arrow([[895, 365], [845, 365]], "net");
  return <Figure s={s} caption="Everything goes through the API server. The tags mark where each of the six controls acts." />;
}

function AppTeam() {
  const s = new Svg("tk-appteam", 1080, 470, "Kubernetes 101: the application team's view",
    "Top row, the application team's work: write the code in a repository they own, package it as a container image pushed to a registry, and declare how it runs in a Deployment and a Service. That declaration goes to the Kubernetes API, the contract between the two teams: hand over a manifest, get back a running app. Below the API is what the application team does not worry about: nodes and their upgrades, the network and DNS, storage and backups, certificates and ingress, and the security controls this talk covers.");
  s.zone(10, 10, 1060, 150, "ok", "THE APPLICATION TEAM");
  s.box(30, 50, 300, 90, "Write the code", "in a repository they own", "ok");
  s.box(380, 50, 300, 90, "Package it", "a container image, pushed to a registry", "ok");
  s.box(730, 50, 320, 90, "Declare how it runs", "a Deployment and a Service: image, replicas, ports", "ok");
  s.arrow([[330, 95], [380, 95]], "ok");
  s.arrow([[680, 95], [730, 95]], "ok");
  s.box(30, 200, 1020, 70, "The Kubernetes API", "the contract: hand over a manifest, get back a running app", "neutral");
  s.arrow([[890, 140], [890, 200]], "ok");
  s.zone(10, 300, 1060, 160, "dim", "WHAT THEY DON'T WORRY ABOUT");
  const items: [string, string][] = [
    ["Nodes", "machines, OS, upgrades"],
    ["The network", "pod network, DNS"],
    ["Storage", "volumes and backups"],
    ["The edge", "ingress, certificates"],
  ];
  items.forEach(([t, sub], i) => s.box(30 + i * 207, 345, 192, 95, t, sub, "dim"));
  s.box(858, 345, 192, 95, "Security controls", "the six in this talk", "core", "THIS TALK");
  s.arrow([[540, 270], [540, 300]], "dim");
  return <Figure s={s} caption="The application team owns the top row. Everything under the API is the platform's job, the six controls included." />;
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
  "k8s-101": K8s101,
  "app-team": AppTeam,
  "psa-default": PsaDefault,
  "netpol-template": NetpolTemplate,
  "netpol-allow": NetpolAllow,
  deadman: Deadman,
  "sa-token": SaToken,
  "defaults-first": DefaultsFirst,
  "audit-order": AuditOrder,
  "notify-path": NotifyPath,
  "about-path": AboutPath,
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
