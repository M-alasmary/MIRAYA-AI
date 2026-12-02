// MIRAYA Core — Knowledge Engine: lightweight typed property graph with retrieval / reasoning queries
import { COMPONENTS } from './products.js';
import { NEED_DEFS } from './needs.js';

export const KNOWLEDGE_VERSION = 'knowledge-1.0.0';
export const NODE_TYPES = ['SEGMENT', 'NEED', 'HYPOTHESIS', 'COMPONENT', 'OFFER', 'SCENARIO', 'CONSTRAINT', 'REASON', 'EXPERIMENT', 'RESEARCH', 'EVIDENCE'];

export class KnowledgeGraph {
  constructor() { this.nodes = new Map(); this.edges = []; this._edgeKeys = new Set(); }
  addNode(id, type, label, props = {}) {
    if (!NODE_TYPES.includes(type)) throw new Error(`Unknown node type ${type}`);
    const ex = this.nodes.get(id);
    if (ex) { Object.assign(ex.props, props); return ex; }
    const n = { id, type, label, props }; this.nodes.set(id, n); return n;
  }
  addEdge(from, rel, to, props = {}) {
    const key = `${from}|${rel}|${to}|${props.experiment || ''}`;
    if (this._edgeKeys.has(key)) return;
    if (!this.nodes.has(from) || !this.nodes.has(to)) throw new Error(`Edge endpoints missing: ${from} -${rel}-> ${to}`);
    this._edgeKeys.add(key); this.edges.push({ from, rel, to, props });
  }
  out(id, rel) { return this.edges.filter((e) => e.from === id && (!rel || e.rel === rel)); }
  in(id, rel) { return this.edges.filter((e) => e.to === id && (!rel || e.rel === rel)); }
  byType(type) { return [...this.nodes.values()].filter((n) => n.type === type); }
  stats() { const t = {}; for (const n of this.nodes.values()) t[n.type] = (t[n.type] || 0) + 1; const r = {}; for (const e of this.edges) r[e.rel] = (r[e.rel] || 0) + 1; return { nodes: this.nodes.size, edges: this.edges.length, byType: t, byRelation: r }; }

  /** Static domain knowledge: components ADDRESS needs. */
  seedDomain() {
    for (const [code, d] of Object.entries(NEED_DEFS)) this.addNode(`NEED:${code}`, 'NEED', d.label);
    for (const [id, c] of Object.entries(COMPONENTS)) {
      this.addNode(`COMPONENT:${id}`, 'COMPONENT', c.label, { slot: c.slot });
      for (const need of c.addresses) this.addEdge(`COMPONENT:${id}`, 'ADDRESSES', `NEED:${need}`);
    }
    return this;
  }

  /** Ingest one stored experiment record (summary form). */
  ingestExperiment(rec) {
    const ex = `EXPERIMENT:${rec.experimentId}`, seg = `SEGMENT:${rec.segment}`;
    this.addNode(ex, 'EXPERIMENT', rec.experimentId, { createdAt: rec.createdAt, preset: rec.preset, seed: rec.seed, modelVersion: rec.modelVersion });
    this.addNode(seg, 'SEGMENT', rec.segmentLabel || rec.segment);
    this.addEdge(ex, 'STUDIED', seg);
    for (const n of rec.needs || []) {
      this.addNode(`NEED:${n.code}`, 'NEED', n.label);
      this.addEdge(seg, 'HAS_NEED', `NEED:${n.code}`, { experiment: rec.experimentId, frequency: n.frequency, severity: n.severity });
    }
    for (const h of rec.hypotheses || []) {
      const hid = `HYPOTHESIS:${rec.experimentId}:${h.hypothesisId}`;
      this.addNode(hid, 'HYPOTHESIS', h.description, { status: h.evidenceStatus });
      this.addEdge(ex, 'SUPPORTS_HYPOTHESIS', hid, { experiment: rec.experimentId });
      this.addEdge(hid, 'CONCERNS', `NEED:${h.code}`);
      const rid = `RESEARCH:${h.suggestedResearchMethod}`;
      this.addNode(rid, 'RESEARCH', h.suggestedResearchMethod);
      this.addEdge(hid, 'REQUIRES_VALIDATION', rid);
    }
    for (const o of rec.offers || []) {
      const oid = `OFFER:${rec.experimentId}:${o.id}`;
      this.addNode(oid, 'OFFER', o.name, { config: o.config, adoption: o.adoption, contributionPer1k: o.contributionPer1k, role: o.role, feasible: o.feasible !== false });
      this.addEdge(ex, o.role === 'pareto' ? 'PRODUCED_PARETO' : 'TESTED', oid, { experiment: rec.experimentId, adoption: o.adoption });
      this.addEdge(oid, 'TARGETS', seg);
      for (const c of o.components || []) { if (this.nodes.has(`COMPONENT:${c}`)) this.addEdge(oid, 'CONTAINS', `COMPONENT:${c}`); }
    }
    for (const r of rec.reasons || []) {
      this.addNode(`REASON:${r.code}`, 'REASON', r.code);
      this.addEdge(`OFFER:${rec.experimentId}:${rec.candidateId}`, 'REJECTED_FOR', `REASON:${r.code}`, { experiment: rec.experimentId, share: r.dominantShare });
    }
    for (const s of rec.scenarios || []) {
      this.addNode(`SCENARIO:${s.id}`, 'SCENARIO', s.label);
      this.addEdge(`SCENARIO:${s.id}`, 'AFFECTS', seg, { experiment: rec.experimentId, candidateAdoption: s.adoption });
    }
    for (const v of rec.violations || []) {
      this.addNode(`CONSTRAINT:${v}`, 'CONSTRAINT', v);
      this.addEdge(ex, 'ENCOUNTERED_VIOLATION', `CONSTRAINT:${v}`, { experiment: rec.experimentId });
    }
    for (const q of rec.research || []) {
      const rid = `RESEARCH:${q.method}`; this.addNode(rid, 'RESEARCH', q.method);
      this.addEdge(ex, 'RECOMMENDS_RESEARCH', rid, { experiment: rec.experimentId, question: q.question, priority: q.priorityScore, parameter: q.parameter });
    }
    this.addNode('EVIDENCE:synthetic', 'EVIDENCE', 'Synthetic simulation evidence');
    this.addEdge(ex, 'HAS_EVIDENCE_CLASS', 'EVIDENCE:synthetic');
    return this;
  }

  // ---------- Retrieval & reasoning queries ----------
  /** Prior offers (from any experiment) containing a component that ADDRESSES the need, ranked by adoption. */
  offersAddressingNeed(needCode) {
    const comps = this.in(`NEED:${needCode}`, 'ADDRESSES').map((e) => e.from);
    const offers = new Map();
    for (const c of comps) for (const e of this.in(c, 'CONTAINS')) { const o = this.nodes.get(e.from); offers.set(o.id, { id: o.id, name: o.label, via: this.nodes.get(c).label, adoption: o.props.adoption, contributionPer1k: o.props.contributionPer1k }); }
    return [...offers.values()].sort((a, b) => (b.adoption ?? 0) - (a.adoption ?? 0));
  }
  /** Rejection reasons recurring across experiments for a segment. */
  recurringRejectionReasons(segment) {
    const agg = {};
    for (const e of this.edges.filter((x) => x.rel === 'REJECTED_FOR')) {
      const offer = this.nodes.get(e.from); if (!offer) continue;
      const targets = this.out(offer.id, 'TARGETS').map((t) => t.to);
      if (segment && !targets.includes(`SEGMENT:${segment}`)) continue;
      const code = this.nodes.get(e.to).label;
      (agg[code] ||= { code, experiments: new Set(), meanShare: 0, n: 0 });
      agg[code].experiments.add(e.props.experiment); agg[code].meanShare += e.props.share || 0; agg[code].n++;
    }
    return Object.values(agg).map((a) => ({ code: a.code, experiments: a.experiments.size, meanDominantShare: +(a.meanShare / a.n).toFixed(4) })).sort((a, b) => b.experiments - a.experiments || b.meanDominantShare - a.meanDominantShare);
  }
  experimentsForSegment(segment) {
    return this.in(`SEGMENT:${segment}`, 'STUDIED').map((e) => this.nodes.get(e.from)).map((n) => ({ id: n.label, ...n.props })).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  }
  /** Research activities linked to evidence gaps (hypotheses requiring validation + TRUTH recommendations). */
  researchForEvidenceGaps() {
    return this.byType('RESEARCH').map((r) => ({ method: r.label, hypotheses: this.in(r.id, 'REQUIRES_VALIDATION').length,
      recommendedBy: this.in(r.id, 'RECOMMENDS_RESEARCH').map((e) => ({ experiment: e.props.experiment, question: e.props.question, priority: e.props.priority })) }))
      .filter((r) => r.hypotheses || r.recommendedBy.length).sort((a, b) => (b.hypotheses + b.recommendedBy.length) - (a.hypotheses + a.recommendedBy.length));
  }
  /** Components known to address a need that appeared in feasible tested/Pareto offers. */
  feasibleComponents(needCode) {
    return this.in(`NEED:${needCode}`, 'ADDRESSES').map((e) => {
      const used = this.in(e.from, 'CONTAINS').map((x) => this.nodes.get(x.from)).filter((o) => o.props.feasible);
      return { component: this.nodes.get(e.from).label, id: e.from, feasibleOffers: used.length, bestAdoption: used.length ? Math.max(...used.map((o) => o.props.adoption ?? 0)) : null };
    }).sort((a, b) => b.feasibleOffers - a.feasibleOffers);
  }
  toJSON() { return { version: KNOWLEDGE_VERSION, nodes: [...this.nodes.values()], edges: this.edges }; }
}

export function buildGraph(records) {
  const g = new KnowledgeGraph().seedDomain();
  for (const r of records) { try { g.ingestExperiment(r); } catch (e) { /* skip malformed record, keep graph consistent */ } }
  return g;
}
