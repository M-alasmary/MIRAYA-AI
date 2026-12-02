// MIRAYA Core — Model Registry, Governance Engine and Model Calibration (evidence-driven learning) workflow
import { DEFAULT_PARAMS, cloneParams, getParam, withParam, CORE_VERSION } from './model.js';
import { MemoryAdapter } from './memory.js';
import { hashValue } from './rng.js';

export const REGISTRY_VERSION = 'registry-1.0.0';

export const MODEL_REGISTRY = [
  { modelId: 'MIRAYA-BHV', name: 'Behavioral choice model', version: '1.0.0', architecture: 'Additive random-utility model with heterogeneous taste multipliers; multinomial logit; two-stage group logit.',
    purpose: 'Compute synthetic customer choices and decompose them into interpretable utility components.', intendedUse: 'Hypothesis exploration and research prioritisation for telecom product teams.',
    prohibitedUse: 'Predicting or targeting real individuals; pricing decisions without validation; credit or eligibility decisions.', trainingMethodology: 'None — not trained. Coefficients set as illustrative assumptions.',
    calibrationMethodology: 'Not calibrated. Versioned updates only via the approved evidence workflow.', datasetProvenance: 'No dataset. Synthetic cohorts only.',
    evaluationMetrics: 'Mechanism tests (monotonic price, data, language, activation, competitor, congestion, group-size effects); reproducibility tests.',
    assumptions: 'Linear-additive utility; IIA within nests; Gumbel errors; influence-weighted group utility.', knownLimitations: 'Uncalibrated; IIA; no learning dynamics or word-of-mouth; reason codes reflect the model, not real motives.', approvalStatus: 'Approved for synthetic exploration only' },
  { modelId: 'MIRAYA-POP', name: 'Synthetic population generator', version: '1.0.0', architecture: 'Seeded hierarchical sampler (groups → members) with log-normal, beta and mixture distributions per preset.',
    purpose: 'Generate reproducible synthetic customer societies.', intendedUse: 'Scenario exploration.', prohibitedUse: 'Representing real population statistics.', trainingMethodology: 'None.', calibrationMethodology: 'None — preset distributions are illustrative.',
    datasetProvenance: 'Illustrative presets (data/presets.js).', evaluationMetrics: 'Determinism, schema validity, preset differentiation tests.', assumptions: 'See preset assumption list.', knownLimitations: 'Not sampled from any real population.', approvalStatus: 'Approved for synthetic exploration only' },
  { modelId: 'MIRAYA-FIN', name: 'Illustrative contribution model', version: '1.0.0', architecture: 'Per-line variable cost model (connectivity, activation, support, features, payment fees).',
    purpose: 'Distinguish revenue from contribution.', intendedUse: 'Relative comparison of candidates.', prohibitedUse: 'Profit forecasting; financial reporting.', trainingMethodology: 'None.', calibrationMethodology: 'None.',
    datasetProvenance: 'Illustrative coefficients (src/core/model.js).', evaluationMetrics: 'Unit tests of cost arithmetic.', assumptions: 'Variable costs only; no fixed, spectrum, marketing or tax costs.', knownLimitations: 'Contribution ≠ profit.', approvalStatus: 'Approved for synthetic exploration only' },
  { modelId: 'MIRAYA-SEG', name: 'Explainable segmentation', version: '1.0.0', architecture: 'Seeded k-means++ (k = 4) on 7 standardised features.', purpose: 'Describe behavioural clusters within a synthetic cohort.',
    intendedUse: 'Exploration.', prohibitedUse: 'Profiling real customers.', trainingMethodology: 'Unsupervised clustering on synthetic data at run time.', calibrationMethodology: 'N/A', datasetProvenance: 'Synthetic cohort of the experiment.',
    evaluationMetrics: 'Inertia; determinism.', assumptions: 'Euclidean distance on z-scores.', knownLimitations: 'Clusters describe synthetic data only — not validated segments.', approvalStatus: 'Approved for synthetic exploration only' },
  { modelId: 'MIRAYA-EVO', name: 'Constrained NSGA-II optimiser', version: '1.0.0', architecture: 'NSGA-II with constraint domination, SBX + uniform crossover, typed mutation, evaluation cache; random-search baseline.',
    purpose: 'Find feasible non-dominated product configurations.', intendedUse: 'Generate alternatives for human review.', prohibitedUse: 'Autonomous launch or pricing.', trainingMethodology: 'N/A', calibrationMethodology: 'N/A',
    datasetProvenance: 'Simulation outputs.', evaluationMetrics: 'Dominance correctness tests; hypervolume vs random search.', assumptions: 'Five declared objectives.', knownLimitations: 'Small budgets; stochastic search may miss optima.', approvalStatus: 'Approved for synthetic exploration only' },
  { modelId: 'MIRAYA-TRUTH', name: 'Evidence & uncertainty assessor', version: '1.0.0', architecture: 'Seeded cohort replication, one-at-a-time sensitivity, coverage and disparity analysis, rule-based evidence gate.',
    purpose: 'Assess evidence quality and enforce the customer-validation hold.', intendedUse: 'Decision governance.', prohibitedUse: 'Certifying products or compliance.', trainingMethodology: 'N/A', calibrationMethodology: 'N/A',
    datasetProvenance: 'Simulation outputs + registered evidence.', evaluationMetrics: 'Hold-enforcement tests.', assumptions: 'Synthetic-only evidence ⇒ hold.', knownLimitations: 'Cannot judge real-world validity of external research.', approvalStatus: 'Approved for synthetic exploration only' },
];

export const GOVERNANCE_REGISTRY = {
  system: { name: 'MIRAYA AI — Autonomous Telecom Innovation Laboratory (research prototype)', version: CORE_VERSION, owner: 'MIRAYA team (Team lead: Mohammed Alasmary)', status: 'Competition prototype — Telethon 2026', dataProcessed: 'Synthetic data only. No personal data is collected or processed.' },
  riskAssessment: [
    { risk: 'Synthetic results mistaken for real customer behaviour', likelihood: 'medium', impact: 'high', control: 'Mandatory TRUTH hold; synthetic labels on every view and export.' },
    { risk: 'Optimisation favours aggregate adoption over vulnerable subgroups', likelihood: 'medium', impact: 'medium', control: 'Underserved-subgroup objective; disparity warnings; ARENA consumer-protection challenger.' },
    { risk: 'Unvalidated parameter changes', likelihood: 'low', impact: 'high', control: 'Versioned parameters; human approval gate; historical experiments pinned to their version.' },
    { risk: 'Prompt injection via assistant or imported text', likelihood: 'medium', impact: 'medium', control: 'Deterministic intent router, whitelisted tools, bounded parameters, text-only rendering, import schema validation.' },
    { risk: 'Unbounded computation', likelihood: 'low', impact: 'low', control: 'Population cap 10,000; evaluation/time budgets; cancellable worker.' },
  ],
  incidentProcedure: ['Stop using affected outputs and record the incident in the audit log.', 'Notify the model owner.', 'Reproduce with the stored seed and model version.', 'Document root cause and corrective action before resuming.'],
  oversight: ['Human approval for model-parameter versions', 'Human decision for any research launch', 'No commercial authorization from synthetic results'],
};

const PKEY = 'miraya.registry.params.v1', LKEY = 'miraya.registry.learning.v1';

/** Versioned behavioral-parameter store. Old versions are never modified (historical reproducibility). */
export class ParamRegistry {
  constructor(adapter = new MemoryAdapter()) {
    this.a = adapter;
    if (!this._versions().length) this._write([{ version: DEFAULT_PARAMS.modelVersion, params: cloneParams(DEFAULT_PARAMS), parent: null, status: 'active', provenance: 'default illustrative assumptions', approvedBy: 'system default', createdAt: new Date(0).toISOString(), changeLog: [], hash: hashValue(DEFAULT_PARAMS) }]);
  }
  _versions() { try { const v = JSON.parse(this.a.getItem(PKEY) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; } }
  _write(v) { this.a.setItem(PKEY, JSON.stringify(v)); }
  list() { return this._versions(); }
  active() { return this._versions().find((v) => v.status === 'active') || this._versions()[0]; }
  get(version) { return this._versions().find((v) => v.version === version) || null; }
  activate(version, approver) {
    const vs = this._versions(); if (!vs.some((v) => v.version === version)) throw new Error('Unknown version');
    vs.forEach((v) => { v.status = v.version === version ? 'active' : (v.status === 'active' ? 'superseded' : v.status); }); this._write(vs);
    this._log({ action: 'ACTIVATE_VERSION', version, approver });
  }
  register(entry) { const vs = this._versions(); if (vs.some((v) => v.version === entry.version)) throw new Error('Version exists'); vs.push(entry); this._write(vs); }
  learningLog() { try { return JSON.parse(this.a.getItem(LKEY) || '[]'); } catch { return []; } }
  _log(e) { const l = this.learningLog(); l.push({ at: new Date().toISOString(), ...e }); this.a.setItem(LKEY, JSON.stringify(l.slice(-200))); }
}

/** Steps 1–3: ingest, verify provenance, identify affected assumptions. */
export function ingestFinding(finding, activeVersion) {
  const steps = [];
  const required = ['id', 'title', 'provenance', 'proposedUpdates'];
  const missing = required.filter((k) => finding[k] === undefined);
  if (missing.length) return { ok: false, steps: [{ step: 'ingest', ok: false, detail: `Missing fields: ${missing.join(', ')}` }] };
  steps.push({ step: 'ingest', ok: true, detail: `Finding ${finding.id} received.` });
  const isFixture = finding.provenance === 'synthetic-fixture';
  const provOk = isFixture || finding.provenance === 'approved-research';
  steps.push({ step: 'verify_provenance', ok: provOk, detail: isFixture ? 'Provenance: SYNTHETIC FIXTURE. Allowed only for workflow demonstration; resulting version is tagged fixture-derived and does not upgrade evidence class.' : provOk ? 'Provenance: approved research.' : 'Unknown provenance — rejected.' });
  if (!provOk) return { ok: false, steps };
  const affected = finding.proposedUpdates.map((u) => ({ path: u.path, current: getParam(activeVersion.params, u.path), proposed: u.to, rationale: u.rationale }));
  const bad = affected.filter((a) => typeof a.current !== 'number' || !Number.isFinite(a.proposed) || a.proposed <= 0 || a.proposed > a.current * 3);
  steps.push({ step: 'identify_assumptions', ok: !bad.length, detail: bad.length ? `Rejected out-of-range updates: ${bad.map((b) => b.path).join(', ')}` : `Affected parameters: ${affected.map((a) => `${a.path} ${a.current} → ${a.proposed}`).join('; ')}` });
  if (bad.length) return { ok: false, steps };
  return { ok: true, steps, affected, isFixture };
}

/** Step 4: build proposed parameter set. */
export function proposeUpdate(ingested, activeVersion, finding) {
  let p = cloneParams(activeVersion.params);
  for (const a of ingested.affected) p = withParam(p, a.path, a.proposed);
  const [maj, min] = activeVersion.version.split('.').map(Number);
  const version = `${maj}.${min + 1}.0${ingested.isFixture ? '-fixture' : ''}`;
  p.modelVersion = version;
  return { proposalId: `PR-${hashValue([finding.id, activeVersion.version]).slice(0, 6)}`, version, parent: activeVersion.version, params: p, findingId: finding.id, isFixture: ingested.isFixture, affected: ingested.affected, status: 'proposed' };
}

/** Steps 7–9: approval gate and registration (historical versions untouched). */
export function approveProposal(registry, proposal, approver, comparison) {
  if (!approver || String(approver).trim().length < 2) throw new Error('A named human approver is required.');
  registry.register({ version: proposal.version, params: proposal.params, parent: proposal.parent, status: 'approved', provenance: proposal.isFixture ? 'fixture-derived (demonstration only — not real evidence)' : 'approved research',
    approvedBy: String(approver).slice(0, 80), createdAt: new Date().toISOString(), changeLog: proposal.affected, comparison, hash: hashValue(proposal.params) });
  registry._log({ action: 'APPROVE_PROPOSAL', proposalId: proposal.proposalId, version: proposal.version, approver: String(approver).slice(0, 80), fixture: proposal.isFixture });
  return registry.get(proposal.version);
}
