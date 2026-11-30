import type { Claim } from "@/app/components/instrument";
import { site } from "@/site.config";

export const intro = {
  title: "Resiliency",
  paragraphs: ["There is no repair path. A node that is wrong is destroyed and built again from the declaration, then compared with the previous build so the only difference is the one that was meant. The tool that does this on a Tuesday afternoon is the one that would rebuild the estate after a fire."],
  rule: "Rebuilt, never repaired. If a rebuild has not been rehearsed, the recovery it promises does not exist.",
};

export const scorecard = [
  { n: site.stats.rebuilds, label: "full rebuilds from a declaration, each compared to the last" },
  { n: site.stats.rolls, label: "full rolls: every node rebuilt from the declaration, one at a time, without stopping the cluster" },
  { n: site.stats.restoreDrills, label: "restore drills passed: the state store, and a database volume with its files" },
  { n: site.stats.failureDomains, label: "failure domains, declared and labelled; the gate checks the label, not the intent" },
  { n: 1, label: "hypervisor whose loss means a rebuild, by decision, written down as such" },
];

export const principles = [
  { title: "Two tools, one path", body: "Day to day, a node change is a roll: rebuild one node from the declaration, wait for quorum and storage, then the next. The catastrophe tool is the same code without the loop. Both refuse to run unless they are a signed, released build." },
  { title: "The gate, not the operator, says when", body: "Between nodes, the gate asserts what the cluster's own status will not: quorum, every volume's replicas, and the placement rule that keeps two copies apart. If any of them does not hold, the roll stops before the next node." },
  { title: "What it cannot survive, in writing", body: "One hypervisor carries the quorum. Losing it means a rebuild from the declaration and the last backup. That was decided, because the alternative spent capacity on a case that is rehearsed instead." },
];

// A roll, as the tool performs it: one node at a time, every step a gate the
// tool asserts before the next. No coordinates: the steps are the same on any fleet.
export const roll = {
  title: "A roll, node by node",
  sub: "one node at a time · the operator watches, and is not asked for anything",
  steps: [
    { k: "Refuse if a volume would be orphaned", v: "If this node holds the last healthy replica of any volume, the roll stops before anything is destroyed." },
    { k: "Destroy the node", v: "There is no snapshot to fall back to. The declaration is the fallback." },
    { k: "Remove it from the state store and the cluster", v: "Its volumes are detached, so the workloads that mounted them move in seconds rather than after a timeout." },
    { k: "Rebuild it from the declaration", v: "The same rendered configuration as last time, compared byte for byte." },
    { k: "Readmit its storage", v: "The rebuilt node's disk returns under a new identity, with the same reservation." },
    { k: "Wait for quorum, then for every volume", v: "A cluster that has not absorbed one removal is not given a second." },
    { k: "Verify the version, and go again", v: "A wrong version halts the roll. After the last node, the nightly check runs against the result." },
  ] satisfies Claim[],
};

// Steps a roll takes so that no one has to. Each pairs what goes wrong
// without the step with what the step does; rendered with without/with labels.
export const attended = {
  title: "What a roll does so nobody has to",
  sub: "each is a step in the tool · a roll asks the operator for nothing",
  labels: ["without", "with"] as [string, string],
  fixes: [
    { title: "Probes run under the tool's own identity", was: "Under an operator's identity, a path the operator may not read makes a healthy state store look unhealthy.", now: "The tool carries its own scoped identity for every probe." },
    { title: "A rebuilt node's disk is readmitted", was: "Storage treats the rebuilt disk as a stranger and will not use it.", now: "Readmission is a step in the roll." },
    { title: "A destroyed node's volumes are detached first", was: "Its volumes stay attached until a controller times out, and the applications using them fail meanwhile.", now: "Detaching is a step before the rebuild." },
    { title: "Workloads declare their start order", was: "A rebuild starts everything at once and exposes any startup-order assumption.", now: "Each workload declares what it depends on." },
  ],
};

export const members = {
  title: "For members: what the roll gate checks, and why",
  body: "Each condition the gate checks between nodes, with its code and the decision record that explains it.",
};
