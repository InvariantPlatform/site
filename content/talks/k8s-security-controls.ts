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
  | { kind: "title"; notes: string[] }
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
      code?: { lang: string; text: string; copy?: string };
      /** Hostnames listed as links under the body. */
      sites?: string[];
      /** Profile links, shown as icons under the body ("Find me in the wild"). */
      links?: { kind: "github" | "linkedin" | "web"; href: string }[];
      /** "wide": the figure spans the slide and the body sits under it in columns. */
      layout?: "wide";
      notes: string[];
    }
  | { kind: "beats"; eyebrow: string; title: string; beats: { k: string; v: string }[]; notes: string[] }
  | {
      kind: "control";
      n: number;
      name: string;
      stops: string;
      why?: string;
      turnOn: string[];
      code?: { lang: string; text: string; copy?: string };
      figure?: FigureId;
      more?: string[];
      notes: string[];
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
      notes: string[];
    }
  | {
      kind: "distros";
      eyebrow: string;
      title: string;
      columns: string[];
      rows: Distro[];
      foot: string;
      more?: string[];
      notes: string[];
    }
  | { kind: "live"; eyebrow: string; title: string; body: string; notes: string[] }
  | { kind: "checks"; eyebrow: string; title: string; checks: { name: string; cmd: string }[]; notes: string[] }
  | {
      kind: "end";
      title: string;
      body: string[];
      /** Questions put to the room, to start a discussion rather than wait for one. */
      prompts?: string[];
      linkGroups: { heading: string; links: { label: string; href: string }[] }[];
      notes: string[];
    };

export const talk = {
  slug: "k8s-security-controls",
  title: "Kubernetes Security Controls",
  subtitle: "What to turn on, and how to check it's still on",
  speaker: "Brad Penney",
  example: "Examples are drawn from Invariant Platform, our sample platform.",
  description:
    "Kubernetes ships open: no pod security, every pod can reach every other, and cluster-admin in one kubeconfig. Six controls that close those gaps, from Pod Security Admission and default-deny network policies to signed deployments, using a real hardened cluster as the example. For each: what it stops, how to enable it, the mistake that leaves it off while looking on, and one read-only command to check your own cluster.",
};

const CHECK = {
  psa: String.raw`# each namespace's Pod Security level: a blank gets the cluster default
kubectl get namespace -L pod-security.kubernetes.io/enforce`,
  netpol: String.raw`# namespaces with a default-deny: every pod, both directions, no rules
kubectl get networkpolicy -A -o json | jq -r '.items[] | select(.spec.podSelector=={} and (.spec.ingress//[]|length)==0 and (.spec.egress//[]|length)==0) | "\(.metadata.namespace)\t\((.spec.policyTypes // [])|join(","))"'`,
  admin: String.raw`# who you are: your groups should not include system:masters
kubectl auth whoami
# who holds cluster-admin: expect system:masters and your GitOps controllers, not you
kubectl get clusterrolebindings -o json | jq -r '.items[] | select(.roleRef.name=="cluster-admin") | .metadata.name + " -> " + ([.subjects[]? | .kind + ":" + .name] | join(","))'`,
  reaper: String.raw`# the reaper: its last success should be minutes old, not days
kubectl get cronjob -A -o custom-columns=NAMESPACE:.metadata.namespace,NAME:.metadata.name,LAST-SUCCESS:.status.lastSuccessfulTime
# outstanding grants and when each ends: an expiry in the past means the reaper has stopped
kubectl get clusterrolebindings -o json | jq -r --arg a jit.example.com/expires-at '.items[] | select(.metadata.annotations[$a]) | .metadata.name + "  expires " + .metadata.annotations[$a]'`,
  admission: String.raw`# admission policies: each should fail closed (Fail)
kubectl get validatingadmissionpolicies -o custom-columns=NAME:.metadata.name,FAILURE:.spec.failurePolicy
# what each binding does: only Deny refuses; Warn and Audit only report
kubectl get validatingadmissionpolicybindings -o custom-columns=NAME:.metadata.name,POLICY:.spec.policyName,ACTIONS:.spec.validationActions
# every webhook and what it does when it cannot answer: each should read Fail
kubectl get validatingwebhookconfigurations,mutatingwebhookconfigurations -o json | jq -r '.items[] | .metadata.name as $n | .webhooks[]? | "\(.failurePolicy // "Fail")  \($n) \(.name)"'`,
  secrets: String.raw`# every synced Secret: each row should read SecretSynced, True
kubectl get externalsecrets -A`,
  hostnet: String.raw`# pods on the host network: no NetworkPolicy reaches them
kubectl get pods -A -o json | jq -r '.items[] | select(.spec.hostNetwork==true) | .metadata.namespace + "/" + .metadata.name'`,
  tokens: String.raw`# pods that mount a ServiceAccount token, counted per namespace
kubectl get pods -A -o json | jq -r '.items[] | select([.spec.volumes[]? | .projected.sources[]? | select(.serviceAccountToken)] | length > 0) | .metadata.namespace' | sort | uniq -c`,
  kubeconfig: String.raw`# the identity inside each client certificate in your kubeconfig
kubectl config view --raw -o json | jq -r '.users[] | select(.user["client-certificate-data"]) | .name + " " + .user["client-certificate-data"]' | while read -r n c; do printf '%s: %s\n' "$n" "$(printf %s "$c" | base64 -d | openssl x509 -noout -subject)"; done`,
  limits: String.raw`# namespaces with default requests and limits
kubectl get limitrange -A`,
  signed: String.raw`# what Flux verifies, whose signature it accepts, and whether the last pull verified
kubectl get ocirepositories -A -o json | jq -c '.items[] | {ns: .metadata.namespace, provider: .spec.verify.provider, identities: ((.spec.verify.matchOIDCIdentity // []) | length), key: .spec.verify.secretRef.name, verified: ([.status.conditions[]? | select(.type == "SourceVerified") | .status] | first)}'`,
};

export const slides: Slide[] = [
  {
    kind: "title",
    notes: [
      "Six controls, each in the same shape: what it stops, how to turn it on, the trap that leaves it off while it looks on, and one read-only command you can run against your own cluster tonight.",
      "The examples come from a cluster I run and harden. Each slide ends with a pointer to the decision record that goes deeper, for anyone who wants the full reasoning.",
    ],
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
    notes: [
      "Thirty seconds, no more. The one thing to land: every control in this hour was turned on, and every trap was hit, on a real cluster, and each slide points at the record of it.",
    ],
  },

  {
    kind: "statement",
    eyebrow: "Kubernetes 101",
    title: "The application team's view",
    layout: "wide",
    figure: "app-team",
    body: [],
    notes: [
      "Skip this one and the next if the room already runs clusters.",
      "An application team does three things: writes the code, packages it as an image, and declares how it runs. The declaration is a manifest handed to the API.",
      "Everything under the API is the platform team's job: nodes, the network, storage, the edge. The six controls in this talk sit there too, so a team gets them without asking for them.",
    ],
  },
  {
    kind: "statement",
    eyebrow: "Kubernetes 101",
    title: "The platform team's view",
    layout: "wide",
    figure: "k8s-101",
    body: [],
    notes: [
      "Now the same cluster from underneath, where the platform team works.",
      "The one idea: every change goes through the API server. kubectl, Flux, the scheduler, the controllers and the kubelet all talk to it, and nothing else talks to etcd.",
      "The API server asks three questions of every request: who are you (authentication), may you (RBAC), and should this be allowed (admission). Controls 1, 3 and 4 live there.",
      "A pod runs in a namespace, on a node, started by that node's kubelet. Its network is the CNI's job (control 2), and the Secrets it reads are stored in etcd (control 5). What gets applied at all comes through Flux (control 6).",
    ],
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
    notes: [
      "Few opinions is a strength: it is why Kubernetes runs on a laptop, on bare metal and in every cloud. The cost is that every choice is also a security decision, and the ones a distribution made for you are decisions you have not reviewed.",
      "Find out what your distribution chose: which CNI, and whether it enforces NetworkPolicy; which storage driver; what the first kubeconfig is. Each comes up again in the next hour.",
      "None of the open defaults is a bug. The six controls close the three security gaps, and two more along the way: what the cluster stores, and what it is willing to run.",
    ],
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
    notes: [
      "Read across a row and you see an opinion. OpenShift and Talos switch most of the security columns on; k0s and k3s give you a working cluster and leave security to you; the clouds sit in between, and lean on their own identity systems for the first admin.",
      "Read down a column and you see where the work lands. Almost nobody enforces pod security by default. Audit logs and encryption at rest are often a setting away, and a setting nobody turned on looks exactly like a cluster that has it.",
      "The managed modes (EKS Auto Mode, GKE Autopilot, AKS Automatic) make more of these choices for you. Ask what yours chose, and whether you still agree with it.",
      "EKS encrypts Secrets with an AWS-owned key by default. A customer-managed KMS key is still opt-in, and it is what gives you rotation control and key-usage records in CloudTrail.",
      "To see what yours chose: `kubectl get daemonsets -n kube-system` names the CNI, and `kubectl get storageclass,ingressclass` shows storage and ingress.",
    ],
  },
  {
    kind: "statement",
    eyebrow: "The thread through all six",
    title: "Configured is not the same as on",
    body: [
      "A control can be correct in git, present in the cluster with every status green, and still not be doing anything.",
      "There are four places to look: the manifest, the object, whether the component acts on it, and whether it still does tomorrow. Review and CI see the first. `kubectl get` sees the second. Most checks stop there.",
      "Each section follows the same shape: what the control stops, how to turn it on, the trap that leaves it off while it looks on, and one read-only command to check yours.",
    ],
    figure: "configured-on",
    notes: [
      "The traps in this talk all live in the gaps between those four boxes. That is why they survive review: the part a reviewer reads is correct.",
      "Every command here only reads. Run them with a viewer identity rather than an admin one; that is a good habit for checks in general.",
    ],
  },
  {
    kind: "statement",
    eyebrow: "The hour",
    title: "Six controls along one path",
    layout: "wide",
    figure: "control-path",
    body: [
      "Follow one change from a commit to a running pod. Each control guards one step of that path, and each step is somewhere an attacker or an accident can enter.",
      "Signing decides what may come in. Identity decides who may change the cluster. Admission decides what a pod may ask for. The network and secrets decide what a running pod can reach.",
      "Starting from nothing, Pod Security and default-deny are the cheapest two: built in, or one manifest per namespace. Signing usually comes last because the pipeline has to change, though it guards the widest door.",
    ],
    notes: [
      "The order here is roughly the order teams adopt them. The last part of the hour is about checking that each one is still on.",
      "Out of scope today: runtime detection (Falco, Tetragon), image vulnerability scanning, and node hardening benchmarks. Each deserves its own hour.",
    ],
  },

  // 1. Pod Security Admission. ref: ADR-057, ADR-062, ADR-063, ADR-068
  {
    kind: "control",
    n: 1,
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
    more: ["ADR-212", "ADR-057", "ADR-062"],
    notes: [
      "Built in since Kubernetes 1.25, so there is nothing to install. The cluster-wide default is the `defaults` block of `PodSecurityConfiguration`, passed to the API server with `--admission-control-config-file`. Exempt `kube-system` there, because the CNI and kube-proxy start before anything can label it.",
      "With a `restricted` default, a namespace with no label is safe. Our sample platform still refuses one: the label records that someone decided the level, and a missing label is usually a mistake rather than a choice.",
      "Asking application teams to set their own pod security does not work: under deadline pressure the label that makes the error go away is `privileged`. Restricted has to be what they get without asking, and an exception has to be something they ask the platform for.",
      "If GitOps applies tenant manifests, the policy's exception must not cover the controller's own identity. Run each tenant's reconciler as a tenant ServiceAccount, or a tenant can loosen its namespace through Git.",
      "Judge the change, not the state. A policy that refuses any namespace below `restricted` also refuses the platform's own re-apply of a namespace that is legitimately `baseline`, and a controller that retries forever against a refusal can take the control plane down with it. Refuse only a write that lowers the level.",
      "The exception is an RBAC grant: a custom verb, `loosen`, in an API group nothing serves, checked with `authorizer` from CEL. It can be listed, reviewed and revoked like any other permission. One trap: `kubectl auth can-i loosen` answers no even for a holder, so test it by attempting the write.",
      "Pin `enforce-version` once, in the API server default, and refuse it on namespaces from anyone but the platform. With `latest`, a Kubernetes upgrade can tighten the standard overnight with no change in any repository. Leave `audit` and `warn` at `latest`, so they report what the next version would refuse before you move the pin.",
    ],
  },
  {
    kind: "incident",
    n: 1,
    name: "Pod Security Admission",
    mistake: "Namespaces your distribution creates have no label, so they get `privileged`.",
    story: [
      "Every namespace in your repository has its label, so review passes. The ones the platform creates for itself (the distribution's, the GitOps operator's, an add-on's) have none, and with no cluster default each is judged `privileged`.",
      "Labelling them yourself makes you a second owner. On our sample platform, k0s's own copy of `k0s-autopilot` won, and the namespace came back unenforced after a rebuild. The fix is the `restricted` default from the last slide.",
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
    notes: [
      "Expect a few blanks on any cluster: the distribution's system namespaces, the GitOps operator's, a monitoring stack's. Run the list again after an upgrade, because new versions add namespaces.",
      "The labels only tell you about the namespaces that have one. To check the default itself, create an empty namespace and send it a pod that only `restricted` refuses, with `--dry-run=server`. Admission still runs on a dry run, so a refusal means the default holds. The next slide shows how.",
      "If you have to label a namespace something else owns, patch it in that component's own manifest, so it still has one owner. Two owners of one Namespace is how this platform's admission policy once refused k0s's own re-apply in a loop.",
    ],
  },
  {
    kind: "statement",
    eyebrow: "Control 1 of 6 · going further",
    title: "Test it by attempting a violation",
    body: [
      "A server-side dry-run of the labels is a tempting test, and it misleads twice. A CRD can make `ns` ambiguous, so every namespace warns for a reason unrelated to pods. And the label applies to pods created after it: pods already running are not re-checked, so a namespace full of privileged pods can still report clean.",
      "The reliable test is to submit a pod that must be refused, in a scratch namespace, and read the refusal. Make the pod a server-side dry run: admission still judges it, and nothing is created even if it is admitted.",
      "Layers run in order. Pod Security rejects a pod before any ValidatingAdmissionPolicy sees it, so to test an inner rule you have to satisfy the outer ones first.",
    ],
    code: {
      lang: "sh",
      text: `# an unlabelled namespace gets the cluster default
kubectl create namespace psa-test

# a pod that baseline admits and restricted refuses
kubectl -n psa-test run probe --image=busybox:1.37 \\
  --restart=Never --dry-run=server -- true

# Error from server (Forbidden): pods "probe" is
#   forbidden: violates PodSecurity "restricted:latest":
#   allowPrivilegeEscalation != false, unrestricted
#   capabilities, runAsNonRoot != true, seccompProfile
# Admitted instead? The default is not restricted.

kubectl delete namespace psa-test`,
    },
    // ref: ADR-062 (both measurement mistakes, verified-by-violation), ADR-068 (layer order)
    more: ["ADR-062", "ADR-068"],
    notes: [
      "A violation test is a write. Do it deliberately, with an admin identity, in a namespace you can delete. Everything on the check slides only reads.",
      "Pick a pod that only `restricted` refuses: a plain container that runs as root. A host-network pod is refused by `baseline` too, so its refusal cannot tell the two levels apart.",
      "If your cluster refuses a namespace with no label, as this one does, label the scratch namespace `restricted`. The test then proves enforcement rather than the default. The version in the refusal is whatever your cluster pins: `latest` upstream, `v1.36` here.",
      "If you want to know what is already running out of policy, evaluate the pod specs themselves against the profile rather than trusting a label change to tell you.",
    ],
  },

  // 2. Default-deny NetworkPolicy. ref: ADR-213, ADR-056, ADR-060, ADR-061, ADR-067
  {
    kind: "control",
    n: 2,
    name: "Default-deny NetworkPolicy, both directions",
    stops: "Lateral movement. With egress denied too: exfiltration, a second-stage download, a command channel. Egress is what turns a foothold into a dead end.",
    turnOn: [
      "One default-deny per namespace: every pod, `Ingress` and `Egress`, and no rules.",
      "Make it part of creating the namespace. Whatever creates namespaces creates the deny with them, and CI refuses a namespace that arrives without one.",
      "Then allow by listing, per namespace, starting with DNS. Your CNI has to enforce NetworkPolicy; the API accepts the objects either way.",
    ],
    figure: "netpol-template",
    code: {
      lang: "yaml",
      text: `# components/default-deny
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: default-deny
spec:
  podSelector: {}
  policyTypes: [Ingress, Egress]
  # no rules: nothing in, nothing out`,
      copy: `# components/default-deny/kustomization.yaml
apiVersion: kustomize.config.k8s.io/v1alpha1
kind: Component
resources:
  - default-deny.yaml
replacements:
  # the deny lands in the folder's one Namespace, whatever it is called
  - source:
      kind: Namespace
      fieldPath: metadata.name
    targets:
      - select:
          kind: NetworkPolicy
          name: default-deny
        fieldPaths: [metadata.namespace]
        options: {create: true}
---
# components/default-deny/default-deny.yaml
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: default-deny
spec:
  podSelector: {}
  policyTypes: [Ingress, Egress]
---
# in each folder that declares a Namespace, add to its kustomization.yaml:
components:
  - ../../components/default-deny
`,
    },
    more: ["ADR-213", "ADR-056"],
    notes: [
      "Ingress policy is the half most clusters have. Egress is the half that matters after a compromise, and the half most often skipped.",
      "Nobody can forget a policy that no person writes. In the production environment I work in, a fleet manager creates every namespace on request, and it creates the namespace's network policy with it. Here the config repository plays that role: the namespace and its deny live in one folder, and the render in CI fails any namespace whose deny is missing.",
      "Why CI and not admission: a ValidatingAdmissionPolicy cannot look up other objects, and a MutatingAdmissionPolicy cannot create one, so \"no namespace without a policy\" cannot be said at admission. The render before signing is where it can be enforced.",
      "It covers namespaces that come from Git. The distribution's own, or one made by hand, still need the check slide's command.",
      "Where this is heading: some network plugins offer cluster-wide policy (Calico's GlobalNetworkPolicy, Cilium's CiliumClusterwideNetworkPolicy), and upstream's cluster-scoped network policy API is still alpha.",
    ],
  },
  {
    kind: "incident",
    n: 2,
    name: "Default-deny NetworkPolicy",
    mistake: "Testing a policy against pods that are already running.",
    story: [
      "NetworkPolicy does not tear down established connections. A pod that was already connected keeps working under a policy that blocks it, so the policy looks correct.",
      "The failure arrives at the next restart: a drain, an upgrade, days later, with nothing pointing back at the policy change.",
      "A common culprit is the API server. Where it runs as a host process, no pod or namespace selector can match it, and the allow has to be an `ipBlock`.",
    ],
    // ref: ADR-060 (cert-manager kept working on old watch streams; fresh probe
    // pod could not reach the API server; host-process apiserver behind the VIP)
    figure: "egress-delay",
    check: {
      cmd: CHECK.netpol,
      read: "Compare with `kubectl get namespace`. A namespace missing from this list has no default-deny. `Ingress` alone is half the control.",
    },
    more: ["ADR-060"],
    notes: [
      "A policy that breaks things immediately gets reverted. One that breaks them next Tuesday gets debugged from scratch.",
      "So validate every policy from a fresh pod: restart the workload, or probe from a new one.",
      "And read vendored policies before copying them. A policy named allow-egress can turn out to be `egress: [{}]`, which allows everything.",
      "That same policy has a deny's shape: every pod, both directions. A check that reads only the shape counts it as a deny, which is why the command on this slide counts only policies with no rules.",
      "The reverse also holds: moving a policy from one GitOps layer to another changes nothing a running cluster can see. Its rules are the same, so traffic never notices. Only a cluster built from nothing shows the difference, which is why a gap in when policies arrive can sit unnoticed until a rebuild.",
    ],
  },
  {
    kind: "statement",
    eyebrow: "Control 2 of 6 · going further",
    title: "How a team gets an allow",
    body: [
      "Teams never edit the deny. They ask for an allow, in a reviewed change that adds a policy beside it. A connection needs both ends: egress from the sender, ingress at the receiver.",
    ],
    figure: "netpol-allow",
    code: {
      lang: "yaml",
      text: `kind: NetworkPolicy
metadata:
  name: allow-ingress-to-web
spec:
  podSelector:
    matchLabels:
      app: web
  policyTypes: [Ingress]
  ingress:
  - from:
    - namespaceSelector:
        matchLabels:
          kubernetes.io/metadata.name: traefik
    ports:
    - {protocol: TCP, port: 3000}`,
      copy: `# The ingress controller (namespace traefik) may reach web on 3000.
# The controller's own egress allow is the platform's, in its namespace.
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: allow-ingress-to-web
spec:
  podSelector:
    matchLabels:
      app: web
  policyTypes: [Ingress]
  ingress:
    - from:
        - namespaceSelector:
            matchLabels:
              kubernetes.io/metadata.name: traefik
      ports:
        - protocol: TCP
          port: 3000
---
# web may connect to db on 5432: the sender's end.
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: allow-web-egress-db
spec:
  podSelector:
    matchLabels:
      app: web
  policyTypes: [Egress]
  egress:
    - to:
        - podSelector:
            matchLabels:
              app: db
      ports:
        - protocol: TCP
          port: 5432
---
# db accepts web on 5432: the receiver's end.
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: allow-db-ingress-web
spec:
  podSelector:
    matchLabels:
      app: db
  policyTypes: [Ingress]
  ingress:
    - from:
        - podSelector:
            matchLabels:
              app: web
      ports:
        - protocol: TCP
          port: 5432
`,
    },
    // ref: ADR-056 (allow by listing), ADR-213 (allows stay per namespace, the deny stays rule-free)
    more: ["ADR-056", "ADR-213"],
    notes: [
      "Policies add up: traffic flows if any policy allows it. That is why an allow can sit beside the deny without touching it.",
      "Name the place as narrowly as you can: a pod by label, a namespace by name, anything outside the cluster by address range. NetworkPolicy cannot name a host; that takes a CNI with DNS-aware policy.",
      "The copy button gives all three allows in the diagram: the one on the slide, and web to db with its two ends. The copy leaves out `namespace`; set it in the file, or apply with `-n`.",
      "Traffic from the internet arrives through the ingress controller, so the app allows the controller's namespace, not the internet.",
      "For an outside service whose addresses change, the honest allow is the public internet minus the private ranges, on one port. It is wider than a hostname, and it still keeps the pod off your internal network.",
      "Allow DNS early. Without it every outbound lookup times out instead of being refused, which reads as the remote service being down.",
    ],
  },
  {
    kind: "statement",
    eyebrow: "Control 2 of 6 · going further",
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
    notes: [
      "The general lesson from the DNS case: a `namespaceSelector` ingress rule is incomplete for any Service whose backends can share a node with their clients. Add the node range.",
      "Intermittent failures after a policy change are rarely noise. Pin a test pod to each node and see whether the failures line up with something.",
    ],
  },

  // 3. No standing cluster-admin. ref: ADR-059, ADR-065, ADR-071, ADR-136, ADR-068, bug-244
  {
    kind: "control",
    n: 3,
    name: "No standing cluster-admin",
    stops: "One stolen kubeconfig as the cluster's security boundary, and admin access that outlives its job.",
    why: "`system:masters` is hardcoded into the authorizer. RBAC is never consulted, no binding can constrain it, and a client certificate cannot be revoked short of rotating the cluster CA.",
    turnOn: [
      "A named identity per person: OIDC from your identity provider, or short-lived certificates from the CSR API where there is none.",
      "A permanent read-only binding, Secrets excluded.",
      "Just-in-time access for writes: a person asks, says why, and gets a scoped operator role, not cluster-admin, for a fixed window.",
      "Expiry is enforced, not remembered. When the window closes, the grant is gone, whether or not anyone thought to remove it.",
      "`system:masters` kept for break-glass, off the daily path.",
    ],
    figure: "authz-bypass",
    more: ["ADR-065", "ADR-136"],
    notes: [
      "Leave Secrets out of the read-only role because reading a Secret is holding what it protects. The username in a CSR-issued identity is the certificate's common name.",
      "Keep the window short and make it a property of the grant, not of anyone's memory. In the production environment I work in, elevated access lasts four hours, and at four hours it ends, whether or not anyone remembers to clean up.",
      "Kubernetes has no expiry on a binding, so put the expiry in an annotation and have a small in-cluster job delete expired grants every couple of minutes. Have it delete grants with no expiry too, so a binding made by hand cannot become permanent.",
      "Run the reaper in the cluster: the laptop that asked for elevation is the thing most likely to be asleep when the grant should end.",
      "Record who asked, from where, and why on every grant. That is most of the value.",
    ],
  },
  {
    kind: "incident",
    n: 3,
    name: "No standing cluster-admin",
    mistake: "A control that removes privilege depends on something that can disappear.",
    story: [
      "A reaper that expires admin grants is a control that fails open: if it stops running, grants stop expiring, and nothing about the grant looks wrong.",
      "The usual way it stops is mundane. Its public image is removed from the registry, the CronJob sits in `ImagePullBackOff`, and `kubectl get cronjob` still shows it scheduled.",
      "Keep its dependencies small and pinned. A reaper that talks to the API with the standard library has very little left to lose.",
    ],
    // ref: ADR-065 (bitnami/kubectl image removed; expired grant stayed active)
    check: {
      cmd: CHECK.reaper,
      read: "Check the outcome, not the schedule: a reaper stuck in `ImagePullBackOff` still shows as scheduled, but its last success stops moving. Use your own expiry annotation in the second command. Who holds cluster-admin is on the take-home slide.",
    },
    more: ["ADR-065"],
    notes: [
      "Worth saying plainly: anything that can create a pod can mount any ServiceAccount token in that namespace. Just-in-time admin gives you attribution and revocation. It is not containment against a determined operator.",
      "What the grant should withhold is the machinery that makes escalation quiet and permanent: writing RBAC, impersonation, approving CSRs, admission objects.",
    ],
  },
  {
    kind: "statement",
    eyebrow: "Control 3 of 6 · going further",
    title: "Every pod gets a credential unless told not to",
    body: [
      "Kubernetes mounts a ServiceAccount token into every pod by default. For a workload that never calls the API, that turns a container compromise into cluster credentials.",
      "Turn it off in two places: `automountServiceAccountToken: false` in the pod spec, and on each namespace's `default` ServiceAccount.",
      "If GitOps prunes the file that patched `default`, the API server recreates it with automounting on, and nothing shows a change.",
    ],
    figure: "sa-token",
    // ref: ADR-068 (78 of 78 pods; prune: disabled on default SAs)
    check: {
      cmd: CHECK.tokens,
      read: "Pods that mount a token, per namespace. A controller that calls the API needs one. A web server does not.",
    },
    more: ["ADR-068"],
    notes: [
      "Check the mounted volume rather than the pod field. A pod spec that says nothing inherits the ServiceAccount's setting, so a query on `automountServiceAccountToken` alone gives the wrong count.",
      "Anything that needs the API should declare its own ServiceAccount and ask for the token.",
    ],
  },
  {
    kind: "statement",
    eyebrow: "Control 3 of 6 · going further",
    title: "Check your own workstation",
    body: [
      "Removing standing admin from the cluster does not remove the admin kubeconfigs on laptops. Tools that rewrite a kubeconfig often leave a backup copy, and a client certificate cannot be revoked, so every copy is a working admin credential until it expires.",
      "Keep the break-glass credential in a secret manager the cluster has no identity in, and fetch it for one command at a time.",
    ],
    // ref: bug-244
    check: {
      cmd: CHECK.kubeconfig,
      read: "The subject of every client certificate in your kubeconfig. `O=system:masters` is one nothing can revoke. Then look in `~/.kube` for backup files.",
    },
    more: ["ADR-065", "ADR-071"],
    notes: [
      "This one runs against your local kubeconfig, not the cluster. It prints certificate subjects only.",
      "If your tooling mints admin certificates, ask it for short-lived ones. The CSR API accepts an expiry.",
    ],
  },

  // 4. Admission policy that fails closed. ref: ADR-058, ADR-068, ADR-139, ADR-145, ADR-148
  {
    kind: "control",
    n: 4,
    name: "Admission policy that fails closed",
    stops: "What Pod Security does not judge: a container with no memory limit, an image tag that can move, a namespace created with no Pod Security label.",
    turnOn: [
      "`ValidatingAdmissionPolicy` with CEL runs inside the API server. There is no webhook to deploy, keep alive, or lose.",
      "`failurePolicy: Fail`. `Deny` for namespaces you own, `Warn` and `Audit` for vendored ones, so an upstream bump is not blocked where nobody looks.",
      "Roll out as warn, then deny. A policy that breaks the platform on its first day gets disabled.",
    ],
    code: {
      lang: "yaml",
      text: `kind: ValidatingAdmissionPolicy
spec:
  failurePolicy: Fail
  validations:
    - expression: >-
        variables.allContainers.all(c,
          has(c.resources) && has(c.resources.limits) &&
          'memory' in c.resources.limits)`,
    },
    figure: "admission-pipeline",
    more: ["ADR-058", "ADR-068"],
    notes: [
      "The expression is from a working policy. The same policy also refuses `:latest` and images with no tag.",
      "A webhook engine adds a service the API server has to reach before it accepts a write. The usual way out of that dependency is `failurePolicy: Ignore`, which is the next slide.",
    ],
  },
  {
    kind: "incident",
    n: 4,
    name: "Admission policy that fails closed",
    mistake: "`failurePolicy: Ignore`.",
    story: [
      "With `Ignore`, a policy that errors, times out or does not match is skipped, and the request goes through. A policy that fails open can be absent without a symptom.",
      "A mutating policy is the easy case to miss: if it was meant to add a spread constraint and never fires, the pods still schedule, just not where you intended.",
      "What catches this is checking the outcome the policy exists for, such as where the replicas run, rather than checking that the policy exists.",
    ],
    // ref: ADR-139, ADR-145 (critical-pair gate), ADR-148 (MAP never fired; quote)
    check: {
      cmd: CHECK.admission,
      read: "Every policy and webhook should read `Fail`, and every policy needs a binding with `Deny`: one with no binding, or only `Warn` and `Audit`, enforces nothing. An `Ignore` webhook steps aside when it cannot answer; know which ones do.",
    },
    more: ["ADR-139", "ADR-148"],
    notes: [
      "If a property matters, state it on the resource that owns it where you can. A scheduling constraint with `whenUnsatisfiable: DoNotSchedule` cannot be silently skipped the way an ignored mutation can.",
    ],
  },
  {
    kind: "statement",
    eyebrow: "Control 4 of 6 · going further",
    title: "Defaults first, then the rule",
    body: [
      "Mutating admission runs before validating admission. A LimitRange fills in requests and limits, then the policy checks them: a pod submitted with no resources at all comes out with a memory limit and passes.",
      "So in namespaces you own, a LimitRange plus `Deny` cannot reject a pod that only forgot its limits. In vendored namespaces, the same rule as `Warn` and `Audit` shows you every container without a limit, without blocking an upgrade.",
      "A policy in audit mode is a report. Count it as a control only where it denies.",
    ],
    figure: "defaults-first",
    // ref: ADR-068 (LimitRange composition; 84 containers surfaced by Warn/Audit)
    check: {
      cmd: CHECK.limits,
      read: "A namespace with no LimitRange has no defaults. A pod that omits its limits runs without them, unless a policy refuses it.",
    },
    more: ["ADR-068"],
    notes: [
      "A memory limit is a security control on a small cluster: one unlimited container can evict something important, etcd included.",
    ],
  },

  // 5. Secrets. ref: ADR-021, ADR-024, ADR-055, ADR-066
  {
    kind: "control",
    n: 5,
    name: "Secrets from a manager, sealed at rest",
    stops: "A static token sitting in the cluster, and an etcd snapshot that reads like a password list.",
    turnOn: [
      "External Secrets Operator against an external manager, authenticating with its own ServiceAccount token. No long-lived token for the manager is stored in the cluster.",
      "Encryption at rest is built into Kubernetes: `secretbox` ships in kube-apiserver, with nothing to install. Point `--encryption-provider-config` at a file listing it first and `identity` last.",
      "An audit policy that records who read a Secret, never what it said.",
    ],
    code: {
      lang: "yaml",
      text: `# built into kube-apiserver: nothing to install
apiVersion: apiserver.config.k8s.io/v1
kind: EncryptionConfiguration
resources:
  - resources: [secrets]
    providers:
      - secretbox:
          keys:
            - name: key1
              secret: <32 random bytes, base64>
      - identity: {}   # reads anything stored before`,
    },
    more: ["ADR-024", "ADR-066"],
    notes: [
      "One bootstrap credential usually remains: whatever your GitOps tool needs to fetch its source before the secrets operator exists.",
      "Kubernetes ships three encryption providers in the API server itself: `aescbc`, `aesgcm` and `secretbox`. No plugin, no operator, no external service; one file and one flag.",
      "`secretbox` over `aescbc`, the weaker construction, or `aesgcm`, which needs a key rotation every couple of hundred thousand writes.",
      "What built-in buys and what it does not: the key lives in a file on each control-plane node, so it protects etcd and every etcd backup, not a compromised control-plane node. Keeping the key off the node is what a KMS provider adds, at the cost of a service the API server needs in order to start.",
      "The encryption key is the only way to read your Secrets after a restore. Keep it identical on every control-plane node and back it up somewhere other than etcd.",
    ],
  },
  {
    kind: "incident",
    n: 5,
    name: "Secrets at rest",
    mistake: "Working backups.",
    story: [
      "Without encryption at rest, Secrets sit in etcd as plaintext, and working etcd backups carry every one offsite on a schedule.",
      "Two ways to look on while off: `identity` listed first, and Secrets stored before you turned it on, which stay plaintext until they are rewritten.",
      "kubectl cannot show it: the API server decrypts on read. Read etcd directly. An encrypted Secret starts with `k8s:enc:secretbox:v1:`.",
      "On our sample platform, all Secrets are encrypted at rest: each one rewritten, then confirmed in etcd.",
    ],
    // ref: ADR-066
    figure: "secrets-path",
    check: {
      cmd: CHECK.secrets,
      read: "Every row should read `SecretSynced` and `True`. A revoked credential leaves the old Secret in place, looking fine. This covers the manager half; encryption at rest is checked in etcd, as above.",
    },
    more: ["ADR-066"],
    notes: [
      "After enabling encryption, rewrite every Secret once so the existing ones are sealed: `kubectl get secrets -A -o json | kubectl replace -f -`. That is a write; run it deliberately, as admin. Read the output: an item that fails, on a conflict for instance, is still plaintext, so run it again for those.",
      "To read the prefix: `etcdctl get /registry/secrets/<namespace>/<name> --print-value-only | head -c 32`, on a control-plane node with the API server's etcd client certificate. Print the prefix only, never the value.",
      "Check the running kube-apiserver's flags too, not the config file: a file nobody passed to the API server encrypts nothing.",
    ],
  },
  {
    kind: "statement",
    eyebrow: "Control 5 of 6 · going further",
    title: "Who read the Secret, never what it said",
    body: [
      "An audit policy is ordered: the first matching rule wins, so the order is the policy. The diagram is a reasonable starting point, read top to bottom.",
      "Record who read a Secret, never what it said: at `Metadata`, the log holds the requester and the time, not the value.",
    ],
    figure: "audit-order",
    // ref: ADR-066 (8-rule policy; stdout on an immutable OS)
    more: ["ADR-066"],
    notes: [
      "Make sure the log is going somewhere it can be written. On an immutable OS, an audit file path that cannot be written looks like a working audit log until you need it. Stdout into the journal is a safe default.",
      "Named identities from control 3 are what make this log useful: with one shared admin, every line says the same name.",
      "For exec, attach and port-forward, the log records who, which pod and container, and the command. It does not record the terminal session that follows.",
    ],
  },

  // 6. Signed deployments. ref: ADR-019, ADR-069, ADR-094, ADR-101, ADR-192
  {
    kind: "control",
    n: 6,
    name: "Signed deployments",
    stops: "The cluster running whatever the registry hands it.",
    turnOn: [
      "Reconcile a signed OCI artifact, not a branch: a Flux `OCIRepository` with `spec.verify`.",
      "Pin who signed it. `matchOIDCIdentity` with the issuer and the subject of one CI workflow.",
      "Ship your tooling the same way: a signed release, checked against the signer's identity before it runs.",
    ],
    code: {
      lang: "yaml",
      text: `spec:
  verify:
    provider: cosign
    matchOIDCIdentity:
      - issuer: ^https://token\\.actions\\.githubusercontent\\.com$
        subject: ^https://github\\.com/<org>/<repo>/\\.github/workflows/publish\\.yaml@refs/heads/main$`,
    },
    more: ["ADR-069", "ADR-094"],
    notes: [
      "With Flux on OCI, a git push is not a deploy. The cluster changes when the one workflow publishes a signed artifact.",
      "Keep the artifact private as well as signed. Verification answers who built it; privacy answers who can read your configuration.",
      "This signs the declarations, not the images they name. Pin images by digest, or verify image signatures at admission, to close the workload half.",
    ],
  },
  {
    kind: "incident",
    n: 6,
    name: "Signed deployments",
    mistake: "`provider: cosign` with no identity.",
    story: [
      "Without `matchOIDCIdentity`, cosign accepts any valid Sigstore signature, including one an attacker made with their own GitHub account. The identity pin is the whole control.",
      "And `spec.verify` can be deleted without breaking anything. Flux keeps reconciling, unverified.",
      "So check three things, weakest first: is verification there, does it pin an identity, and is `SourceVerified` currently `True`.",
    ],
    // ref: ADR-094, posture.rs check_source_verified
    figure: "two-signers",
    check: {
      cmd: CHECK.signed,
      read: "Expect `verified: \"True\"`. No `provider` means nothing is verified. With keyless signing, `identities: 0` and no `key` means anyone's signature passes; a public key in `key` is the other valid setup. Then read the identity patterns: an unanchored one matches more than you meant.",
    },
    more: ["ADR-094"],
    notes: [
      "A related trap: if you render config from templates in two places and compare them, agreement is not correctness. Both can carry the same wrong identity, and the comparison passes.",
    ],
  },
  {
    kind: "statement",
    eyebrow: "Control 6 of 6 · going further",
    title: "Push access should not be root",
    body: [
      "A timer that pulls from git and runs what it finds makes push access root on every host. If the cluster only runs signed artifacts, that host is the weaker path into the same estate.",
      "The fix is to give the hosts the cluster's model: what a host runs is a signed, versioned release, and the host installs nothing else.",
    ],
    // ref: ADR-101 (signed artifact, pinned, read-only pull), ADR-200 (the
    // release carries everything it deploys; not linked, released after 12-02)
    rows: [
      { k: "Publish a signed release", v: "CI builds it and signs it keyless, which binds the signature to the workflow. There is no signing key to steal." },
      { k: "Verify before running", v: "The host checks the signature against that one workflow identity and refuses anything else. It needs only a read-only pull." },
      { k: "Pin the version", v: "The host runs the version it is pinned to, never the newest. A bad publish does nothing until someone moves the pin." },
      { k: "Ship everything inside it", v: "Scripts and units come from the release, not from a checkout on disk. A file the release did not carry never reaches a host." },
    ],
    more: ["ADR-101"],
    notes: [
      "Against git pull: a merged malicious change has to be published and signed by the pinned workflow too, and the host holds no git credentials.",
      "Pinning is the row that matters most. A bad publish does not deploy itself; someone moves the pin, deliberately.",
      "Keep a local answer to \"has anything here changed since deploy?\": a checksum manifest written at install and checked with `sha256sum -c` needs no network and no credentials.",
      "On the repository side, make the files that run as root announce themselves in review: an owner on those paths, and a comment on the pull request saying why each one is dangerous.",
    ],
  },

  // Close. ref: ADR-073, ADR-196 (posture-check ships in the release, every
  // hypervisor, staggered), ADR-206, ADR-147, ADR-099
  {
    kind: "statement",
    eyebrow: "Keeping them on",
    title: "Make it a check, not a memory",
    body: [
      "Every control so far is preventive. None of them notices when it stops being true.",
      "So write each one as code: a function that reads the API and asserts one property, with the expected answers beside it (who may hold cluster-admin, which namespaces may sit below `restricted`).",
      "In an enterprise-grade system, house the checks in an entirely separate system: its own repository, release, hosts and read-only identity, so nothing that changes the platform can change or silence its checks. Any failure pages.",
      "Our sample platform runs them outside the cluster, nightly on each hypervisor, but ships them in its own release. Separate enough to outlive the cluster; not separate enough for an enterprise.",
    ],
    figure: "posture-vantage",
    more: ["ADR-073"],
    notes: [
      "Each check-yours command in this talk is one of these assertions in shell form. Start there: put them in a script, compare the output to what you expect, and exit non-zero on a difference.",
      "Run it outside the cluster, because a check inside the cluster cannot report that the cluster is gone. Here it runs on every hypervisor, half an hour apart, so losing one host does not lose the monitor.",
      "Keep it read-only. A monitor that needs cluster-admin is a monitor that runs as root forever.",
      "Give the checker a different owner from the platform. Adding a subject to cluster-admin then takes a second team's change to the expected list as well, or the next run pages. One person should not be able to do both.",
      "If the platform's own pipeline can edit the checks, a bad change can loosen a control and its check in the same commit, and every run stays green.",
      "Expect it to fail early. A new namespace with no default-deny is the classic first finding.",
    ],
  },
  {
    kind: "statement",
    eyebrow: "Keeping them on",
    title: "A checker needs three answers",
    body: [
      "A check can hold, fail, or be unable to look. Fold \"could not look\" into \"nothing configured\" and a checker that cannot read its own config publishes a smaller, clean count.",
      "Treat an unreadable configuration as a failure; seeing less must never raise the number.",
    ],
    figure: "posture-answers",
    code: {
      lang: "rust",
      text: `// trimmed from posture.rs
struct Report {
    notes: Vec<String>,    // held: counted
    failures: Vec<String>, // a finding: pages
    info: Vec<String>,     // not checked
}

// unreadable config: a failure, not "empty"
let cfg = load(repo).map_err(|e| r.fail(
    format!("config unreadable: {e:#}"))).ok();`,
      copy: `// From posture.rs: the three answers. notes are counted as held,
// failures are findings (the run fails and pages), info is printed
// and never counted.
#[derive(Debug, Default, PartialEq, Eq)]
pub struct Report {
    /// Invariants that hold. Each one is counted.
    pub notes: Vec<String>,
    /// Invariants that do not. Each one is a finding.
    pub failures: Vec<String>,
    /// Things worth saying that are NOT invariants: "peer: none configured"
    /// on a one-host site. Printed, never counted, never published: a line
    /// that cannot fail must not be allowed to raise the number that holds
    /// (ADR-199).
    pub info: Vec<String>,
}

impl Report {
    pub fn note(&mut self, s: impl Into<String>) {
        self.notes.push(s.into());
    }
    pub fn fail(&mut self, s: impl Into<String>) {
        self.failures.push(s.into());
    }
    pub fn info(&mut self, s: impl Into<String>) {
        self.info.push(s.into());
    }
}

// From main.rs: one read of the site config, and an unreadable one
// is a failure, never an empty config.
    let cfg = match substrate_core::load(repo) {
        Ok(c) => Some(c),
        Err(e) => {
            r.fail(format!(
                "site config unreadable: every check that needs it was skipped: {e:#}"
            ));
            None
        }
    };
`,
    },
    more: ["ADR-206"],
    notes: [
      "The same rule applies to refusals: a firewall check counts a port as held only when the denied source is refused and the allowed source gets through.",
      "The usual cause is version skew: a checker one release behind its configuration cannot parse it. Make that a failure, and refuse to deploy configuration to a host on an older release.",
      "The checks are Rust, in the platform's own binary. Each is a pure function: it takes the JSON a `kubectl` read returned and records into a `Report`, so it is tested against fixtures with no cluster. The copy button gives the real `Report` type and the config read.",
      "On this platform a failed read of the cluster is a failure, not \"not checked\". `info` is for a host that cannot be reached: not evidence the control is broken, and not evidence it holds.",
    ],
  },
  {
    kind: "statement",
    eyebrow: "Keeping them on",
    title: "Test the path that delivers the bad news",
    body: [
      "A watcher that only notifies when it finds something can pass every day without ever running its notification step. The first day it has news is the first day that path is tested.",
      "`curl` without `-f` exits 0 on an HTTP error, and even `-f` cannot catch a typo in the destination. The only proof is a message read back from the other side.",
    ],
    figure: "notify-path",
    code: {
      lang: "sh",
      text: `# -f: an HTTP error exits non-zero
curl -fsS -d "1 finding" "$ALERTS" || exit 1

# daily, news or not: send a heartbeat
curl -fsS -d "beat $(date -I)" "$BEAT"

# ...and read it back from the other side
curl -fsS "$BEAT/json?poll=1&since=10m" \\
  | grep -q "beat $(date -I)" || alarm`,
      copy: `#!/usr/bin/env bash
ALERTS=https://ntfy.example.com/posture-alerts
BEAT=https://ntfy.example.com/posture-heartbeat
alarm() { echo "notifier path broken: no heartbeat read back" >&2; exit 1; }

# -f: an HTTP error exits non-zero
curl -fsS --max-time 10 -d "1 finding" "$ALERTS" || exit 1

# daily, news or not: send a heartbeat
curl -fsS --max-time 10 -d "beat $(date -I)" "$BEAT"

# ...and read it back from the other side
curl -fsS --max-time 10 "$BEAT/json?poll=1&since=10m" \\
  | grep -q "beat $(date -I)" || alarm
`,
    },
    more: ["ADR-099", "ADR-147"],
    notes: [
      "Exercise the notifier whether or not there is news. A daily heartbeat message you expect to see is cheap.",
      "The notifier is the component whose silent failure hides every other failure, so it deserves the most suspicion.",
    ],
  },
  {
    kind: "live",
    eyebrow: "An example",
    title: "One cluster's nightly run",
    body: "Not a screenshot: the latest run the platform published, read when this page loaded.",
    notes: [
      "This is what the assertions look like in practice. It is filled in when the page is served, so it shows whatever the run said last night, including a failure if there was one.",
    ],
  },
  {
    kind: "statement",
    eyebrow: "Keeping them on",
    title: "Then watch for silence",
    body: [
      "A scheduled check pages when it fails. If it never runs, nothing pages.",
      "A dead-man's switch turns silence into the alarm. The check reports \"I ran\" at the end of every run, pass or fail, and a separate system expects that report on a schedule. If it does not arrive in time, that system pages. The heartbeat earlier proves delivery; this one proves the check ran at all. The name comes from the handle a train driver has to keep holding: let go, and the brakes come on.",
      "On our sample platform, we're going to implement this soon.",
    ],
    figure: "deadman",
    notes: [
      "The switch has to live outside everything it watches: not in the cluster, not on the hosts the check runs on. Otherwise the outage that stops the check can stop the switch too.",
      "Report at the end of the run, after the result is published, so \"I ran\" means the whole path ran, not just the start of it.",
      "Set the deadline from the schedule plus a grace period: a nightly check might be given 26 hours.",
      "Write gaps like this down where people will see them. An undocumented gap is indistinguishable from an oversight. Until the switch exists, the gap is stated on the platform's own pages.",
    ],
  },
  {
    kind: "checks",
    eyebrow: "Take these home",
    title: "Check yours",
    checks: [
      { name: "Pod Security labels", cmd: CHECK.psa },
      { name: "Default-deny, both directions", cmd: CHECK.netpol },
      { name: "Who holds cluster-admin", cmd: CHECK.admin },
      { name: "Admission that fails open", cmd: CHECK.admission },
      { name: "Secrets still syncing", cmd: CHECK.secrets },
      { name: "Whose signature you accept", cmd: CHECK.signed },
    ],
    notes: [
      "Every command is read-only. The jq ones need jq; the last two need External Secrets Operator and Flux installed.",
    ],
  },
  {
    kind: "end",
    title: "Let's talk",
    body: ["Questions are welcome, and so are your stories: I would love to hear how your clusters handle this. Three to get us started:"],
    prompts: [
      "Which of the six is on in your cluster today, and how would you know if it turned off?",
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
        heading: "Upstream documentation",
        links: [
          { label: "Pod Security Admission", href: "https://kubernetes.io/docs/concepts/security/pod-security-admission/" },
          { label: "Network Policies", href: "https://kubernetes.io/docs/concepts/services-networking/network-policies/" },
          { label: "RBAC authorization", href: "https://kubernetes.io/docs/reference/access-authn-authz/rbac/" },
          { label: "ValidatingAdmissionPolicy", href: "https://kubernetes.io/docs/reference/access-authn-authz/validating-admission-policy/" },
          { label: "Encrypting Secret data at rest", href: "https://kubernetes.io/docs/tasks/administer-cluster/encrypt-data/" },
          { label: "Flux OCIRepository verification", href: "https://fluxcd.io/flux/components/source/ocirepositories/" },
        ],
      },
    ],
    notes: [
      "Ask the first question and wait. Silence for ten seconds is normal; someone will answer.",
      "If the room is quiet, go to the second prompt and offer one of your own traps first.",
      "Every slide's Read more points at a decision record. Members get those, and the source, free.",
    ],
  },
];
