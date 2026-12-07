// MIRAYA Core — Synthetic Population Generator & Customer Society Engine (WORLD)
// Generates seeded synthetic customer digital twins organised into groups. Every twin carries synthetic: true.
import { Rng, STREAMS, hashValue } from './rng.js';
import { clamp, round, mean, quantile, kmeans } from './stats.js';
import { PRESETS } from '../../data/presets.js';

export const POPULATION_VERSION = 'population-1.0.0';
export const ALLOWED_SIZES = Object.freeze([100, 500, 1000, 5000, 10000]);
export const MAX_POPULATION = 10000;

const AGE_INDEX = { '18-34': 0, '35-54': 1, '55-69': 2, '70+': 3 };

export function validatePopulationConfig(cfg) {
  const errors = [];
  if (!PRESETS[cfg.preset]) errors.push(`Unknown preset "${cfg.preset}".`);
  const n = Number(cfg.size);
  if (!Number.isInteger(n) || n < 20 || n > MAX_POPULATION) errors.push(`Population size must be an integer between 20 and ${MAX_POPULATION}.`);
  if (cfg.seed === undefined || cfg.seed === null || String(cfg.seed).length === 0 || String(cfg.seed).length > 40) errors.push('Seed must be 1–40 characters.');
  const o = cfg.overrides || {};
  if (o.budgetMult !== undefined && !(o.budgetMult >= 0.3 && o.budgetMult <= 3)) errors.push('Budget multiplier must be between 0.3 and 3.');
  if (o.budgetSigma !== undefined && !(o.budgetSigma >= 0.05 && o.budgetSigma <= 1.2)) errors.push('Budget spread must be between 0.05 and 1.2.');
  if (o.tripDaysMean !== undefined && !(o.tripDaysMean >= 1 && o.tripDaysMean <= 90)) errors.push('Mean trip duration must be between 1 and 90 days.');
  if (o.groupSizeMean !== undefined && !(o.groupSizeMean >= 1 && o.groupSizeMean <= 20)) errors.push('Mean group size must be between 1 and 20.');
  if (o.dailyDataMult !== undefined && !(o.dailyDataMult >= 0.2 && o.dailyDataMult <= 5)) errors.push('Data-demand multiplier must be between 0.2 and 5.');
  return errors;
}

/** Resolve the effective preset with user overrides applied (overrides are recorded as assumptions). */
export function effectivePreset(cfg) {
  const p = JSON.parse(JSON.stringify(PRESETS[cfg.preset]));
  const o = cfg.overrides || {};
  if (o.budgetMult) p.markets.forEach((m) => { m.budgetMedian = round(m.budgetMedian * o.budgetMult, 2); });
  if (o.budgetSigma) p.budget.sigma = o.budgetSigma;
  if (o.dailyDataMult) p.data.dailyMedianGB = round(p.data.dailyMedianGB * o.dailyDataMult, 3);
  if (o.groupSizeMean && p.group) {
    p.group.sizeMean = o.groupSizeMean;
    p.group.sizeMax = Math.max(p.group.sizeMax, Math.ceil(o.groupSizeMean * 1.8));
    if (o.groupSizeMean <= 1.2) p.group.soloProb = 0.95;
  }
  if (o.tripDaysMean && p.trip) {
    const m0 = p.trip.mixture.reduce((s, c) => s + c.w * c.mean, 0);
    const f = o.tripDaysMean / m0;
    p.trip.mixture = p.trip.mixture.map((c) => ({ ...c, mean: c.mean * f, sd: c.sd * f }));
    p.trip.max = Math.max(p.trip.max, Math.ceil(o.tripDaysMean * 2));
  }
  return p;
}

function sampleGroupSize(rng, g) {
  if (rng.bernoulli(g.soloProb)) return 1;
  // shifted Poisson-like via rounded log-normal around the mean, truncated to [sizeMin, sizeMax]
  const s = Math.round(rng.lognormalMedian(Math.max(g.sizeMin, g.sizeMean * 0.9), 0.4));
  return clamp(s, g.sizeMin, g.sizeMax);
}

function sampleTrip(rng, trip) {
  if (!trip) return 30; // residents: a 30-day billing cycle
  const comp = rng.weighted(trip.mixture.map((c, i) => [i, c.w]));
  const c = trip.mixture[comp];
  return clamp(Math.round(rng.normal(c.mean, c.sd)), trip.min, trip.max);
}

/**
 * Generate a synthetic customer society.
 * @returns {{twins: object[], groups: object[], meta: object}}
 */
export function generatePopulation(cfg) {
  const errors = validatePopulationConfig(cfg);
  if (errors.length) { const e = new Error(errors.join(' ')); e.code = 'INVALID_POPULATION_CONFIG'; throw e; }
  const p = effectivePreset(cfg);
  const N = Number(cfg.size);
  const pop = new Rng(cfg.seed, STREAMS.POPULATION);
  const pref = new Rng(cfg.seed, STREAMS.PREFERENCE);
  const twins = []; const groups = [];
  let gi = 0;
  while (twins.length < N) {
    gi++;
    const groupId = `G-${String(gi).padStart(4, '0')}`;
    const size = Math.min(sampleGroupSize(pop, p.group), N - twins.length);
    const market = p.markets[Number(pop.weighted(p.markets.map((m, i) => [i, m.weight])))];
    const groupLang = pop.weighted(market.langs);
    const tripDays = sampleTrip(pop, p.trip);
    const groupShare = clamp(pop.betaMean(p.group.sharePrefMean, 6), 0, 1);
    const members = [];
    for (let k = 0; k < size; k++) {
      const idx = twins.length;
      const ageBand = pop.weighted(p.ageBands);
      const age = AGE_INDEX[ageBand];
      const lang = pop.bernoulli(p.group.sameLangProb) ? groupLang : pop.weighted(market.langs);
      const literacy = clamp(pop.betaMean(market.literacyMean - 0.08 * (age - 1), 7), 0.02, 0.99);
      const basic = pop.bernoulli(p.basicPhoneRate * (age >= 2 ? 1.8 : 0.6));
      const device = basic ? 'basic' : (pop.bernoulli(clamp(market.esimRate + 0.1, 0, 1)) ? 'smartphone_high' : 'smartphone_mid');
      const esimCapable = device === 'smartphone_high' ? pop.bernoulli(clamp(market.esimRate * 1.15 - 0.05 * age, 0.02, 0.98))
        : device === 'smartphone_mid' ? pop.bernoulli(clamp(market.esimRate * 0.45, 0, 0.9)) : false;
      const budget = round(Math.max(10, pop.lognormalMedian(market.budgetMedian, p.budget.sigma) * (p.context === 'traveler' ? clamp(tripDays / 18, 0.55, 1.6) : 1)), 2);
      const relBudget = budget / market.budgetMedian;
      const priceSens = clamp(pop.betaMean(clamp(p.priceSensMean - 0.15 * Math.log(relBudget), 0.05, 0.95), 8), 0.02, 0.99);
      const dailyDataGB = round((basic ? 0.08 : 1) * pop.lognormalMedian(p.data.dailyMedianGB * (age >= 2 ? 0.75 : 1.08), p.data.sigma), 3);
      const twin = {
        id: `T-${String(idx + 1).padStart(5, '0')}`,
        synthetic: true,
        segment: p.segment,
        market: market.id,
        lang,
        ageBand,
        lifecycle: p.existingPlan ? 'existing' : 'new',
        groupId, groupSize: size, groupRole: k === 0 ? 'leader' : 'member',
        influence: k === 0 ? 1.6 : 1,
        budget,
        spendingBand: relBudget < 0.75 ? 'low' : relBudget < 1.35 ? 'mid' : 'high',
        priceSens: round(priceSens, 3),
        flexibility: round(clamp(pop.betaMean(0.5, 5), 0, 1), 3),
        dailyDataGB,
        voiceDailyMin: round(pop.lognormalMedian(p.voiceDailyMin, 0.6), 1),
        videoShare: round(clamp(pop.betaMean(p.videoShareMean, 6), 0, 1), 3),
        gaming: pop.bernoulli(p.gamingProb),
        reliabilityPref: round(clamp(pop.betaMean(p.reliabilityPrefMean, 6), 0, 1), 3),
        roamingNeed: round(p.roamingNeedMean ? clamp(pop.betaMean(p.roamingNeedMean, 6), 0, 1) : 0, 3),
        roamingDailySAR: market.roamingDailySAR || 0,
        device, esimCapable,
        digitalLiteracy: round(literacy, 3),
        ...(p.officialDigitalProfile ? { digitalProfile: Object.fromEntries(Object.entries(p.officialDigitalProfile.independentMarginals)
          .map(([indicator, rate]) => [indicator, pop.bernoulli(rate)])) } : {}),
        accessibilityNeed: pop.bernoulli(p.accessibilityByAge[ageBand] ?? 0.05),
        supportPref: literacy < 0.4 ? 'in_person' : literacy < 0.7 ? 'hotline' : 'digital',
        brandLoyalty: round(clamp(pop.betaMean(p.brandLoyaltyMean, 6), 0, 1), 3),
        switchingCost: round(clamp(pop.betaMean(p.switchingCostMean, 6), 0, 1), 3),
        riskTolerance: round(clamp(pop.betaMean(p.riskTolMean, 6), 0, 1), 3),
        decisionUncertainty: round(clamp(pop.betaMean(p.decisionUncertaintyMean, 6), 0, 1), 3),
        activationTolerance: round(clamp(pop.lognormalMedian(p.activationTolMean, 0.25), 0.4, 2), 3),
        competitorSensitivity: round(clamp(pop.betaMean(p.competitorSensMean, 6), 0, 1), 3),
        serviceExpectation: round(clamp(pop.betaMean(0.6, 6), 0, 1), 3),
        tripDays,
        travelFreq: p.context === 'traveler' ? round(clamp(pop.lognormalMedian(0.6, 0.6), 0.1, 6), 2) : 0,
        mobility: p.context === 'traveler' ? 'high' : (pop.bernoulli(0.3) ? 'medium' : 'low'),
        sharePreference: round(size > 1 ? clamp(groupShare + pop.normal(0, 0.1), 0, 1) : 0, 3),
        contributionShare: 0,
        existingPlan: p.existingPlan ? {
          costSAR: round(pop.lognormalMedian(p.existingPlan.costMedian, 0.2), 2),
          dataGB: round(pop.lognormalMedian(p.existingPlan.dataGB, 0.35), 1),
          validityDays: 30,
          satisfaction: round(clamp(pop.betaMean(p.existingPlan.satisfactionMean, 6), 0, 1), 3),
        } : null,
        // Individual taste multipliers (preference stream) — heterogeneous coefficients, mean 1.
        taste: {
          price: round(pref.lognormalMedian(1, 0.25), 3), data: round(pref.lognormalMedian(1, 0.25), 3),
          lang: round(pref.lognormalMedian(1, 0.3), 3), group: round(pref.lognormalMedian(1, 0.3), 3),
        },
        satisfaction: 0.6,
        history: [],
      };
      twins.push(twin); members.push(idx);
    }
    const memberBudget = members.map((i) => twins[i].budget);
    const tot = memberBudget.reduce((a, b) => a + b, 0);
    members.forEach((i) => { twins[i].contributionShare = round(twins[i].budget / tot, 3); });
    groups.push({ id: groupId, size: members.length, market: market.id, tripDays, members,
      dailyDemandGB: round(members.reduce((s, i) => s + twins[i].dailyDataGB, 0), 3),
      sharedBudget: round(tot, 2), synthetic: true });
  }
  const cohortHash = hashValue(twins.map((t) => [t.id, t.budget, t.dailyDataGB, t.lang, t.tripDays, t.esimCapable, t.groupId, ...(t.digitalProfile ? [t.digitalProfile] : [])]));
  return {
    twins, groups,
    meta: {
      generator: POPULATION_VERSION, preset: p.id, presetLabel: p.label, segment: p.segment, context: p.context,
      size: N, seed: cfg.seed, overrides: cfg.overrides || {}, cohortHash, synthetic: true, naming: p.naming, catalog: p.catalog,
      assumptions: describeAssumptions(p),
      officialDigitalProfile: p.officialDigitalProfile || null,
    },
  };
}

export function describeAssumptions(p) {
  return [
    `Markets: ${p.markets.map((m) => `${m.label} ${(m.weight * 100).toFixed(0)}% (budget median ${m.budgetMedian} SAR, eSIM ${(m.esimRate * 100).toFixed(0)}%)`).join('; ')}.`,
    `Group model: ${(p.group.soloProb * 100).toFixed(0)}% solo; groups ${p.group.sizeMin}–${p.group.sizeMax} (mean ≈ ${p.group.sizeMean}); same-language probability ${p.group.sameLangProb}.`,
    p.trip ? `Trip duration mixture: ${p.trip.mixture.map((c) => `${(c.w * 100).toFixed(0)}% ~N(${c.mean.toFixed(1)}, ${c.sd.toFixed(1)}) days`).join(' + ')}, bounded ${p.trip.min}–${p.trip.max}.` : 'Residents evaluated over a 30-day billing cycle against an existing plan.',
    `Daily data demand: log-normal, median ${p.data.dailyMedianGB} GB, log-sd ${p.data.sigma}; older twins use ~25% less.`,
    `Budget: log-normal around market median, log-sd ${p.budget.sigma}${p.context === 'traveler' ? '; scaled with trip length' : ''}.`,
    `Price sensitivity mean ${p.priceSensMean}, falling with relative budget. Reliability preference mean ${p.reliabilityPrefMean}.`,
    p.officialDigitalProfile ? `Independent official digital-use marginals from ${p.officialDigitalProfile.sourceDatasetId} (${p.officialDigitalProfile.reportingPeriod}, ${p.officialDigitalProfile.population}) are sampled independently per field; no cross-indicator correlation is inferred.` : 'All values are illustrative assumptions for hypothesis exploration — not measured customer statistics.',
  ];
}

/** Aggregate descriptive statistics for the WORLD interface. */
export function summarizePopulation(popl) {
  const { twins, groups } = popl;
  const by = (key) => { const m = {}; for (const t of twins) m[t[key]] = (m[t[key]] || 0) + 1; return m; };
  const budgets = twins.map((t) => t.budget), data = twins.map((t) => t.dailyDataGB);
  const gs = groups.map((g) => g.size);
  const digitalKeys = Object.keys(twins[0]?.digitalProfile || {});
  return {
    n: twins.length, groups: groups.length,
    markets: by('market'), languages: by('lang'), ageBands: by('ageBand'), devices: by('device'), spendingBands: by('spendingBand'),
    esimShare: round(mean(twins.map((t) => (t.esimCapable ? 1 : 0))), 3),
    accessibilityShare: round(mean(twins.map((t) => (t.accessibilityNeed ? 1 : 0))), 3),
    lowLiteracyShare: round(mean(twins.map((t) => (t.digitalLiteracy < 0.4 ? 1 : 0))), 3),
    budget: { p10: round(quantile(budgets, 0.1), 1), p50: round(quantile(budgets, 0.5), 1), p90: round(quantile(budgets, 0.9), 1), mean: round(mean(budgets), 1) },
    dailyData: { p10: round(quantile(data, 0.1), 2), p50: round(quantile(data, 0.5), 2), p90: round(quantile(data, 0.9), 2) },
    ...(digitalKeys.length ? { officialDigitalProfile: Object.fromEntries(digitalKeys.map((k) => [k, round(mean(twins.map((t) => t.digitalProfile[k] ? 1 : 0)), 3)])) } : {}),
    tripDays: { p25: quantile(twins.map((t) => t.tripDays), 0.25), p50: quantile(twins.map((t) => t.tripDays), 0.5), p75: quantile(twins.map((t) => t.tripDays), 0.75) },
    groupSize: { mean: round(mean(gs), 2), p50: quantile(gs, 0.5), p75: quantile(gs, 0.75), max: Math.max(...gs), soloShare: round(gs.filter((s) => s === 1).length / gs.length, 3) },
  };
}

export const SEGMENTATION_FEATURES = ['log_budget', 'price_sensitivity', 'log_daily_data', 'trip_days', 'group_size', 'digital_literacy', 'esim_capable'];

/** Explainable behavioural segmentation (seeded k-means). */
export function segmentPopulation(popl, k = 4) {
  const twins = popl.twins;
  const sample = twins.length > 3000 ? twins.filter((_, i) => i % Math.ceil(twins.length / 3000) === 0) : twins;
  const rows = sample.map((t) => [Math.log(t.budget), t.priceSens, Math.log(t.dailyDataGB + 0.01), t.tripDays, t.groupSize, t.digitalLiteracy, t.esimCapable ? 1 : 0]);
  const km = kmeans(rows, SEGMENTATION_FEATURES, k, popl.meta.seed);
  const label = (c) => c.distinctive.slice(0, 2).map((d) => `${d.z > 0 ? 'High' : 'Low'} ${d.feature.replace('log_', '').replace(/_/g, ' ')}`).join(' · ');
  return { method: 'k-means++ (seeded) on standardised features', features: SEGMENTATION_FEATURES, sampled: sample.length, k,
    iterations: km.iterations, inertia: km.inertia,
    clusters: km.clusters.map((c) => ({ ...c, label: label(c), share: round(c.size / sample.length, 3) })),
    assignments: Object.fromEntries(sample.map((t, i) => [t.id, km.assign[i]])) };
}
