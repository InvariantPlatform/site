// The talk "Kubernetes Security Controls: What to Turn On, and How to Check
// It's Still On", as data. One entry per slide; the page composes them.
// Every incident is traced to the decision register (the ADR on the slide).
// Every check command was run read-only against the estate before it went in.
// No live counts here: the closing run is filled in by the Worker (ADR-194).
// Inline `code` in any string is rendered as code; there is no other markup.

export type FigureId =
  | "ships-open"
  | "psa-owners"
  | "egress-delay"
  | "authz-bypass"
  | "admission-pipeline"
  | "secrets-path"
  | "two-signers"
  | "posture-vantage"
  | "posture-answers";

export type Check = { cmd: string; read: string };

export type Slide =
  | { kind: "title"; notes: string[] }
  | {
      kind: "statement";
      eyebrow: string;
      title: string;
      body: string[];
      figure?: FigureId;
      rows?: { k: string; v: string }[];
      source?: string;
      check?: Check;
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
      code?: { lang: string; text: string };
      figure?: FigureId;
      notes: string[];
    }
  | {
      kind: "incident";
      n: number;
      name: string;
      mistake: string;
      story: string[];
      source: string;
      figure?: FigureId;
      check: Check;
      notes: string[];
    }
  | { kind: "live"; eyebrow: string; title: string; body: string; notes: string[] }
  | { kind: "checks"; eyebrow: string; title: string; checks: { name: string; cmd: string }[]; notes: string[] }
  | { kind: "end"; title: string; body: string[]; notes: string[] };

export const talk = {
  slug: "k8s-security-controls",
  title: "Kubernetes Security Controls",
  subtitle: "What to turn on, and how to check it's still on",
  speaker: "Brad Penney",
  example: "Worked example: Invariant Platform, a framework that proves a cluster's security posture every night.",
  description:
    "Kubernetes ships open: no pod security, every pod can reach every other, and cluster-admin in one kubeconfig. Six controls that close those gaps, from Pod Security Admission and default-deny network policies to signed deployments, using a real hardened cluster as the example. For each: what it stops, how to enable it, the mistake that leaves it off while looking on, and one read-only command to check your own cluster.",
};

const CHECK = {
  psa: String.raw`kubectl get namespace -L pod-security.kubernetes.io/enforce`,
  netpol: String.raw`kubectl get networkpolicy -A -o json | jq -r '.items[] | select(.spec.podSelector=={}) | "\(.metadata.namespace)\t\(.spec.policyTypes|join(","))"'`,
  admin: String.raw`kubectl auth whoami
kubectl get clusterrolebindings -o json | jq -r '.items[] | select(.roleRef.name=="cluster-admin") | .metadata.name + " -> " + ([.subjects[]? | .kind + ":" + .name] | join(","))'`,
  admission: String.raw`kubectl get validatingadmissionpolicies -o custom-columns=NAME:.metadata.name,FAILURE:.spec.failurePolicy
kubectl get validatingwebhookconfigurations,mutatingwebhookconfigurations -o json | jq -r '.items[] | .metadata.name as $n | .webhooks[] | select(.failurePolicy=="Ignore") | "\($n) \(.name)"'`,
  secrets: String.raw`kubectl get externalsecrets -A`,
  hostnet: String.raw`kubectl get pods -A -o json | jq -r '.items[] | select(.spec.hostNetwork==true) | .metadata.namespace + "/" + .metadata.name'`,
  tokens: String.raw`kubectl get pods -A -o json | jq -r '.items[] | select([.spec.volumes[]? | .projected.sources[]? | select(.serviceAccountToken)] | length > 0) | .metadata.namespace' | sort | uniq -c`,
  kubeconfig: String.raw`kubectl config view --raw -o json | jq -r '.users[] | select(.user["client-certificate-data"]) | .name + " " + .user["client-certificate-data"]' | while read -r n c; do printf '%s: %s\n' "$n" "$(printf %s "$c" | base64 -d | openssl x509 -noout -subject)"; done`,
  limits: String.raw`kubectl get limitrange -A`,
  signed: String.raw`kubectl get ocirepositories -A -o json | jq -c '.items[] | {ns: .metadata.namespace, provider: .spec.verify.provider, identities: ((.spec.verify.matchOIDCIdentity // []) | length)}'`,
};

export const slides: Slide[] = [
  {
    kind: "title",
    notes: [
      "Six controls. For each one: what it stops, the setting that turns it on, the way it looks on while it is off, and one read-only command to check your own cluster.",
      "Every incident in this talk happened on the cluster in the examples. Each is written up in the platform's decision register, and the ADR number is on the slide.",
    ],
  },
  {
    kind: "statement",
    eyebrow: "Where a cluster starts",
    title: "Kubernetes ships open",
    body: [
      "With no Pod Security label, a namespace admits a privileged pod.",
      "With no NetworkPolicy, every pod can reach every other pod, in and out.",
      "The first kubeconfig is often a `system:masters` certificate. RBAC never consults that group, and the certificate cannot be revoked.",
    ],
    figure: "ships-open",
    notes: [
      "None of these is a bug. Each is a default chosen so a new cluster works on the first try.",
      "The six controls close those three, and two more along the way: what the cluster stores, and what it is willing to run.",
    ],
  },
  {
    kind: "beats",
    eyebrow: "The thread through all six",
    title: "Configured is not the same as on",
    beats: [
      { k: "What it stops", v: "The attack or accident the control exists for." },
      { k: "How to turn it on", v: "The setting, in the manifest that owns it." },
      { k: "How it looks on while off", v: "Status green, config correct, nothing enforced." },
      { k: "Check yours", v: "One read-only command. Run it tonight." },
    ],
    notes: [
      "Each control here has at least one way to look on while it is off. That failure is the most useful part of each section, because it is the one a review does not catch.",
      "Every command in this talk is read-only. Run them with a viewer identity, not an admin one.",
    ],
  },
  {
    kind: "statement",
    eyebrow: "The hour",
    title: "Six controls, then the watcher",
    body: [],
    rows: [
      { k: "Pod Security Admission", v: "What a pod may ask for." },
      { k: "Default-deny NetworkPolicy", v: "Who a pod may talk to." },
      { k: "No standing cluster-admin", v: "Who may change the cluster." },
      { k: "Admission policy that fails closed", v: "The rules Pod Security does not cover." },
      { k: "Secrets from a manager, sealed at rest", v: "What the cluster stores." },
      { k: "Signed deployments", v: "What the cluster will run." },
    ],
    notes: [
      "Each control gets the same shape: turn it on, how it fails while looking on, one more lesson, and a command to run against your own cluster. Then the part most talks skip: checking that the controls are still on, and checking the checker.",
    ],
  },

  // 1. Pod Security Admission
  {
    kind: "control",
    n: 1,
    name: "Pod Security Admission",
    stops: "Privileged containers, host namespaces, hostPath mounts and root, refused at admission before the pod exists.",
    turnOn: [
      "Label every namespace `pod-security.kubernetes.io/enforce`.",
      "`restricted` for your own workloads. `baseline` with `warn: restricted` for vendored components, so an upstream release that adds a field cannot stop the component updating.",
      "`privileged` only where it is earned, with the reason in the manifest. Label those too: an unlabelled namespace and a deliberately permissive one look identical.",
    ],
    code: {
      lang: "yaml",
      text: `apiVersion: v1
kind: Namespace
metadata:
  name: payments
  labels:
    pod-security.kubernetes.io/enforce: restricted
    pod-security.kubernetes.io/warn: restricted`,
    },
    notes: [
      "Built in since Kubernetes 1.25. No controller to install.",
      "Here, three tiers: restricted where the workload is ours, baseline where an upstream manifest fills the namespace, privileged where the component programs the host or manipulates block devices. Every namespace carries a label, so a privileged one is a visible decision with its reason next to it (ADR-057, ADR-062).",
    ],
  },
  {
    kind: "incident",
    n: 1,
    name: "Pod Security Admission",
    mistake: "Labels set somewhere other than the file that declares the Namespace.",
    story: [
      "The labels were applied by hand. Git declared the same Namespaces bare, and Flux reconciled the labels away three minutes later. At discovery, eight namespaces had no Pod Security labels.",
      "The obvious fix was worse: a second file that adds the labels. Two Kustomizations then own one Namespace, each reconcile undoes the other, and both report `Ready=True` throughout.",
      "A label also does not re-check pods already running, so a clean dry-run says nothing about them.",
    ],
    source: "ADR-062, ADR-063",
    figure: "psa-owners",
    check: {
      cmd: CHECK.psa,
      read: "A blank in the last column is a namespace with no policy. Type `namespace`, not `ns`: a CRD can make the short name ambiguous.",
    },
    notes: [
      "The rule that held: one object, one owner. Labels live in the file that declares the Namespace. An admission policy now denies any namespace created without an enforce label, so the mistake cannot be committed (ADR-063, ADR-068).",
      "The nightly check counts every namespace with an enforce label and fails the run if one is missing.",
    ],
  },
  {
    kind: "statement",
    eyebrow: "Control 1 of 6 · measure it",
    title: "Prove it by attempting a violation",
    body: [
      "Two readings gave confident wrong answers. A server-side dry-run of the labels warned on every namespace; the warning was that `ns` had become ambiguous with a CRD, not anything about pods.",
      "With `namespace` spelled out, the dry-run called every namespace clean, including one running 50 privileged containers. Enforcement applies to pods created after the label. Running pods are not re-evaluated.",
      "What worked: submit pods that must be refused, and read the refusal. A privileged pod and a plain busybox pod were both `Forbidden` in a restricted namespace.",
      "Layers run in order. Pod Security rejects a pod before any ValidatingAdmissionPolicy sees it, so testing an inner rule means satisfying the outer ones first.",
    ],
    source: "ADR-062, ADR-068",
    notes: [
      "The only reliable method was evaluating the pod specs themselves against the restricted profile. Both wrong answers were plausible enough to act on (ADR-062).",
      "If you run a violation test, do it in a scratch namespace with an admin identity, deliberately. It is a write, and every command on these slides is not.",
    ],
  },

  // 2. Default-deny NetworkPolicy
  {
    kind: "control",
    n: 2,
    name: "Default-deny NetworkPolicy, both directions",
    stops: "Lateral movement. With egress denied too: exfiltration, a second-stage download, a command channel. Egress is what turns a foothold into a dead end.",
    turnOn: [
      "One default-deny per namespace: `podSelector: {}` and `policyTypes: [Ingress, Egress]`.",
      "Then allow by listing. The DNS allow goes in the same manifest as the deny.",
      "Your CNI has to enforce NetworkPolicy. The API accepts the objects either way.",
    ],
    code: {
      lang: "yaml",
      text: `apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: default-deny
spec:
  podSelector: {}
  policyTypes: [Ingress, Egress]`,
    },
    notes: [
      "Ingress policy is the half most clusters have. Egress is the half that matters after a compromise, and it is the half most often skipped (ADR-056).",
      "kube-system gets the same treatment, with one policy per component (ADR-061, ADR-067).",
    ],
  },
  {
    kind: "incident",
    n: 2,
    name: "Default-deny NetworkPolicy",
    mistake: "Testing a policy against pods that are already running.",
    story: [
      "The first egress policies allowed DNS and HTTPS. cert-manager kept working, so they looked right. A fresh probe pod under the same policy could not reach the API server.",
      "NetworkPolicy does not tear down established connections. cert-manager's watch streams survived, and the failure was scheduled for its next restart: days later, during an unrelated node drain.",
      "Here the API server is a host process behind the control-plane address. No pod or namespace selector can match it; the allow had to be an `ipBlock`.",
    ],
    source: "ADR-060",
    figure: "egress-delay",
    check: {
      cmd: CHECK.netpol,
      read: "Compare with `kubectl get namespace`. A namespace missing from this list has no default-deny. `Ingress` alone is half the control.",
    },
    notes: [
      "A policy that breaks things immediately gets reverted. One that breaks them next Tuesday gets debugged from scratch, with nothing pointing back at the change.",
      "The rule now: validate every policy from a fresh pod. Restart the workload, or probe from a new one.",
      "Also found in the same pass: a vendored policy named allow-egress that was `egress: [{}]`, which allows everything under a name that reads like a rule.",
    ],
  },
  {
    kind: "statement",
    eyebrow: "Control 2 of 6 · kube-system",
    title: "Three traps in kube-system",
    body: [
      "kube-system gets a policy per component, not a namespace default-deny. A blanket deny would cover components added later whose traffic nobody has analysed.",
    ],
    rows: [
      { k: "Host-network pods are exempt", v: "No NetworkPolicy applies to a pod on the host network. kube-proxy, the CNI and MetalLB's speakers were out of reach, which bounded the risk." },
      { k: "A tunnel agent is a proxy", v: "konnectivity-agent forwards logs, exec and webhook calls onward. Allowing only its own connection broke all three, on every controller." },
      { k: "Same-node DNS looks like flakiness", v: "On the nodes hosting a DNS replica, replies and hairpin traffic failed about half the time. It looked like noise; it was a policy fault on those nodes and no others." },
      { k: "One random node proves nothing", v: "A check whose pod lands wherever the scheduler puts it turns a per-node fault into an intermittent one. Probe every node." },
    ],
    source: "ADR-061",
    check: {
      cmd: CHECK.hostnet,
      read: "These pods are outside every NetworkPolicy you write. Each one should have a reason.",
    },
    notes: [
      "The DNS fault had two causes. Same-node replies are not tracked as established, so a restrictive egress denies them. And a query load-balanced to a replica on its own node is source-translated to the node address, which a `namespaceSelector` never matches.",
      "The general lesson: a `namespaceSelector` ingress rule is incomplete for any Service whose backends can share a node with their clients.",
    ],
  },

  // 3. No standing cluster-admin
  {
    kind: "control",
    n: 3,
    name: "No standing cluster-admin",
    stops: "A single stolen kubeconfig being the security boundary of the cluster.",
    why: "`system:masters` is hardcoded into the authorizer. RBAC is never consulted, no binding can constrain it, and a client certificate cannot be revoked short of rotating the cluster CA.",
    turnOn: [
      "A named identity per person, issued through the CSR API. The username is the certificate's common name.",
      "A permanent read-only binding that excludes Secrets. Reading a Secret is holding what it protects.",
      "Write access as an event: a ClusterRoleBinding with an expiry, removed by a reaper that runs inside the cluster.",
      "`system:masters` kept for break-glass, off the daily path.",
    ],
    figure: "authz-bypass",
    notes: [
      "Kubernetes has no TTL on a binding, so the expiry is an annotation and the reaper enforces it every two minutes. It also deletes any grant with no expiry, so a binding made by hand cannot become permanent (ADR-065).",
      "The reaper runs in the cluster because the laptop that asked for elevation is the thing most likely to be asleep when the grant should end.",
      "Every grant records who asked, from where, and why (ADR-136).",
    ],
  },
  {
    kind: "incident",
    n: 3,
    name: "No standing cluster-admin",
    mistake: "A control that removes privilege depends on something that can disappear.",
    story: [
      "The grant reaper ran on a public kubectl image. The image was removed from Docker Hub.",
      "The CronJob went to `ImagePullBackOff`, the expired grant stayed active, and `kubectl get cronjob` showed it scheduled.",
      "Rewritten to call the API directly, on the Python standard library. A control that expires privilege must not depend on a third-party image staying published.",
    ],
    source: "ADR-065",
    check: {
      cmd: CHECK.admin,
      read: "If your groups include `system:masters`, you hold a credential nothing can revoke. The second command lists every subject bound to cluster-admin.",
    },
    notes: [
      "Stated plainly, because someone will ask: anything that can create a pod can mount any ServiceAccount token in that namespace. Just-in-time admin buys attribution and revocation, not containment against a determined operator (ADR-065).",
      "What the grant withholds is the machinery that makes escalation quiet and permanent: writing RBAC, impersonation, approving CSRs, admission objects.",
      "The nightly check compares cluster-admin subjects with a known list and fails on an expired grant still outstanding.",
    ],
  },
  {
    kind: "statement",
    eyebrow: "Control 3 of 6 · the token in every pod",
    title: "Every pod gets a credential unless told not to",
    body: [
      "Kubernetes mounts a ServiceAccount token into every pod by default. The audit found one in 78 of 78 pods. For a workload that never calls the API, the token turns a container compromise into cluster credentials.",
      "Turn it off twice: `automountServiceAccountToken: false` in the pod spec, and on the `default` ServiceAccount of every namespace you author, so a workload added later that forgets is not handed one.",
      "The default ServiceAccounts are created by the API server. If GitOps prunes the file that patched them, they come back with automounting on, and nothing shows a change.",
    ],
    source: "ADR-068",
    check: {
      cmd: CHECK.tokens,
      read: "Pods that mount a token, per namespace. A controller that calls the API needs one. A web server does not.",
    },
    notes: [
      "Check the mounted volume, not the pod field. A pod spec that says nothing inherits the ServiceAccount's setting, so a query on `automountServiceAccountToken` alone counts pods that have no token at all.",
      "Anything that needs the API declares its own ServiceAccount and asks for the token. That is the right way round.",
    ],
  },
  {
    kind: "statement",
    eyebrow: "Control 3 of 6 · the copies",
    title: "The break-glass you forgot you had",
    body: [
      "With no standing admin in the cluster, an audit of the operator's own workstation found 15 live `system:masters` certificates: the break-glass context, an orphaned user entry, and ten kubeconfig backup files, many readable by any local user.",
      "The provisioner rewrote the admin kubeconfig, with a backup copy, after every roll and rebuild. A client certificate cannot be revoked, so each copy was a year-long admin credential.",
      "Now the break-glass credential lives in a secret manager the cluster has no identity in, fetched for one command and scrubbed after.",
    ],
    source: "bug-244",
    check: {
      cmd: CHECK.kubeconfig,
      read: "The subject of every client certificate in your kubeconfig. `O=system:masters` is one nothing can revoke. Then look in `~/.kube` for backup files.",
    },
    notes: [
      "The cluster side was done. The credential that bypassed those controls was sitting in a home directory, multiplied by every rebuild.",
      "Still open, and said so: the roll should mint a short-lived certificate and stop writing backups.",
    ],
  },

  // 4. Admission policy that fails closed
  {
    kind: "control",
    n: 4,
    name: "Admission policy that fails closed",
    stops: "What Pod Security does not judge: a container with no memory limit, an image tag that can move, a namespace created with no Pod Security label.",
    turnOn: [
      "`ValidatingAdmissionPolicy` with CEL runs inside the API server. There is no webhook to deploy, keep alive, or lose.",
      "`failurePolicy: Fail`. `Deny` for namespaces you author, `Warn` and `Audit` for vendored ones, so an upstream bump is not blocked where nobody looks.",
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
    notes: [
      "The expression on the slide is from the platform's own policy. The full file also refuses `:latest` and implicit tags.",
      "A webhook engine adds a component the API server must reach before it accepts a write. That is a circular dependency, and the usual escape from it is `failurePolicy: Ignore` (ADR-058).",
    ],
  },
  {
    kind: "incident",
    n: 4,
    name: "Admission policy that fails closed",
    mistake: "`failurePolicy: Ignore`.",
    story: [
      "A MutatingAdmissionPolicy was meant to spread two DNS primaries across hypervisors. An operator upgrade recreated both pods.",
      "The policy never fired. `Ignore` swallowed the reason, as designed, and both primaries landed on one node with a spread constraint attached, looking configured.",
      "\"A policy that fails open is a policy that can be absent without a symptom.\" A gate that checked where the pods were, not what was configured, is what would have caught it.",
    ],
    source: "ADR-139, ADR-145, ADR-148",
    check: {
      cmd: CHECK.admission,
      read: "Every policy should read `Fail`. Any line from the second command is a webhook that steps aside when it cannot answer. Some should; know which ones.",
    },
    notes: [
      "The fix was to delete the policy and state the property on the resource that owns the Deployments, with `whenUnsatisfiable: DoNotSchedule` (ADR-148).",
      "The lesson that carried over: when a control can be absent without a symptom, check the outcome it exists for. Here that is where the replicas run.",
    ],
  },
  {
    kind: "statement",
    eyebrow: "Control 4 of 6 · layers",
    title: "Defaults first, then the rule",
    body: [
      "Mutating admission runs before validating admission. A LimitRange fills in requests and limits, then the policy checks them: a pod submitted with no resources at all comes out with a memory limit and passes.",
      "So in namespaces you author, `Deny` cannot fire on a pod that only forgot its limits. In vendored namespaces the same rule runs as `Warn` and `Audit`, and it surfaced 84 containers with no limit without breaking an upgrade.",
      "A policy in audit mode is a report. It counts as a control only where it denies.",
    ],
    source: "ADR-068",
    check: {
      cmd: CHECK.limits,
      read: "A namespace with no LimitRange has no defaults. A pod that omits its limits runs without them, unless a policy refuses it.",
    },
    notes: [
      "Measured: a pod submitted to an authored namespace with no `resources` came out with requests of 10m and 64Mi and limits of 500m and 256Mi, and was admitted (ADR-068).",
      "The nightly check counts only policies bound with `Deny`. Warn and Audit are information, not enforcement.",
    ],
  },

  // 5. Secrets
  {
    kind: "control",
    n: 5,
    name: "Secrets from a manager, sealed at rest",
    stops: "A static token sitting in the cluster, and an etcd snapshot that reads like a password list.",
    turnOn: [
      "External Secrets Operator against an external manager, authenticating with its own ServiceAccount token. No long-lived token for the manager is stored in the cluster.",
      "kube-apiserver `--encryption-provider-config`: `secretbox` first, `identity` last.",
      "An audit policy that records who read a Secret, never what it said.",
    ],
    code: {
      lang: "yaml",
      text: `apiVersion: apiserver.config.k8s.io/v1
kind: EncryptionConfiguration
resources:
  - resources: [secrets]
    providers:
      - secretbox:
          keys: [{name: key1, secret: <32 random bytes, base64>}]
      - identity: {}`,
    },
    notes: [
      "One bootstrap credential remains by necessity: the registry pull secret Flux needs to fetch its artifact before the secrets operator exists (ADR-024).",
      "`secretbox` rather than `aescbc`, the weaker construction, or `aesgcm`, which needs rotation every two hundred thousand or so writes under a static key (ADR-066).",
      "The encryption key is the only way to read your own Secrets after a restore. It must be the same on every controller and survive a rebuild.",
      "The audit policy logs Secret access at Metadata: who and when. The body of a Secret request is the secret.",
    ],
  },
  {
    kind: "incident",
    n: 5,
    name: "Secrets at rest",
    mistake: "Working backups.",
    story: [
      "Secrets were stored in etcd as plaintext. The nightly job shipped etcd snapshots offsite, so the backups that worked were the largest exposure on the cluster.",
      "Two ways to look on while off: list `identity` first and encryption is disabled while the file looks right. And encryption applies on write, so every Secret stored before it stays plaintext until it is rewritten.",
      "Encryption at rest cannot be seen from kubectl. Check the flags of the running kube-apiserver on a control-plane node, not the config file.",
    ],
    source: "ADR-066",
    figure: "secrets-path",
    check: {
      cmd: CHECK.secrets,
      read: "Every row should read `SecretSynced` and `True`. A revoked credential leaves the old Secret in place, looking fine. The status column is what changes.",
    },
    notes: [
      "After enabling encryption, rewrite every Secret so the existing ones are sealed too: `kubectl get secrets -A -o json | kubectl replace -f -`. That one is a write. Run it deliberately, as admin, once.",
      "The nightly check fails the run if any ExternalSecret stops syncing.",
    ],
  },
  {
    kind: "statement",
    eyebrow: "Control 5 of 6 · the audit log",
    title: "Who read the Secret, never what it said",
    body: [
      "The first matching rule wins, so the order is the policy.",
    ],
    rows: [
      { k: "Secrets, ConfigMaps, token reviews", v: "Metadata: who and when. The body is the secret." },
      { k: "RBAC objects and CSRs", v: "Request and response: how they got that access." },
      { k: "exec, attach, port-forward", v: "Request and response: code execution inside the cluster." },
      { k: "Control-plane reads, health checks", v: "None: the chatter that would bury everything above." },
      { k: "Every other write", v: "Request and response, in full." },
    ],
    source: "ADR-066",
    notes: [
      "The log goes to stdout and the journal, not a file. These nodes run an immutable OS, and an audit path that fails to write looks like an audit log.",
      "Before this existed, every action carried the same shared admin name. Named identities and an audit log are what make attribution possible in both directions.",
    ],
  },

  // 6. Signed deployments
  {
    kind: "control",
    n: 6,
    name: "Signed deployments",
    stops: "The cluster running whatever the registry hands it.",
    turnOn: [
      "Reconcile a signed OCI artifact, not a branch: a Flux `OCIRepository` with `spec.verify`.",
      "Pin who signed it. `matchOIDCIdentity` with the issuer and the subject of one CI workflow.",
      "Ship the tooling the same way. Here the provisioner is a signed release, and the installer checks the signer's identity before it runs.",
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
    notes: [
      "With Flux on OCI, a git push is not a deploy. The cluster changes when the one workflow publishes a signed artifact, and not before (ADR-019, ADR-069).",
      "The artifact is private as well as signed. Verification answers who built it; privacy answers who can read the configuration at all.",
    ],
  },
  {
    kind: "incident",
    n: 6,
    name: "Signed deployments",
    mistake: "`provider: cosign` with no identity.",
    story: [
      "Without `matchOIDCIdentity`, cosign accepts any valid Sigstore signature, including one an attacker made with their own GitHub account. The subject pin is the entire control.",
      "And `spec.verify` can be deleted without breaking anything. Flux keeps reconciling, unverified.",
      "So the nightly check fails the run if verification is gone, if the identity pin is gone, or if `SourceVerified` is not `True`.",
    ],
    source: "ADR-094",
    figure: "two-signers",
    check: {
      cmd: CHECK.signed,
      read: "`identities: 0` beside `provider: cosign` means anyone's signature passes. No `provider` at all means nothing is verified.",
    },
    notes: [
      "The three failures are checked in order, weakest last: no verification, verification that accepts anyone, verification configured but not passing.",
      "The same ADR found the identity hardcoded in two renderers. They agreed with each other, so the check comparing them passed. Agreement between two copies is not correctness.",
    ],
  },
  {
    kind: "statement",
    eyebrow: "Control 6 of 6 · the hosts",
    title: "Push access must not be root",
    body: [
      "A draft timer on the hypervisors fetched the repository and reset a clone. A root timer that pulls from git and runs what it finds makes push access to the repository root on the host. It was withdrawn before it shipped.",
      "The cluster already refused any artifact not signed by one workflow. A git-pulling host tier would have been the weaker path into the same estate.",
    ],
    rows: [
      { k: "A merged malicious change", v: "git: runs as root on the next tick. Signed artifact: must also be published and signed by the pinned workflow." },
      { k: "What the host needs", v: "git: credentials. Signed artifact: a read-only registry pull." },
      { k: "What the host runs", v: "git: whatever HEAD is now. Signed artifact: the version it is pinned to." },
    ],
    source: "ADR-101",
    notes: [
      "One trust model for the cluster and the hosts, not two. The host tier verifies its release the way the cluster verifies its configuration.",
      "Pinning is the row that matters most: a bad publish does not deploy itself. Someone moves the pin, deliberately.",
    ],
  },

  // Close
  {
    kind: "statement",
    eyebrow: "What ties the six together",
    title: "Prove it every night, from outside",
    body: [
      "A process on the hosts, outside the cluster, with an identity that can only read, asserts each property every night.",
      "A failure pages. Every run is published, failures included.",
      "It failed on its first run: a namespace created minutes earlier with no default-deny. Every preventive control was working.",
    ],
    figure: "posture-vantage",
    notes: [
      "Everything before this slide is preventive. None of it notices when it stops being true, and two of the incidents were found only because someone happened to look (ADR-073).",
      "Read-only by construction. A monitor that needs cluster-admin is a monitor that runs as root forever.",
      "It runs outside the cluster because a check inside the cluster cannot report that the cluster is gone.",
    ],
  },
  {
    kind: "statement",
    eyebrow: "The checker is a control too",
    title: "A smaller count is not a clean one",
    body: [
      "The public site read \"10 of 10 invariants hold\", no findings. One host was a release behind and could not parse its own configuration.",
      "It turned every failed read into \"nothing configured\" and published a smaller, clean count.",
      "Now an unreadable configuration is a failure. A firewall port counts as held only when the allowed source is also seen to connect.",
    ],
    figure: "posture-answers",
    notes: [
      "A check has three answers, not two: it holds, it fails, or it could not look. \"Could not look\" is printed and left out of the count. An unreadable configuration is a failure, because seeing less must never raise the number (ADR-206).",
    ],
  },
  {
    kind: "statement",
    eyebrow: "Who watches the watcher",
    title: "Ten green runs",
    body: [
      "A daily job checked every vendored component against upstream and opened a pull request for each bump. It reported success ten days running.",
      "Then it had a bump to deliver, and failed: a repository setting blocked it from opening pull requests. Every earlier run had found nothing, so the delivery path had never once run.",
      "A watcher whose output is a notification exercises the notifier whether or not it has news.",
    ],
    source: "ADR-147",
    notes: [
      "The finding is the ten green runs. Each reported success about a capability the job did not have.",
    ],
  },
  {
    kind: "statement",
    eyebrow: "Who watches the watcher",
    title: "The notifier that could not report its own failure",
    body: [
      "Every alert went out through one script calling `curl` without `-f`. An HTTP error exited 0, systemd logged `Finished`, and nothing was delivered. A total alerting outage looked like a quiet night.",
      "`-f` fixes the exit code. It does not catch a typo in the topic: a correct publish to a place nobody reads returns 200. The only proof is to publish, then read the message back.",
    ],
    source: "ADR-099",
    notes: [
      "This is the one component whose silent failure hides every other component's failure. It is tested and mutation-checked now, with a fallback channel so a message is not lost when the transport is down.",
    ],
  },
  {
    kind: "statement",
    eyebrow: "It says FAIL, and has",
    title: "Launch day: a finding, published",
    body: [
      "On the morning of the public launch, the nightly run failed and paged: one volume had copies on only one hypervisor.",
      "The volume was attached for about a minute in every thirty. Each attach started a rebuild on the other hypervisor, and each detach threw the half-built copy away. Longhorn's offline rebuilding is off by default.",
      "Fixed declaratively the same day, and verified when the rebuilt copy reported healthy. A storage finding, not a security one, and it went on the public strip like any other.",
    ],
    source: "bug-245, ADR-193",
    notes: [
      "A status page that only ever shows green tells a reader nothing. This one showed the failure on the day it mattered most for it to look good.",
    ],
  },
  {
    kind: "live",
    eyebrow: "Not a screenshot",
    title: "The latest run",
    body: "Published by the host that ran it, read from the edge when this page loads. A check that only ever says ok is not a check; this one can say FAIL, and has.",
    notes: [
      "This panel is filled in when the page is served, from the document the nightly run published. If the run fails tonight, this slide shows the failure.",
    ],
  },
  {
    kind: "statement",
    eyebrow: "Known gap",
    title: "Silence does not page",
    body: [
      "If the nightly check never runs, nothing pages. The status strip turns amber after 26 hours without a run, but someone has to look.",
      "The fix is a dead-man's switch that lives outside both the cluster and the hosts. It is not built, and it is written down as a gap.",
    ],
    notes: [
      "Say the gap before the audience finds it. An undocumented gap is indistinguishable from an oversight.",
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
    title: "Questions",
    body: [
      "Each control here has a decision record behind it, with the incident in full.",
      "Members read the register and the source, free.",
    ],
    notes: [],
  },
];
