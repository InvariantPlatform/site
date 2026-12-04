// The talk "Kubernetes Security Controls: What to Turn On, and How to Check
// It's Still On", as data. One entry per slide; the page composes them.
//
// Voice: a peer teaching peers. Each slide teaches a failure mode; where a real
// example helps, it is one or two sentences, never the point of the slide.
// No "then this happened" stories and no claims about the example cluster:
// each slide teaches, then points at the decision record with `more` ("Read
// more: ADR-xxx") for anyone who wants the full account. Every check command was run read-only against a live cluster
// before it went in. No live counts here: the closing run is filled in by the
// Worker. Inline `code` in any string is rendered as code; no other markup.

export type FigureId =
  | "ships-open"
  | "configured-on"
  | "control-path"
  | "k8s-101"
  | "app-team"
  | "psa-default"
  | "netpol-template"
  | "netpol-allow"
  | "deadman"
  | "sa-token"
  | "defaults-first"
  | "audit-order"
  | "notify-path"
  | "about-path"
  | "egress-delay"
  | "authz-bypass"
  | "admission-pipeline"
  | "secrets-path"
  | "two-signers"
  | "posture-vantage"
  | "posture-answers";

export type Check = { cmd: string; read: string };

/** One cell of the distribution table: what ships, and whether it is on. */
export type Cell = { v: string; s: "on" | "opt" | "off" };
export type Distro = { name: string; kind: string; cells: Cell[] };

const on = (v: string): Cell => ({ v, s: "on" });
const opt = (v: string): Cell => ({ v, s: "opt" });
const off = (v: string): Cell => ({ v, s: "off" });

export type Slide =
  | { kind: "title" }
  | {
      kind: "statement";
      eyebrow: string;
      title: string;
      body: string[];
      figure?: FigureId;
      rows?: { k: string; v: string }[];
      check?: Check;
      more?: string[];
      /** A worked example: beside the body, or under it when the slide has a figure. */
      code?: { lang: string; text: string; copy?: string; /** Shown above the box; an example has no copy button. */ example?: string; /** One box per blank-line-separated step. */ split?: boolean };
      /** Hostnames listed as links under the body. */
      sites?: string[];
      /** Profile links, shown as icons under the body ("Find me in the wild"). */
      links?: { kind: "github" | "linkedin" | "web"; href: string }[];
      /** "wide": the figure spans the slide and the body sits under it in columns. */
      layout?: "wide";
    }
  | { kind: "beats"; eyebrow: string; title: string; beats: { k: string; v: string }[] }
  | {
      kind: "control";
      n: number;
      name: string;
      stops: string;
      why?: string;
      turnOn: string[];
      code?: { lang: string; text: string; copy?: string; /** Shown above the box; an example has no copy button. */ example?: string; /** One box per blank-line-separated step. */ split?: boolean };
      figure?: FigureId;
      /** "wide": the figure spans the slide and the steps sit under it in columns. */
      layout?: "wide";
      more?: string[];
    }
  | {
      kind: "incident";
      n: number;
      name: string;
      mistake: string;
      story: string[];
      figure?: FigureId;
      check: Check;
      more?: string[];
    }
  | {
      kind: "distros";
      eyebrow: string;
      title: string;
      columns: string[];
      rows: Distro[];
      foot: string;
      more?: string[];
    }
  | { kind: "live"; eyebrow: string; title: string; body: string }
  | { kind: "checks"; eyebrow: string; title: string; checks: { name: string; cmd: string }[] }
  | {
      kind: "end";
      title: string;
      body: string[];
      /** Questions put to the room, to start a discussion rather than wait for one. */
      prompts?: string[];
      linkGroups: { heading: string; links: { label: string; href: string }[] }[];
    };

export const talk = {
  slug: "k8s-security-controls",
  title: "Kubernetes Security Controls",
  subtitle: "What to turn on, and how to check it's still on",
  speaker: "Brad Penney",
  example: "Examples are drawn from Invariant Platform, our sample platform.",
  // Given at DEFCON Halifax on 2026-12-03; streamed and kept on their channel.
  recording: { youtube: "2Bh-obaXh34", title: "Hardening Kubernetes, One Control at a Time", event: "DEFCON Halifax", date: "December 3, 2026", minutes: 66 },
  description:
    "Kubernetes ships open: no pod security, every pod can reach every other, and cluster-admin in one kubeconfig. Five controls that close those gaps, from Pod Security Admission and default-deny network policies to GitOps that pulls only signed artifacts, using a real hardened cluster as the example. For each: what it stops, how to enable it, the mistake that leaves it off while looking on, and one read-only command to check your own cluster.",
};

const CHECK = {
  psa: String.raw`# each namespace's Pod Security level: a blank gets the cluster default
kubectl get namespace -L pod-security.kubernetes.io/enforce`,
  netpol: String.raw`# namespaces with a default-deny: every pod, both directions, no rules
kubectl get networkpolicy -A -o json | jq -r '["NAMESPACE","DENIES"], (.items[] | select(.spec.podSelector=={} and (.spec.ingress//[]|length)==0 and (.spec.egress//[]|length)==0) | [.metadata.namespace, ((.spec.policyTypes // [])|join(","))]) | @tsv' | column -t`,
  admin: String.raw`# who you are: your groups should not include system:masters
kubectl auth whoami
# who holds cluster-admin: expect system:masters and your GitOps controllers, not you
kubectl get clusterrolebindings -o json | jq -r '.items[] | select(.roleRef.name=="cluster-admin") | .metadata.name + " -> " + ([.subjects[]? | .kind + ":" + .name] | join(","))'`,
  reaper: String.raw`# the reaper: its last success should be minutes old, not days
kubectl -n kube-system get cronjob jit-reaper -o custom-columns=NAME:.metadata.name,LAST-SCHEDULE:.status.lastScheduleTime,LAST-SUCCESS:.status.lastSuccessfulTime`,
  traefik: String.raw`# every allow that admits the ingress controller, and where it lets it in
kubectl get networkpolicy -A -o json | jq -r '["NAMESPACE","POLICY","PODS","PORTS"], (.items[] | select(any(.spec.ingress[]?.from[]?; .namespaceSelector.matchLabels["kubernetes.io/metadata.name"]=="traefik")) | [.metadata.namespace, .metadata.name, (.spec.podSelector.matchLabels // {} | to_entries | map("\(.key)=\(.value)") | join(",")), ([.spec.ingress[]?.ports[]?.port | tostring] | join(","))]) | @tsv' | column -t
# one of them in full: who it admits, to which pods, on which port
kubectl -n wanderer describe networkpolicy allow-traefik-to-web`,
  certexpiry: String.raw`# who you act as, and your groups
kubectl auth whoami
# when the certificate in your current context expires, in your local time
kubectl config view --raw --minify -o jsonpath='{.users[0].user.client-certificate-data}' | base64 -d | openssl x509 -noout -enddate | cut -d= -f2 | date -f -`,
  admission: String.raw`# admission policies: each should fail closed (Fail)
kubectl get validatingadmissionpolicies -o custom-columns=NAME:.metadata.name,FAILURE:.spec.failurePolicy
# what each binding does: only Deny refuses; Warn and Audit only report
kubectl get validatingadmissionpolicybindings -o custom-columns=NAME:.metadata.name,POLICY:.spec.policyName,ACTIONS:.spec.validationActions
# every webhook and what it does when it cannot answer: each should read Fail
kubectl get validatingwebhookconfigurations,mutatingwebhookconfigurations -o json | jq -r '.items[] | .metadata.name as $n | .webhooks[]? | "\(.failurePolicy // "Fail")  \($n) \(.name)"'`,
  hostnet: String.raw`# pods on the host network: no NetworkPolicy reaches them
kubectl get pods -A -o json | jq -r '.items[] | select(.spec.hostNetwork==true) | .metadata.namespace + "/" + .metadata.name'`,
  limits: String.raw`# namespaces with default requests and limits
kubectl get limitrange -A`,
  signed: String.raw`# what Flux verifies, whose signature it accepts, and whether the last pull verified
kubectl get ocirepositories -A -o json | jq -c '.items[] | {ns: .metadata.namespace, provider: .spec.verify.provider, identities: ((.spec.verify.matchOIDCIdentity // []) | length), key: .spec.verify.secretRef.name, verified: ([.status.conditions[]? | select(.type == "SourceVerified") | .status] | first)}'`,
};

export const slides: Slide[] = [
  {
    kind: "title",
  },  {
    kind: "statement",
    eyebrow: "About me",
    title: "Brad Penney",
    body: [
      "Kubernetes platform technical lead. I started as an application admin, then led infrastructure (application admins and DBAs) and a DevOps team. I learned it the way most of us do: because production was on fire, not because someone wrote a curriculum.",
      "I build Invariant Platform, a Kubernetes platform that checks its own security posture every night and publishes the result. In this talk it is our sample platform.",
      "I teach on the Exploring sites, one per subject at `<name>.bradpenney.io`:",
    ],
    figure: "about-path",
    sites: ["k8s", "gitops", "containers", "linux", "networking", "cs", "python", "tools"].map((n) => `${n}.bradpenney.io`),
    links: [
      { kind: "linkedin", href: "https://linkedin.com/in/bradpenney" },
      { kind: "github", href: "https://github.com/bradpenney" },
      { kind: "web", href: "https://bradpenney.io" },
      { kind: "web", href: "https://invariant-platform.io" },
    ],
  },

  {
    kind: "statement",
    eyebrow: "Kubernetes 101",
    title: "The application team's view",
    layout: "wide",
    figure: "app-team",
    body: [],
  },
  {
    kind: "statement",
    eyebrow: "Kubernetes 101",
    title: "The platform team's view",
    layout: "wide",
    figure: "k8s-101",
    body: [],
  },
  {
    kind: "statement",
    eyebrow: "Where a cluster starts",
    title: "Kubernetes is build your own adventure",
    body: [
      "Upstream Kubernetes is an API server, a scheduler, controllers and a kubelet. Pod networking (a CNI), storage (a CSI driver), ingress, a load balancer on bare metal, where secrets live: all of that is yours to choose.",
      "A distribution makes some of those choices for you. The upstream project makes very few, and security is no exception: most controls are off, or left for you to add, so that a new cluster works on the first try.",
      "Out of the box, then, a cluster admits a privileged pod, lets every pod reach every other, and often hands you a `system:masters` kubeconfig. The rest of this talk is the controls you add.",
    ],
    figure: "ships-open",
  },
  // Each cell traced to the vendor's own docs, November 2026. Defaults for a
  // new cluster made the documented default way (EKS and GKE Standard mode,
  // AKS Standard tier). k0s row: ADR-066 (no encryption, no audit), ADR-056
  // (kube-router enforces NetworkPolicy), ADR-059 (system:masters admin cert).
  {
    kind: "distros",
    eyebrow: "The adventures others chose",
    title: "What each distribution decides for you",
    columns: ["Pod network", "Storage", "Ingress", "Pod security", "Secrets at rest", "Audit log", "First admin"],
    rows: [
      {
        name: "Upstream",
        kind: "kubeadm",
        cells: [off("None: bring a CNI"), off("None"), off("None"), off("Privileged"), off("Plaintext in etcd"), off("Off"), opt("Admin cert, plus a `system:masters` super-admin")],
      },
      {
        name: "EKS",
        kind: "AWS",
        cells: [opt("VPC CNI; policy off until enabled"), opt("EBS CSI is an add-on"), opt("Load balancer controller add-on"), off("Privileged"), on("Envelope-encrypted, AWS-owned key"), opt("Off; opt in to CloudWatch"), on("Creator's IAM identity")],
      },
      {
        name: "AKS",
        kind: "Azure",
        cells: [opt("Azure CNI Overlay; policy engine opt-in"), on("Azure Disk and Files CSI"), opt("App routing add-on"), off("Privileged"), opt("Platform-encrypted; KMS opt-in"), opt("Off; diagnostic settings"), off("Local admin cert, on by default")],
      },
      {
        name: "GKE",
        kind: "Google",
        cells: [opt("Dataplane V2 opt-in (on in Autopilot)"), on("Compute Engine PD CSI, on by default"), on("GKE Ingress and Gateway"), off("Privileged"), opt("Google-encrypted; KMS layer opt-in"), on("Admin Activity, always on"), on("Google IAM identity")],
      },
      {
        name: "OpenShift",
        kind: "Red Hat",
        cells: [on("OVN-Kubernetes, enforces policy"), on("Platform CSI driver"), on("HAProxy router"), on("`restricted-v2` SCC"), opt("Off; `aesgcm` opt-in"), on("On, metadata level"), off("`kubeadmin` and an installer cert")],
      },
      {
        name: "RKE2",
        kind: "SUSE",
        cells: [on("Canal, enforces policy"), off("None"), on("Traefik"), opt("Privileged; restricted with the CIS profile"), on("Encrypted, `aescbc`"), opt("Wired; default policy logs nothing"), off("`system:masters` cert")],
      },
      {
        name: "k3s",
        kind: "SUSE",
        cells: [on("Flannel, kube-router enforces policy"), on("local-path, on the node's disk"), on("Traefik and ServiceLB"), off("Privileged"), opt("Off; `--secrets-encryption`"), off("Off"), off("`system:masters` cert")],
      },
      {
        name: "k0s",
        kind: "Mirantis",
        cells: [on("kube-router, enforces policy"), off("None"), off("None"), off("Privileged"), off("Plaintext in etcd"), off("Off"), off("`system:masters` cert")],
      },
      {
        name: "Talos",
        kind: "Sidero",
        cells: [opt("Flannel; policy not enforced"), off("None"), off("None"), on("`baseline` enforced"), on("Encrypted, `secretbox`"), on("On, metadata level"), off("`system:masters` cert from `talosctl`")],
      },
    ],
    foot: "Defaults for a new cluster made the documented way (GKE in Standard mode), November 2026. Every column moves between versions: check yours.",
    more: ["ADR-066"],
  },
  {
    kind: "statement",
    eyebrow: "The thread through all five",
    title: "Configured is not the same as on",
    body: [
      "A control can be correct in git, present in the cluster with every status green, and still not be doing anything.",
      "There are four places to look: the manifest, the object, whether the component acts on it, and whether it still does tomorrow. Review and CI see the first. `kubectl get` sees the second. Most checks stop there.",
      "Each section follows the same shape: what the control stops, how to turn it on, the trap that leaves it off while it looks on, and one read-only command to check yours.",
    ],
    figure: "configured-on",
  },
  {
    kind: "statement",
    eyebrow: "The hour",
    title: "Five controls along one path",
    layout: "wide",
    figure: "control-path",
    body: [
      "Follow one change from a commit to a running pod. Each control guards one step of that path, and each step is somewhere an attacker or an accident can enter.",
      "Signed artifacts decide what may come in. Identity decides who may change the cluster. Admission decides what a pod may ask for. The network decides what a running pod can reach.",
      "Starting from nothing, Pod Security and default-deny are the cheapest two: built in, or one manifest per namespace. GitOps with signing usually comes last because the pipeline has to change, though it guards the widest door.",
    ],
  },

  // 1. No standing cluster-admin. ref: ADR-059, ADR-065, ADR-071, ADR-136, ADR-068, bug-244
  {
    kind: "control",
    n: 1,
    name: "No standing cluster-admin",
    stops: "One stolen kubeconfig as the cluster's security boundary, and admin access that outlives its job.",
    why: "`system:masters` is hardcoded into the authorizer. RBAC is never consulted, no binding can constrain it, and a client certificate cannot be revoked short of rotating the cluster CA.",
    turnOn: [
      "A named identity per person: OIDC from your identity provider, or short-lived certificates from the CSR API where there is none.",
      "A permanent read-only binding, Secrets excluded.",
      "Just-in-time access for writes: a person asks, says why, and gets a scoped operator role, not cluster-admin, for a fixed window.",
      "The expiry lives in the credential, so the API server enforces it.",
      "`system:masters` kept for break-glass, off the daily path.",
    ],
    figure: "authz-bypass",
    more: ["ADR-065", "ADR-136"],
  },
  {
    kind: "statement",
    eyebrow: "Control 1 of 5 · how",
    title: "Two places to put the expiry: the credential, or the binding",
    body: [
      "A grant ends either because its credential expires or because something deletes its binding. Each fails differently, so pick the failure you can live with. We recommend the credential: it ends even if nothing is running.",
      "Bind a group to the scoped admin role once. Each grant is then a client certificate in that group, requested through the CSR API with `expirationSeconds`. When it expires, the API server refuses it.",
    ],
    code: {
      lang: "yaml",
      example: "Example only: the shape of the design, not meant to be run",
      text: `# once: the scoped role, bound to a group, not a person
kind: ClusterRoleBinding
apiVersion: rbac.authorization.k8s.io/v1
metadata: { name: jit-admins }
roleRef:
  apiGroup: rbac.authorization.k8s.io
  kind: ClusterRole
  name: platform-admin
subjects:
- apiGroup: rbac.authorization.k8s.io
  kind: Group
  name: jit-admins
---
# each grant: a certificate in that group, valid for one hour
kind: CertificateSigningRequest
apiVersion: certificates.k8s.io/v1
metadata: { name: jit-brad }
spec:
  request: <base64 CSR, subject CN=brad, O=jit-admins>
  signerName: kubernetes.io/kube-apiserver-client
  expirationSeconds: 3600
  usages: [client auth]`,
    },
    // ref: ADR-065 (binding + reaper design), ADR-214. Verified on the
    // sample platform: a CSR with expirationSeconds: 600 was issued valid for
    // exactly 600 s (notBefore backdated 5 min), authenticated, and was refused
    // after expiry with nothing running.
    more: ["ADR-065"],
  },
  {
    kind: "incident",
    n: 1,
    name: "No standing cluster-admin",
    mistake: "A short-lived credential is only short if something refuses a long one.",
    story: [
      "`expirationSeconds` is a request. Leave it out and the signer uses its own maximum, a year by default, and a certificate cannot be revoked.",
      "An approver that signs whatever arrives mints admin certificates that outlive their reason. Refuse a long one before it is signed, with a `ValidatingAdmissionPolicy` on `CertificateSigningRequests` (control 2).",
      "Ours: admin grants at most 8 hours, any client certificate at most 90 days. In production, consider 4 hours for both.",
    ],
    // ref: ADR-214 (certificate grants; the tool refuses a certificate that
    // outlives its window). Upstream default --cluster-signing-duration 8760h.
    check: {
      cmd: CHECK.certexpiry,
      read: "An admin grant should end in hours, not months. On macOS, use `gdate` from coreutils.",
    },
    more: ["ADR-065"],
  },
  {
    kind: "statement",
    eyebrow: "Control 1 of 5 · the other way",
    title: "If the grant is a binding, reap it, and watch the reaper",
    body: [
      "A binding has no expiry, so put one in an annotation and have an in-cluster job delete expired grants, and any with no expiry. A `ValidatingAdmissionPolicy` can refuse a binding with no expiry; it cannot remove one later.",
      "That reaper fails open. When its image vanished, its pods sat in `ImagePullBackOff` while the CronJob still showed as scheduled, and grants stopped expiring.",
      "Watch its last success, not its schedule. Invariant Platform also checks its work once a day: a backup for the backup.",
    ],
    // ref: ADR-065 (bitnami/kubectl image removed; expired grant stayed active)
    check: {
      cmd: CHECK.reaper,
      read: "Use your own reaper's name and namespace.",
    },
    more: ["ADR-065"],
  },

  // 2. Your own admission rules. ref: ADR-058, ADR-068, ADR-139, ADR-145, ADR-148
  {
    kind: "control",
    n: 2,
    name: "Your own admission rules",
    stops: "Requests your platform should never accept, judged inside the API server: a container with no memory limit, an image tag that can move, a namespace with no Pod Security label.",
    turnOn: [
      "`ValidatingAdmissionPolicy` with CEL runs inside the API server. There is no webhook to deploy, keep alive, or lose.",
      "`failurePolicy: Fail`, and `Deny` by default. Only a named list of vendored namespaces gets `Warn` and `Audit`, so an upstream bump is not blocked, and a namespace nobody listed is enforced.",
      "Roll out as warn, then deny. A policy that breaks the platform on its first day gets disabled.",
    ],
    figure: "admission-pipeline",
    layout: "wide",
    more: ["ADR-058", "ADR-068"],
  },
  {
    kind: "incident",
    n: 2,
    name: "Your own admission rules",
    mistake: "`failurePolicy: Ignore`.",
    story: [
      "With `Ignore`, a policy that errors or a webhook that times out is skipped, and the request goes through. A policy that fails open can be absent without a symptom.",
      "A mutating policy is the easy case to miss: if it was meant to add a spread constraint and never fires, the pods still schedule, just not where you intended.",
      "What catches this is checking the outcome the policy exists for, such as where the replicas run, rather than checking that the policy exists.",
    ],
    // ref: ADR-139, ADR-145 (critical-pair gate), ADR-148 (MAP never fired; quote)
    check: {
      cmd: CHECK.admission,
      read: "Every policy and webhook should read `Fail`, and every policy needs a binding with `Deny`: one with no binding, or only `Warn` and `Audit`, enforces nothing. An `Ignore` webhook steps aside when it cannot answer; know which ones do.",
    },
    more: ["ADR-139", "ADR-148"],
  },
  {
    kind: "statement",
    eyebrow: "Control 2 of 5 · going further",
    title: "Defaults first, then the rule",
    body: [
      "Mutating admission runs before validating admission. A LimitRange fills in requests and limits, then the policy checks them: a pod submitted with no resources at all comes out with a memory limit and passes.",
      "So where the rule denies, a LimitRange beside it means a pod that only forgot its limits is fixed, not rejected. In vendored namespaces, the same rule as `Warn` and `Audit` shows you every container without a limit, without blocking an upgrade.",
      "A policy in audit mode is a report. Count it as a control only where it denies.",
    ],
    figure: "defaults-first",
    // ref: ADR-068 (LimitRange composition; 84 containers surfaced by Warn/Audit)
    check: {
      cmd: CHECK.limits,
      read: "A namespace with no LimitRange has no defaults. A pod that omits its limits runs without them, unless a policy refuses it.",
    },
    more: ["ADR-068"],
  },

  // 3. Pod Security Admission. ref: ADR-057, ADR-062, ADR-063, ADR-068
  {
    kind: "control",
    n: 3,
    name: "Pod Security Admission",
    stops: "Privileged containers, host namespaces, hostPath mounts and root, refused at admission before the pod exists.",
    why: "The label is the control, so whoever can write it owns your security posture. If an application team can label its own namespace, `privileged` is one line away the first time their app will not start.",
    turnOn: [
      "Make `restricted` the default. Set it in the API server's `PodSecurityConfiguration`, so a namespace nobody labelled is restricted, not privileged.",
      "Make loosening it a platform decision. Application teams get no write access to Namespaces, and an admission policy refuses any change that lowers the level unless the requester holds a permission only the platform is granted.",
      "The platform labels the exceptions itself: `baseline` for vendored components, `privileged` for the CNI and storage, each with its reason in the manifest.",
    ],
    code: {
      lang: "yaml",
      example: "Example only: the API server's admission configuration, not meant to be run",
      text: `# passed to kube-apiserver as --admission-control-config-file
apiVersion: apiserver.config.k8s.io/v1
kind: AdmissionConfiguration
plugins:
- name: PodSecurity
  configuration:
    apiVersion: pod-security.admission.config.k8s.io/v1
    kind: PodSecurityConfiguration
    defaults:              # for every namespace with no label
      enforce: restricted
      enforce-version: v1.36   # pinned: an upgrade cannot tighten it under you
      audit: restricted
      audit-version: latest
      warn: restricted
      warn-version: latest
    exemptions:
      usernames: []
      runtimeClasses: []
      namespaces: [kube-system]`,
    },
    more: ["ADR-212", "ADR-057", "ADR-062"],
  },
  {
    kind: "statement",
    eyebrow: "Control 3 of 5 · how",
    title: "Make loosening it a platform decision",
    body: [
      "Application teams get no write access to Namespaces. An admission policy judges the change, not the state: tightening, or re-applying the same level, always passes, whoever sends it.",
      "Loosening needs a permission granted through RBAC: the verb `loosen`, in an API group nothing serves. Who holds it is an RBAC grant you can list and revoke; a list of names written into the CEL is neither.",
    ],
    code: {
      lang: "yaml",
      example: "Example only: an excerpt of the policy, not meant to be run",
      text: `# ValidatingAdmissionPolicy, Namespace CREATE and UPDATE
# newLevel, oldLevel: the enforce label on object and
# oldObject, 'restricted' when absent (full text: ADR-212)
variables:
- name: rank
  expression: "{'privileged': 0, 'baseline': 1, 'restricted': 2}"
- name: loosens
  expression: >-
    variables.rank[variables.newLevel] <
    variables.rank[variables.oldLevel]
- name: platform
  expression: >-
    authorizer.group('pod-security.example.com')
      .resource('namespaces').name(object.metadata.name)
      .check('loosen').allowed()
validations:
- expression: "!variables.loosens || variables.platform"
  message: Pod Security below restricted is a platform decision`,
      // What the copy button copies: the whole policy and its binding, as it
      // runs on the reference cluster (pss-loosening-is-platform-only, ADR-212),
      // with the authorizer group generalised.
      copy: String.raw`apiVersion: admissionregistration.k8s.io/v1
kind: ValidatingAdmissionPolicy
metadata:
  name: pss-loosening-is-platform-only
spec:
  failurePolicy: Fail
  matchConstraints:
    resourceRules:
    - apiGroups: [""]
      apiVersions: ["v1"]
      operations: ["CREATE", "UPDATE"]
      resources: ["namespaces"]
  variables:
  - name: rank
    expression: "{'privileged': 0, 'baseline': 1, 'restricted': 2}"
  - name: newLevel
    expression: >-
      has(object.metadata.labels) &&
      'pod-security.kubernetes.io/enforce' in object.metadata.labels
      ? object.metadata.labels['pod-security.kubernetes.io/enforce']
      : 'restricted'
  - name: oldLevel
    expression: >-
      request.operation == 'UPDATE' && has(oldObject.metadata.labels) &&
      'pod-security.kubernetes.io/enforce' in oldObject.metadata.labels
      ? oldObject.metadata.labels['pod-security.kubernetes.io/enforce']
      : 'restricted'
  - name: newVersion
    expression: >-
      has(object.metadata.labels) &&
      'pod-security.kubernetes.io/enforce-version' in object.metadata.labels
      ? object.metadata.labels['pod-security.kubernetes.io/enforce-version']
      : ''
  - name: oldVersion
    expression: >-
      request.operation == 'UPDATE' && has(oldObject.metadata.labels) &&
      'pod-security.kubernetes.io/enforce-version' in oldObject.metadata.labels
      ? oldObject.metadata.labels['pod-security.kubernetes.io/enforce-version']
      : ''
  - name: loosens
    expression: >-
      (variables.newLevel in variables.rank ? variables.rank[variables.newLevel] : 0) <
      (variables.oldLevel in variables.rank ? variables.rank[variables.oldLevel] : 0) ||
      (variables.newVersion != '' && variables.newVersion != variables.oldVersion)
  - name: platform
    expression: >-
      authorizer.group('pod-security.example.com')
      .resource('namespaces').name(object.metadata.name)
      .check('loosen').allowed()
  validations:
  - expression: "!variables.loosens || variables.platform"
    messageExpression: >-
      'Pod Security below restricted is a platform decision: namespace ' +
      object.metadata.name + ' asks for enforce=' + variables.newLevel +
      ', and only an identity granted loosen on namespaces in
      pod-security.example.com may set it'
    reason: Forbidden
---
apiVersion: admissionregistration.k8s.io/v1
kind: ValidatingAdmissionPolicyBinding
metadata:
  name: pss-loosening-is-platform-only
spec:
  policyName: pss-loosening-is-platform-only
  validationActions: [Deny]
---
# Grant the exception to the platform's own role, and to nothing else.
apiVersion: rbac.authorization.k8s.io/v1
kind: ClusterRole
metadata:
  name: pod-security-loosen
rules:
- apiGroups: ["pod-security.example.com"]
  resources: ["namespaces"]
  verbs: ["loosen"]
`,
    },
    more: ["ADR-212"],
  },
  {
    kind: "incident",
    n: 3,
    name: "Pod Security Admission",
    mistake: "Namespaces your distribution creates have no label, so they get `privileged`.",
    story: [
      "Every namespace in your repository has its label, so review passes. The ones the platform creates for itself (the distribution's, the GitOps operator's, an add-on's) have none, and with no cluster default each is judged `privileged`.",
      "Labelling them yourself makes you a second owner. On our sample platform, k0s reapplied its own manifest for `k0s-autopilot`, our label lost, and after a rebuild the namespace came back unenforced. The fix is the `restricted` default from the last slide.",
    ],
    // ref: ADR-063 (k0s-autopilot owned by another controller), bug-139
    // (unenforced after the 2026-09-11 rebuild, the label stack lost a race),
    // ADR-191 (the second owner fought k0s), ADR-212 (the default)
    figure: "psa-default",
    check: {
      cmd: CHECK.psa,
      read: "A blank in the last column is judged by the cluster default. Upstream, that is `privileged`. Type `namespace`, not `ns`: a CRD can make the short name ambiguous.",
    },
    more: ["ADR-212", "ADR-063"],
  },
  {
    kind: "statement",
    eyebrow: "Control 3 of 5 · going further",
    title: "Test it by attempting a violation",
    body: [
      "The labels show what is configured, not what is enforced. Running pods are not re-checked when a label changes, so a namespace full of privileged pods can still read `restricted`.",
      "Instead, submit a pod that must be refused, as a server-side dry run: admission still judges it, and nothing is created.",
      "It writes, so run it under a grant. Pod Security runs before any `ValidatingAdmissionPolicy`, so the refusal you see is Pod Security's.",
    ],
    code: {
      lang: "sh",
      split: true,
      text: `# 1. a scratch namespace, labelled restricted
kubectl apply -f - <<'EOF'
apiVersion: v1
kind: Namespace
metadata:
  name: psa-test
  labels:
    pod-security.kubernetes.io/enforce: restricted
EOF

# 2. a pod that restricted must refuse (nothing is created)
kubectl -n psa-test run probe --image=busybox:1.37 \\
  --restart=Never --dry-run=server -- true
# expect: Forbidden ... violates PodSecurity "restricted:v1.36"
# admitted instead? restricted is not being enforced

# 3. clean up
kubectl delete namespace psa-test`,
    },
    // ref: ADR-062 (both measurement mistakes, verified-by-violation), ADR-068 (layer order)
    more: ["ADR-062", "ADR-068"],
  },

  // 4. Default-deny NetworkPolicy. ref: ADR-213, ADR-056, ADR-060, ADR-061, ADR-067
  {
    kind: "control",
    n: 4,
    name: "Default-deny NetworkPolicy, both directions",
    stops: "Lateral movement. With egress denied too: exfiltration, a second-stage download, a command channel. Denying egress turns a foothold into a dead end.",
    turnOn: [
      "One default-deny per namespace: every pod, `Ingress` and `Egress`, and no rules.",
      "Make it part of creating the namespace. Whatever creates namespaces creates the deny with them, and CI refuses a namespace that arrives without one.",
      "Then allow by listing, per namespace, starting with DNS. Your CNI has to enforce NetworkPolicy; the API accepts the objects either way.",
    ],
    figure: "netpol-template",
    layout: "wide",
    more: ["ADR-213", "ADR-056"],
  },
  {
    kind: "incident",
    n: 4,
    name: "Default-deny NetworkPolicy",
    mistake: "Testing a policy against pods that are already running.",
    story: [
      "NetworkPolicy does not tear down established connections. A pod that was already connected keeps working under a policy that blocks it, so the policy looks correct.",
      "The failure arrives at the next restart: a drain, an upgrade, days later, with nothing pointing back at the policy change.",
      "The connection most often caught this way is the one to the API server. Where the API server runs as a host process, no pod or namespace selector can match it, and the allow has to be an `ipBlock`.",
    ],
    // ref: ADR-060 (cert-manager kept working on old watch streams; fresh probe
    // pod could not reach the API server; host-process apiserver behind the VIP)
    figure: "egress-delay",
    check: {
      cmd: CHECK.netpol,
      read: "Compare with `kubectl get namespace`. A namespace missing from this list has no default-deny. `Ingress` alone is half the control.",
    },
    more: ["ADR-060"],
  },
  {
    kind: "statement",
    eyebrow: "Control 4 of 5 · going further",
    title: "How a team gets an allow",
    body: [
      "Teams never edit the deny. They ask for an allow, in a reviewed change that adds a policy beside it.",
      "A connection needs both ends: egress from the sender, ingress at the receiver. Each hop inside the namespace is listed too: web to database, database to search, every pod to DNS.",
      "On our sample platform, a public site is one allow: into the web pod, only from the `traefik` namespace, only on port 3000. Delete it and the site stops loading. Nothing else changes.",
    ],
    figure: "netpol-allow",
    layout: "wide",
    // ref: ADR-056 (allow by listing), ADR-213 (allows stay per namespace, the deny stays rule-free)
    more: ["ADR-056", "ADR-213"],
  },
  {
    kind: "statement",
    eyebrow: "Control 4 of 5 · check yours",
    title: "Every public way in is an allow you can list",
    body: [
      "With a default-deny everywhere, the only traffic from the ingress controller is what an allow names. List those allows and you have everything the outside world can reach through it.",
    ],
    check: {
      cmd: CHECK.traefik,
      read: "Use your ingress controller's namespace in place of `traefik`. A row you did not expect is a way in nobody reviewed.",
    },
    more: ["ADR-056"],
  },
  {
    kind: "statement",
    eyebrow: "Control 4 of 5 · going further",
    title: "Four things to know about kube-system",
    body: [
      "kube-system gets the default-deny too, with one allow per component on top of it. The deny covers components added later that nobody has analysed; each allow says what one component needs.",
    ],
    // ref: ADR-061 (all four rows)
    rows: [
      { k: "Host-network pods are exempt", v: "No NetworkPolicy applies to a pod on the host network. kube-proxy, most CNIs and MetalLB's speakers are out of reach, which also limits how much you can break." },
      { k: "A tunnel agent is a proxy", v: "konnectivity-agent forwards logs, exec and webhook calls onward. Allow only its own connection and all three break." },
      { k: "Same-node DNS looks like flakiness", v: "Traffic to a DNS replica on the client's own node is source-translated to the node address, which no `namespaceSelector` matches. About half the queries fail, on some nodes only." },
      { k: "One random node proves nothing", v: "A check whose pod lands wherever the scheduler puts it turns a per-node fault into an intermittent one. Probe every node." },
    ],
    check: {
      cmd: CHECK.hostnet,
      read: "These pods are outside every NetworkPolicy you write. Each one should have a reason to be on the host network.",
    },
    more: ["ADR-061"],
  },

  // 5. GitOps: the cluster pulls signed artifacts. ref: ADR-019, ADR-069, ADR-094, ADR-101, ADR-192
  {
    kind: "control",
    n: 5,
    name: "GitOps: the cluster pulls signed artifacts",
    stops: "A pipeline that holds the keys to production, a change nobody reviewed, and the cluster running whatever the registry hands it.",
    turnOn: [
      "Never push to the cluster. CI builds the configuration, signs it, and publishes it to a registry as an OCI artifact. It holds no cluster credentials, and nobody runs `kubectl apply` against production.",
      "The cluster pulls and reconciles: a Flux `OCIRepository` with `spec.verify`, not a Git branch. A hand edit to anything it manages is reverted at the next reconcile.",
      "Pin who signed it. `matchOIDCIdentity` with the issuer and the subject of one CI workflow.",
    ],
    code: {
      lang: "yaml",
      example: "Example only: an excerpt, not meant to be run",
      text: `spec:
  verify:
    provider: cosign
    matchOIDCIdentity:
      - issuer: ^https://token\\.actions\\.githubusercontent\\.com$
        subject: ^https://github\\.com/<org>/<repo>/\\.github/workflows/publish\\.yaml@refs/heads/main$`,
    },
    more: ["ADR-069", "ADR-094"],
  },
  {
    kind: "incident",
    n: 5,
    name: "GitOps: the cluster pulls signed artifacts",
    mistake: "`provider: cosign` with no identity.",
    story: [
      "Without `matchOIDCIdentity`, cosign accepts any valid Sigstore signature, including one an attacker made with their own GitHub account. The identity pin is the whole control.",
      "And `spec.verify` can be deleted without breaking anything. Flux keeps reconciling, unverified.",
      "So check three things, in order: is verification there, does it pin an identity, and is `SourceVerified` currently `True`.",
    ],
    // ref: ADR-094, posture.rs check_source_verified
    figure: "two-signers",
    check: {
      cmd: CHECK.signed,
      read: "Expect `verified: \"True\"`. No `provider` means nothing is verified. With keyless signing, `identities: 0` and no `key` means anyone's signature passes; a public key in `key` is the other valid setup. Then read the identity patterns: an unanchored one matches more than you meant.",
    },
    more: ["ADR-094"],
  },

  // Close. ref: ADR-073, ADR-196 (posture-check ships in the release, every
  // hypervisor, staggered), ADR-206, ADR-147, ADR-099
  {
    kind: "statement",
    eyebrow: "Keeping them on",
    title: "Make it a check, not a memory",
    layout: "wide",
    body: [
      "Every control so far prevents. None of them notices when it stops being true.",
      "Write each one as code: a function that reads the API and asserts one property, with the expected answer beside it.",
      "Run the checks outside what they check, with a read-only identity. Page on any failure, and prove the page arrives: read a test message back, never trust a 200.",
    ],
    figure: "posture-vantage",
    more: ["ADR-073", "ADR-147"],
  },
  {
    kind: "statement",
    eyebrow: "Keeping them on",
    title: "A checker needs three answers",
    layout: "wide",
    body: [
      "A check can hold, fail, or be unable to look. Two answers are not enough.",
      "Count \"could not look\" as \"nothing to check\", and a checker that cannot read its own config publishes a smaller, clean result.",
      "So an unreadable configuration is a failure. Seeing less must never raise the number.",
    ],
    figure: "posture-answers",
    more: ["ADR-206"],
  },
  {
    kind: "live",
    eyebrow: "An example",
    title: "Invariant Platform's nightly run",
    body: "Not a screenshot: the latest run the platform published, read when this page loaded.",
  },
  {
    kind: "statement",
    eyebrow: "What we build next",
    title: "Then watch for silence",
    layout: "wide",
    body: [
      "A scheduled check pages when it fails. If it never runs, nothing pages.",
      "A dead-man's switch turns silence into the alarm: the check reports \"I ran\" after every run, and a separate system pages if that report is late.",
      "Invariant Platform does not have this yet. It is the next piece we intend to build.",
    ],
    figure: "deadman",
  },
  {
    kind: "checks",
    eyebrow: "Take these home",
    title: "Check yours",
    checks: [
      { name: "Who holds cluster-admin", cmd: CHECK.admin },
      { name: "Admission that fails open", cmd: CHECK.admission },
      { name: "Pod Security labels", cmd: CHECK.psa },
      { name: "Default-deny, both directions", cmd: CHECK.netpol },
      { name: "Whose signature you accept", cmd: CHECK.signed },
    ],
  },
  {
    kind: "end",
    title: "Let's talk",
    body: ["Questions are welcome, and so are your stories: I would love to hear how your clusters handle this. Three to get us started:"],
    prompts: [
      "Which of the five is on in your cluster today, and how would you know if it turned off?",
      "What trap have you hit that is not on these slides?",
      "Where do your checks run, and who notices when they stop?",
    ],
    linkGroups: [
      {
        heading: "On invariant-platform.io",
        links: [
          { label: "Security posture: every control, checked nightly", href: "https://invariant-platform.io/security-posture/" },
          { label: "Supply chain: signed, pinned, verified", href: "https://invariant-platform.io/supply-chain/" },
          { label: "Observability, and its silence gap", href: "https://invariant-platform.io/observability/" },
          { label: "Join: the source and the decision records", href: "https://invariant-platform.io/join/" },
        ],
      },
      {
        heading: "GitOps: the cluster pulls, nothing pushes",
        links: [
          { label: "What is GitOps?", href: "https://gitops.bradpenney.io/day_one/what_is_gitops/" },
          { label: "Deploying platform services with Flux and OCI artifacts", href: "https://gitops.bradpenney.io/essentials/deploying_the_edge_stack/" },
        ],
      },
      {
        heading: "Upstream documentation",
        links: [
          { label: "Pod Security Admission", href: "https://kubernetes.io/docs/concepts/security/pod-security-admission/" },
          { label: "Network Policies", href: "https://kubernetes.io/docs/concepts/services-networking/network-policies/" },
          { label: "RBAC authorization", href: "https://kubernetes.io/docs/reference/access-authn-authz/rbac/" },
          { label: "ValidatingAdmissionPolicy", href: "https://kubernetes.io/docs/reference/access-authn-authz/validating-admission-policy/" },
          { label: "Flux OCIRepository verification", href: "https://fluxcd.io/flux/components/source/ocirepositories/" },
        ],
      },
    ],
  },
];
