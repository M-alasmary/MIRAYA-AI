// MIRAYA Core — Customer Needs Discovery Engine + Hypothesis Generation Engine (RADAR)
// Gap analysis between each synthetic twin's requirements and the best-fitting available catalog offer.
import { buildContext } from './simulation.js';
import { evaluateOffer } from './behavioral.js';
import { Rng, STREAMS } from './rng.js';
import { bootstrapProportion, smd, mean, round } from './stats.js';
import { LANGUAGE_NAMES } from './model.js';

export const NEEDS_VERSION = 'needs-1.0.0';

export const NEED_DEFS = Object.freeze({
  PRICE_BURDEN: { label: 'Excessive price relative to budget', intervention: 'group_pack / right_sized_data', method: 'Controlled pricing experiment; willingness-to-pay survey (Van Westendorp)',
    alternatives: ['Budget assumptions may understate real spending capacity.', 'Customers may value bundled services not modeled here.'] },
  DATA_SHORTFALL: { label: 'Insufficient data allowance', intervention: 'shared_pool / larger allowance', method: 'Observational usage study with consenting participants',
    alternatives: ['Daily data demand distribution is an illustrative assumption.', 'Wi-Fi availability may reduce real mobile demand.'] },
  DATA_EXCESS: { label: 'Excessive unused data', intervention: 'right_sized_data', method: 'Usage diary study; plan-choice interviews',
    alternatives: ['Customers may intentionally buy headroom for peace of mind.'] },
  VALIDITY_MISFIT: { label: 'Validity does not match stay length', intervention: 'trip_validity', method: 'Trip-duration survey linked to plan preference',
    alternatives: ['Trip-length mixture is illustrative.', 'Renewal inconvenience may be smaller than modeled.'] },
  ACTIVATION_COMPLEXITY: { label: 'Activation complexity', intervention: 'esim_activation / assisted_support / multilingual_onboarding', method: 'Moderated usability testing of the activation journey',
    alternatives: ['Friction coefficients are uncalibrated.', 'Assisted channels at arrival points may already reduce friction.'] },
  LANGUAGE_BARRIER: { label: 'Onboarding language barrier', intervention: 'multilingual_onboarding', method: 'Language-preference survey and comprehension testing',
    alternatives: ['Group leaders may translate for members.', 'Visual onboarding may reduce language dependency.'] },
  ACCESSIBILITY_BARRIER: { label: 'Accessibility barrier', intervention: 'accessibility_support', method: 'Accessibility usability study with assistive-technology users',
    alternatives: ['Accessibility need prevalence by age is illustrative.'] },
  DEVICE_INCOMPATIBILITY: { label: 'Device incompatibility', intervention: 'physical_sim', method: 'Device-capability audit in a consented field sample',
    alternatives: ['eSIM capability rates are illustrative.'] },
  UNPREDICTABLE_SPENDING: { label: 'Unpredictable spending', intervention: 'spending_cap', method: 'Concept test of spending-cap messaging',
    alternatives: ['Risk-tolerance distribution is illustrative.'] },
  GROUP_SHARING_GAP: { label: 'No group / shared connectivity option', intervention: 'shared_pool / group_pack', method: 'Group interviews with travel organisers or households; concept test',
    alternatives: ['Groups may prefer individual control over shared pools.', 'Sharing preference is an illustrative assumption.'] },
  RELIABILITY_CONCERN: { label: 'Reliability concern under load', intervention: 'capacity planning / priority options', method: 'Network-experience measurement study (approved)',
    alternatives: ['Congestion parameter is a scenario assumption, not a network measurement.'] },
});

const NEED_CODES = Object.keys(NEED_DEFS);
const NUMERIC_VARS = [
  ['budget (log)', (t) => Math.log(t.budget)], ['price sensitivity', (t) => t.priceSens], ['digital literacy', (t) => t.digitalLiteracy],
  ['daily data demand', (t) => t.dailyDataGB], ['trip days', (t) => t.tripDays], ['group size', (t) => t.groupSize],
  ['eSIM capable', (t) => (t.esimCapable ? 1 : 0)], ['age band', (t) => ({ '18-34': 0, '35-54': 1, '55-69': 2, '70+': 3 }[t.ageBand])],
  ['accessibility need', (t) => (t.accessibilityNeed ? 1 : 0)], ['risk tolerance', (t) => t.riskTolerance],
];

/** Severity (0..1) of each need for one twin given its best-fitting catalog offer. */
export function twinNeedSeverities(t, best, catalog, ctx) {
  const f = best.f, o = best.offer, sev = {};
  if (f.ratio > 1) sev.PRICE_BURDEN = Math.min(1, 0.3 + (f.ratio - 1) * 0.7); else if (f.ratio > 0.8) sev.PRICE_BURDEN = 0.2;
  if (f.s < 0.9) sev.DATA_SHORTFALL = Math.min(1, 1 - f.s + 0.1);
  if (f.excess > 0.8) sev.DATA_EXCESS = Math.min(1, 0.2 + (f.excess - 0.8) / 2.5);
  if (f.renewals > 1) sev.VALIDITY_MISFIT = Math.min(1, 0.25 + 0.35 * (f.renewals - 1)); else if (f.waste > 0.4) sev.VALIDITY_MISFIT = Math.min(1, f.waste * 0.7);
  if (f.compatible && f.friction > 0.45) sev.ACTIVATION_COMPLEXITY = Math.min(1, (f.friction - 0.45) / 0.6 + 0.2);
  if (!f.langOk) sev.LANGUAGE_BARRIER = Math.min(1, 1 - 0.6 * t.digitalLiteracy);
  if (t.accessibilityNeed && !o.accessibility) sev.ACCESSIBILITY_BARRIER = 0.8;
  if (!f.compatible) sev.DEVICE_INCOMPATIBILITY = 1;
  if (t.riskTolerance < 0.35 && !o.spendingCap && f.ratio > 0.6) sev.UNPREDICTABLE_SPENDING = 0.5 * (1 - t.riskTolerance);
  const hasGroupOffer = catalog.some((c) => c.kind === 'group' && t.groupSize >= c.minGroupSize && t.groupSize <= c.maxGroupSize);
  if (t.groupSize >= 3 && t.sharePreference > 0.5 && !hasGroupOffer) sev.GROUP_SHARING_GAP = Math.min(1, t.sharePreference * Math.min(1, t.groupSize / 7));
  if (t.reliabilityPref > 0.7 && ctx.scenario.congestion >= 0.35) sev.RELIABILITY_CONCERN = t.reliabilityPref * ctx.scenario.congestion;
  return sev;
}

/**
 * Discover potential unmet needs. Returns ranked opportunity matrix, heatmap and per-twin need flags.
 */
export function discoverNeeds(popl, catalog, scenario, params) {
  const ctx = buildContext(popl, scenario, params);
  const rng = new Rng(popl.meta.seed, `${STREAMS.EVIDENCE}/radar-bootstrap`);
  const twins = popl.twins; const N = twins.length;
  const purch = catalog.filter((o) => o.brand === 'own' || o.brand === 'competitor');
  const flags = Object.fromEntries(NEED_CODES.map((c) => [c, new Uint8Array(N)]));
  const sevs = Object.fromEntries(NEED_CODES.map((c) => [c, new Float32Array(N)]));
  const bestOffer = new Array(N);
  for (let i = 0; i < N; i++) {
    const t = twins[i]; let best = null;
    for (const o of purch) { const e = evaluateOffer(t, o, ctx); if (!best || e.u > best.u) best = { ...e, offer: o }; }
    bestOffer[i] = best.offer.id;
    const s = twinNeedSeverities(t, best, catalog, ctx);
    for (const [k, v] of Object.entries(s)) { flags[k][i] = 1; sevs[k][i] = v; }
  }
  const markets = [...new Set(twins.map((t) => t.market))];
  const needs = [];
  for (const code of NEED_CODES) {
    const fl = flags[code]; const cnt = fl.reduce((a, b) => a + b, 0);
    if (!cnt) continue;
    const affectedSev = []; for (let i = 0; i < N; i++) if (fl[i]) affectedSev.push(sevs[code][i]);
    const ci = bootstrapProportion(fl, rng, 200, 0.1);
    const freq = cnt / N, severity = mean(affectedSev);
    const byMarket = markets.map((m) => { let a = 0, n = 0; twins.forEach((t, i) => { if (t.market === m) { n++; a += fl[i]; } }); return { key: m, n, frequency: round(a / n, 4), lift: round(a / n / freq, 2) }; }).sort((a, b) => b.lift - a.lift);
    const byLang = groupFreq(twins, fl, (t) => t.lang, freq);
    const contributing = NUMERIC_VARS.map(([name, fn]) => {
      const a = [], b = []; twins.forEach((t, i) => (fl[i] ? a : b).push(fn(t)));
      return { variable: name, smd: round(smd(a, b), 2) };
    }).filter((v) => Math.abs(v.smd) >= 0.2).sort((x, y) => Math.abs(y.smd) - Math.abs(x.smd)).slice(0, 4)
      .map((v) => ({ ...v, direction: v.smd > 0 ? 'higher among affected' : 'lower among affected' }));
    const examples = []; for (let i = 0; i < N && examples.length < 60; i++) if (fl[i]) examples.push(i);
    examples.sort((x, y) => sevs[code][y] - sevs[code][x]);
    const width = ci.hi - ci.lo;
    const def = NEED_DEFS[code];
    const top = byMarket[0];
    needs.push({
      needId: `N-${code}`, code, label: def.label,
      description: `${(freq * 100).toFixed(1)}% of synthetic twins show "${def.label.toLowerCase()}" against their best-fitting catalog offer (mean severity ${severity.toFixed(2)}).`,
      affectedSegment: top && top.lift >= 1.15 ? `${top.key} (×${top.lift} the overall rate)` : 'broadly distributed',
      affectedCount: cnt, frequency: round(freq, 4), ci: { lo: round(ci.lo, 4), hi: round(ci.hi, 4), level: 0.9, kind: 'bootstrap over synthetic twins' },
      severity: round(severity, 3), opportunity: round(freq * severity, 4),
      relevance: freq * severity >= 0.15 ? 'high under model assumptions' : freq * severity >= 0.05 ? 'moderate under model assumptions' : 'low under model assumptions',
      supportingObservations: [
        `${cnt} of ${N} synthetic twins affected.`,
        `Highest-rate market: ${top.key} at ${(top.frequency * 100).toFixed(1)}%.`,
        ...(byLang[0] && byLang[0].lift > 1.3 ? [`Language "${LANGUAGE_NAMES[byLang[0].key] || byLang[0].key}" shows ×${byLang[0].lift} the overall rate.`] : []),
        ...contributing.slice(0, 2).map((c) => `${c.variable} is ${c.direction} (SMD ${c.smd}).`),
      ],
      exampleTwinIds: examples.slice(0, 8).map((i) => twins[i].id),
      contributingVariables: contributing,
      uncertainty: { level: width > 0.08 || cnt < 30 ? 'high' : width > 0.04 ? 'medium' : 'low', ciWidth: round(width, 4), n: cnt, note: 'Sampling variability within the synthetic cohort only; real-world prevalence is unknown.' },
      recommendedAction: `Validate with: ${def.method}. Candidate intervention: ${def.intervention}.`,
      breakdown: { market: byMarket, language: byLang.slice(0, 8) },
      intervention: def.intervention, alternativeExplanations: def.alternatives, researchMethod: def.method,
      evidenceStatus: 'SYNTHETIC_SIMULATION_ONLY',
    });
  }
  needs.sort((a, b) => b.opportunity - a.opportunity);
  needs.forEach((n, i) => { n.rank = i + 1; });
  const heatmap = { rows: needs.map((n) => n.code), cols: markets, values: needs.map((n) => markets.map((m) => n.breakdown.market.find((x) => x.key === m)?.frequency ?? 0)) };
  const twinMasks = new Array(N);
  for (let i = 0; i < N; i++) { let m = 0; NEED_CODES.forEach((c, k) => { if (flags[c][i]) m |= 1 << k; }); twinMasks[i] = m; }
  return { version: NEEDS_VERSION, scenario: ctx.scenario.id, needs, heatmap, needCodes: NEED_CODES, twinMasks, bestOffer,
    method: 'Per-twin gap analysis vs. best-utility catalog offer; frequency & severity aggregation; 90% bootstrap intervals (200 resamples); standardised mean differences for contributing variables; market and language lift.' };
}

function groupFreq(twins, fl, key, overall) {
  const m = {}; twins.forEach((t, i) => { const k = key(t); (m[k] ||= { n: 0, a: 0 }); m[k].n++; m[k].a += fl[i]; });
  return Object.entries(m).filter(([, v]) => v.n >= 15).map(([k, v]) => ({ key: k, n: v.n, frequency: round(v.a / v.n, 4), lift: round(v.a / v.n / (overall || 1), 2) })).sort((a, b) => b.lift - a.lift);
}

export function decodeNeedMask(mask) { return NEED_CODES.filter((_, k) => mask & (1 << k)); }

/** Autonomous Hypothesis Generation from observed (synthetic) mismatches. */
export function generateHypotheses(radar, popl, maxN = 6) {
  const out = [];
  const ctxLabel = popl.meta.presetLabel;
  for (const n of radar.needs.filter((x) => x.opportunity >= 0.01).slice(0, maxN)) {
    const id = `H-${String(out.length + 1).padStart(3, '0')}`;
    out.push({
      hypothesisId: id, needId: n.needId, code: n.code,
      description: hypothesisText(n, ctxLabel),
      supportingObservations: n.supportingObservations,
      affectedPopulation: { share: n.frequency, count: n.affectedCount, segment: n.affectedSegment },
      assumptions: ['Synthetic cohort generated from illustrative preset distributions.', `Behavioral model ${'MIRAYA-BHV'} coefficients are uncalibrated.`, 'Catalog offers are fictional fixtures.'],
      alternativeExplanations: n.alternativeExplanations,
      proposedIntervention: n.intervention,
      suggestedResearchMethod: n.researchMethod,
      validationRequirements: [`Estimate real prevalence of "${n.label.toLowerCase()}" in a consented sample.`, 'Compare stated vs. revealed preference before any commercial decision.', 'Obtain approval for research design and data handling.'],
      evidenceStatus: 'SYNTHETIC_SIMULATION_ONLY — not a market finding',
      source: 'RADAR',
    });
  }
  return out;
}

function hypothesisText(n, ctxLabel) {
  const pct = (n.frequency * 100).toFixed(0);
  switch (n.code) {
    case 'LANGUAGE_BARRIER': return `Twins whose preferred language is not covered by current onboarding may experience disproportionate activation friction (${pct}% of the synthetic ${ctxLabel} cohort affected).`;
    case 'VALIDITY_MISFIT': return `Existing validity periods may not fit modeled stay lengths; ${pct}% of twins need renewals or waste validity.`;
    case 'GROUP_SHARING_GAP': return `Shared connectivity may improve group affordability and convenience; ${pct}% of twins are in sharing-inclined groups with no group option.`;
    case 'PRICE_BURDEN': return `Current price points may exceed modeled budgets for ${pct}% of twins, concentrated in ${n.affectedSegment}.`;
    case 'DATA_SHORTFALL': return `Catalog allowances may be insufficient for ${pct}% of twins under modeled demand.`;
    case 'DATA_EXCESS': return `Increasing data beyond need creates limited modeled value; ${pct}% of twins would pay for substantially unused data.`;
    case 'ACTIVATION_COMPLEXITY': return `Certain activation configurations may exclude or burden ${pct}% of twins, particularly those with lower digital literacy.`;
    case 'ACCESSIBILITY_BARRIER': return `Missing accessibility support may affect ${pct}% of twins, skewed toward older age bands.`;
    case 'UNPREDICTABLE_SPENDING': return `Risk-averse twins (${pct}%) may value a spending cap that no catalog offer provides.`;
    case 'DEVICE_INCOMPATIBILITY': return `${pct}% of twins may lack a compatible activation path for their best-fitting offer.`;
    default: return `${n.label} affects ${pct}% of the synthetic cohort.`;
  }
}
