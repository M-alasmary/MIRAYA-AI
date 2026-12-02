// MIRAYA — the eight autonomous intelligence agents.
// Each agent has a typed contract (requires / produces), a version, real computational logic in MIRAYA Core,
// and returns an explainable summary. The orchestrator validates contracts before and after each run.
import { generatePopulation, summarizePopulation, segmentPopulation } from '../core/population.js';
import { discoverNeeds, generateHypotheses } from '../core/needs.js';
import { generateProducts } from '../core/genesis.js';
import { normalizeOffer, validateOffer, componentsOf, describeOffer } from '../core/products.js';
import { compareScenarios } from '../core/multiverse.js';
import { simulateExperience, runMarket } from '../core/simulation.js';
import { runArena } from '../core/adversarial.js';
import { evolve, preferencePick, OBJECTIVES } from '../core/optimization.js';
import { assessEvidence } from '../core/evidence.js';
import { getCatalog } from '../../data/catalog.js';
import { resolveScenario } from '../../data/scenarios.js';
import { round } from '../core/stats.js';

const pct = (x) => `${(x * 100).toFixed(1)}%`;

export const AGENTS = [
  {
    id: 'WORLD', name: 'Autonomous Customer Society Engine', version: '1.0.0', requires: ['config'], produces: ['population', 'populationSummary', 'segmentation', 'catalog'],
    purpose: 'Generate a seeded synthetic society of customer digital twins organised in groups.',
    run(s) {
      const c = s.config;
      const population = generatePopulation({ preset: c.preset, size: c.size, seed: c.seed, overrides: c.overrides });
      const catalog = getCatalog(population.meta.catalog).map(normalizeOffer);
      const populationSummary = summarizePopulation(population);
      const segmentation = segmentPopulation(population, 4);
      return { out: { population, populationSummary, segmentation, catalog },
        summary: `Generated ${populationSummary.n} synthetic twins in ${populationSummary.groups} groups (median budget ${populationSummary.budget.p50} SAR, ${pct(populationSummary.esimShare)} eSIM-capable); ${segmentation.k} behavioural clusters.` };
    },
  },
  {
    id: 'RADAR', name: 'Autonomous Customer Needs Discovery Engine', version: '1.0.0', requires: ['population', 'catalog'], produces: ['radar', 'hypotheses'],
    purpose: 'Find recurring mismatches between twin requirements and the baseline catalog; generate research hypotheses.',
    run(s) {
      const radar = discoverNeeds(s.population, s.catalog, s.primaryScenario, s.params);
      const hypotheses = generateHypotheses(radar, s.population);
      const top = radar.needs[0];
      return { out: { radar, hypotheses }, summary: `Discovered ${radar.needs.length} potential needs; top: ${top ? `${top.label} (${pct(top.frequency)}, severity ${top.severity})` : 'none'}; ${hypotheses.length} hypotheses.` };
    },
  },
  {
    id: 'GENESIS', name: 'Autonomous Telecom Product Innovation Engine', version: '1.0.0', requires: ['population', 'radar', 'catalog'], produces: ['genesis', 'candidate'],
    purpose: 'Translate needs into typed product configurations via rules, constraints and simulation-scored search.',
    run(s) {
      const genesis = generateProducts({ popl: s.population, radar: s.radar, catalog: s.catalog, params: s.params, memoryHint: s.memoryHint });
      if (!genesis.candidates.length) throw Object.assign(new Error('GENESIS produced no feasible candidate.'), { code: 'NO_FEASIBLE_CANDIDATE' });
      let base = genesis.candidates.find((c) => c.id === s.config.candidateId) || genesis.candidates[0];
      let candidate = normalizeOffer(base);
      if (s.config.candidatePatch && Object.keys(s.config.candidatePatch).length) {
        const p = s.config.candidatePatch;
        candidate = normalizeOffer({ ...candidate, ...p, activation: { ...candidate.activation, ...(p.activation || {}) }, origin: 'user-configured', name: candidate.name });
        const v = validateOffer(candidate, s.params);
        if (!v.valid) throw Object.assign(new Error(`Configured offer violates constraints: ${v.violations.map((x) => `${x.code} (${x.message})`).join('; ')}`), { code: 'INVALID_CANDIDATE', violations: v.violations });
      }
      return { out: { genesis, candidate }, summary: `${genesis.candidates.length} feasible candidates (${genesis.rejected.length} rejected). Selected "${candidate.name}": ${describeOffer(candidate)}.` };
    },
  },
  {
    id: 'MULTIVERSE', name: 'Alternative Market Simulation Engine', version: '1.0.0', requires: ['population', 'catalog', 'candidate'], produces: ['multiverse', 'experience'],
    purpose: 'Compare baseline vs candidate across market scenarios with common random numbers.',
    run(s) {
      const ids = [s.primaryScenario, ...s.config.scenarios.filter((x) => x !== s.primaryScenario.id).map((x) => resolveScenario(x))];
      const multiverse = compareScenarios(s.population, s.catalog, s.candidate, ids, s.params, { replicates: s.config.replicates });
      const ci = multiverse.primary.alternatives.findIndex((a) => a.id === s.candidate.id);
      const experience = simulateExperience(s.population, s.candidate, s.primaryScenario, s.params, multiverse.primary.detail, ci);
      const r0 = multiverse.rows[0];
      const extraHyp = {
        hypothesisId: `H-${String((s.hypotheses?.length || 0) + 1).padStart(3, '0')}`, code: 'SIMULATION_OBSERVATION', source: 'MULTIVERSE',
        description: `Adding "${s.candidate.name}" may raise modeled purchase from ${pct(r0.baseline.anyPurchase)} to ${pct(r0.withCandidate.anyPurchase)} in the ${r0.label.toLowerCase()} (synthetic).`,
        supportingObservations: [`Candidate adoption ${pct(r0.candidate.adoption)}; contribution ${r0.candidate.contributionPer1k} SAR per 1,000 twins.`, `Robustness ratio across scenarios ${multiverse.robustness.ratio}.`],
        affectedPopulation: { share: r0.candidate.adoption }, assumptions: ['Common random numbers across offers', 'Illustrative catalog'], alternativeExplanations: ['Effect depends on uncalibrated fallback utility.'],
        proposedIntervention: s.candidate.name, suggestedResearchMethod: 'Controlled customer pilot (approved)', validationRequirements: ['Pilot with consenting customers'], evidenceStatus: 'SYNTHETIC_SIMULATION_ONLY — not a market finding' };
      return { out: { multiverse, experience, hypotheses: [...(s.hypotheses || []), extraHyp] },
        summary: `${multiverse.rows.length} scenarios × ${s.config.replicates} replicates. Candidate adoption ${pct(r0.candidate.adoption)} (${r0.label}); worst ${multiverse.robustness.worstScenario} at ${pct(multiverse.robustness.min)}.` };
    },
  },
  {
    id: 'ARENA', name: 'Adversarial Product Intelligence Engine', version: '1.0.0', requires: ['population', 'catalog', 'candidate'], produces: ['arena'],
    purpose: 'Challenge the candidate with ten structured adversarial roles and stress conditions.',
    run(s) {
      const arena = runArena(s.population, s.catalog, s.candidate, s.params, { baseScenario: s.primaryScenario });
      return { out: { arena }, summary: `${arena.passed} challengers passed, ${arena.failed} found failures; robustness index mean ${arena.robustnessIndex.mean}, min ${arena.robustnessIndex.min}.` };
    },
  },
  {
    id: 'EVOLUTION', name: 'Self-Evolving Product Optimization', version: '1.0.0', requires: ['population', 'catalog', 'candidate', 'arena'], produces: ['evolution', 'preference', 'evolvedEvaluation'],
    purpose: 'Constrained multi-objective NSGA-II search seeded by ARENA mitigation hints.',
    run(s, ctx) {
      const evolution = evolve({ popl: s.population, catalog: s.catalog, base: s.candidate, params: s.params, budget: s.config.evolution, hints: s.arena.mitigationHints, shouldStop: ctx.shouldStop });
      const preference = preferencePick(evolution.pareto, s.config.weights || {});
      const pick = evolution.pareto.find((p) => p.id === preference?.pickId);
      let evolvedEvaluation = null;
      if (pick) {
        const r = runMarket(s.population, [...s.catalog, pick.offer], s.primaryScenario, s.params, { candidateId: pick.offer.id });
        evolvedEvaluation = { offer: pick.offer, candidate: { ...r.candidate, subgroups: undefined, reasons: r.candidate.reasons.slice(0, 6) }, market: r.market };
      }
      return { out: { evolution, preference, evolvedEvaluation },
        summary: `${evolution.generations} generations, ${evolution.evaluations} feasible evaluations (${evolution.cacheHits} cache hits); Pareto set ${evolution.pareto.length}; stop: ${evolution.stopReason}. Hypervolume NSGA-II ${evolution.baselineComparison.hypervolume2D.nsga2} vs random ${evolution.baselineComparison.hypervolume2D.randomSearch}.` };
    },
  },
  {
    id: 'TRUTH', name: 'Evidence, Uncertainty and Responsible AI Engine', version: '1.0.0', requires: ['population', 'catalog', 'candidate', 'multiverse'], produces: ['truth'],
    purpose: 'Independently assess evidence, variability, sensitivity, coverage and disparity; enforce the validation hold.',
    run(s) {
      const truth = assessEvidence({ cfg: { preset: s.config.preset, size: s.config.size, seed: s.config.seed, overrides: s.config.overrides }, popl: s.population, catalog: s.catalog, candidate: s.candidate,
        primaryRun: s.multiverse.primary, multiverse: s.multiverse, arena: s.arena, evolution: s.evolution, radar: s.radar, params: s.params, approvedEvidence: s.approvedEvidence || [], options: s.config.truth || {} });
      return { out: { truth }, summary: `${truth.decision.label}. Cohort variability: adoption ${pct(truth.variability.adoption.mean)} ± ${(truth.variability.adoption.sd * 100).toFixed(1)} pp; most sensitive parameter ${truth.sensitivity.rows[0].path}; top research: ${truth.research[0].question}` };
    },
  },
  {
    id: 'BOARDROOM', name: 'Autonomous Decision Intelligence and Executive Command Center', version: '1.0.0', requires: ['radar', 'candidate', 'multiverse', 'truth'], produces: ['boardroom'],
    purpose: 'Synthesise all agent outputs into a four-dimension decision view without a universal score.',
    run(s) {
      const r0 = s.multiverse.rows[0], c = r0.candidate;
      const evo = s.evolvedEvaluation;
      const comparison = [
        { option: 'Baseline catalog only', adoption: null, anyPurchase: r0.baseline.anyPurchase, ownContributionPer1k: r0.baseline.ownContributionPer1k, planFit: r0.baseline.planFit },
        { option: `+ ${s.candidate.name} (GENESIS)`, adoption: c.adoption, anyPurchase: r0.withCandidate.anyPurchase, ownContributionPer1k: r0.withCandidate.ownContributionPer1k, planFit: r0.withCandidate.planFit, affordableShare: c.affordableShare, contributionPer1k: c.contributionPer1k },
        ...(evo ? [{ option: `+ ${evo.offer.id} (EVOLUTION preference pick)`, adoption: evo.candidate.expectedShare, anyPurchase: evo.market.anyPurchase, ownContributionPer1k: evo.market.ownContributionPer1k, planFit: evo.market.planFit, affordableShare: evo.candidate.affordableShare, contributionPer1k: evo.candidate.contributionPer1k }] : []),
      ];
      const topReasons = s.multiverse.primary.candidate.reasons.slice(0, 3);
      const dims = {
        customer: [['Affordable share', pct(c.affordableShare)], ['Plan fit (adopters)', c.planFit.toFixed(3)], ['Data sufficiency', pct(c.dataSufficiency)], ['Activation success (assumed)', pct(c.activationSuccess)],
          ['Group adoption', r0.withCandidate.groupAdoption == null ? 'n/a' : pct(r0.withCandidate.groupAdoption)], ['Experience satisfaction proxy', s.experience.meanSatisfaction.toFixed(2)]],
        business: [['Candidate adoption', pct(c.adoption)], ['Any-purchase change', `${(r0.delta.anyPurchase * 100).toFixed(1)} pp`], ['Own contribution change', `${r0.delta.ownContributionPer1k.toFixed(0)} SAR / 1k twins`],
          ['Candidate revenue', `${c.revenuePer1k.toFixed(0)} SAR / 1k twins`], ['Cannibalised own share', pct(Math.max(0, r0.delta.cannibalisedOwnShare))], ['Research priorities', `${s.truth.research.length} ranked questions`]],
        operational: [['Support model', s.candidate.support.replace('_', '-')], ['Modeled data volume', `${(c.dataVolumeGBPer1k ?? 0).toFixed(0)} GB / 1k twins`], ['Exhaustion rate (adopters)', pct(c.exhaustionRate)],
          ['Simulated top-up rate', pct(s.experience.topUpRate)], ['Product complexity', `${componentsOf(s.candidate).length} components`]],
        responsible: [['Evidence status', s.truth.decision.label], ['Cohort variability (sd)', `${(s.truth.variability.adoption.sd * 100).toFixed(1)} pp`], ['Largest subgroup gap', s.truth.disparity[0] ? `${s.truth.disparity[0].dimension}: ${(s.truth.disparity[0].gap * 100).toFixed(0)} pp` : 'n/a'],
          ['Low-coverage subgroups', String(s.truth.coverage.reduce((a, x) => a + x.lowCoverage.length, 0))], ['Human oversight', 'Required for research launch & model changes']],
      };
      const boardroom = {
        headline: `${s.candidate.name}: ${pct(c.adoption)} modeled adoption in a synthetic ${s.population.meta.presetLabel} cohort — ${s.truth.decision.label}.`,
        topNeeds: s.radar.needs.slice(0, 3).map((n) => ({ code: n.code, label: n.label, frequency: n.frequency, severity: n.severity })),
        proposedProduct: { id: s.candidate.id, name: s.candidate.name, summary: describeOffer(s.candidate) },
        comparison, topRejectionReasons: topReasons,
        tradeoffs: s.evolution ? s.evolution.pareto.slice(0, 6).map((p) => ({ id: p.id, values: p.values, gains: p.gains.map((g) => g.label), sacrifices: p.sacrifices.map((g) => g.label) })) : [],
        failureRisks: (s.arena?.failures || []).filter((f) => f.failed).slice(0, 5).map((f) => ({ mode: f.failureMode, severity: f.severity, role: f.affectedSegment, mitigation: f.mitigation })),
        evidenceLimitations: s.truth.limitations.slice(0, 4),
        nextSteps: [...s.truth.research.slice(0, 3).map((r) => `Research: ${r.question} (${r.method})`), 'Keep TRUTH hold until approved real-world evidence is registered.', 'Review Pareto trade-offs with commercial, CX and network owners.'],
        dimensions: dims,
        objectiveLabels: OBJECTIVES,
      };
      return { out: { boardroom }, summary: boardroom.headline };
    },
  },
];

export const AGENT_INDEX = Object.fromEntries(AGENTS.map((a) => [a.id, a]));
