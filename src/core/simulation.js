// MIRAYA Core — Market Simulation Engine + Group Intelligence Engine (MULTIVERSE)
// Agent-based discrete-choice simulation: each synthetic twin (or its group) chooses among offers with a
// multinomial-logit model. Realised choices use common random numbers so alternatives stay comparable.
import { evaluateOffer, evaluateOutside, evaluateDelay, rejectionReasons, REASONS, REASON_INDEX, COMPONENT_KEYS } from './behavioral.js';
import { lineCost } from './products.js';
import { uniformsFor, STREAMS, Rng } from './rng.js';
import { logSumExp, round, clamp } from './stats.js';
import { resolveScenario, SCENARIOS } from '../../data/scenarios.js';

export const SIMULATION_VERSION = 'simulation-1.0.0';

export function buildContext(popl, scenario, params) {
  const groupsById = new Map(popl.groups.map((g) => [g.id, g]));
  const resolved = typeof scenario === 'string' ? resolveScenario(scenario)
    : resolveScenario(scenario && SCENARIOS[scenario.id] ? scenario.id : 'normal', scenario || {});
  return { params, scenario: resolved, groupsById, context: popl.meta.context };
}

export function alternativesFor(popl, offers) {
  const outside = popl.meta.context === 'resident'
    ? { id: 'RETAIN', name: 'Retain existing plan', kind: 'outside', brand: 'own' }
    : { id: 'FALLBACK', name: 'Home roaming / Wi-Fi fallback', kind: 'outside', brand: 'none' };
  return [...offers, outside, { id: 'DELAY', name: 'Delay purchase', kind: 'delay', brand: 'none' }];
}

export function evaluateTwinAll(t, alts, ctx) {
  const out = new Array(alts.length);
  let outsideEval = null;
  for (let j = 0; j < alts.length; j++) {
    const a = alts[j];
    if (a.kind === 'outside') { outsideEval = evaluateOutside(t, ctx); out[j] = outsideEval; }
    else if (a.kind === 'delay') out[j] = null;
    else out[j] = evaluateOffer(t, a, ctx);
  }
  const di = alts.findIndex((a) => a.kind === 'delay');
  out[di] = evaluateDelay(t, outsideEval, ctx);
  return out;
}

function pick(probs, u) {
  let acc = 0;
  for (let j = 0; j < probs.length; j++) { acc += probs[j]; if (u < acc) return j; }
  return probs.length - 1;
}

/** Decision uniforms (common random numbers) for one replicate. */
export function decisionDraws(seed, n, replicate = 0) {
  return { u1: uniformsFor(seed, `${STREAMS.DECISION}/r${replicate}/stage1`, n), u2: uniformsFor(seed, `${STREAMS.DECISION}/r${replicate}/stage2`, n) };
}

/**
 * Run one market simulation.
 * opts: { candidateId, draws, groupFilter(g)=>bool, detail: bool }
 */
export function runMarket(popl, offers, scenarioIn, params, opts = {}) {
  const ctx = buildContext(popl, scenarioIn, params);
  const S = ctx.scenario;
  const alts = alternativesFor(popl, offers);
  const A = alts.length;
  const twins = popl.twins;
  const draws = opts.draws || decisionDraws(popl.meta.seed, twins.length, 0);
  const candIdx = opts.candidateId ? alts.findIndex((a) => a.id === opts.candidateId) : -1;
  const groupAlt = alts.map((a) => a.kind === 'group');
  const hasGroupAlt = groupAlt.some(Boolean);
  const outsideIdx = alts.findIndex((a) => a.kind === 'outside'), delayIdx = alts.findIndex((a) => a.kind === 'delay');

  const expShare = new Float64Array(A), realized = new Float64Array(A);
  const revenue = new Float64Array(A), cost = new Float64Array(A);
  const fitSum = new Float64Array(A), suffSum = new Float64Array(A), exhaustSum = new Float64Array(A), actSum = new Float64Array(A), satSum = new Float64Array(A), gbSum = new Float64Array(A);
  let n = 0, groupsN = 0, groupAdoptExp = 0, groupAdoptReal = 0, affordableCand = 0;
  const reasonAll = new Float64Array(REASONS.length), reasonDom = new Float64Array(REASONS.length);
  const sub = {}; // subgroup accumulators for candidate
  const detail = opts.detail ? { chosen: new Int16Array(twins.length).fill(-1), pCand: new Float32Array(twins.length), reasonMask: new Int32Array(twins.length), dominant: new Int8Array(twins.length).fill(-1), probs: new Float32Array(twins.length * A) } : null;
  const candOffer = candIdx >= 0 ? alts[candIdx] : null;
  const compCandSum = Object.fromEntries(COMPONENT_KEYS.map((k) => [k, 0]));

  const addSub = (dim, key, p, any) => {
    const d = (sub[dim] ||= {}); const r = (d[key] ||= { n: 0, cand: 0, any: 0 });
    r.n++; r.cand += p; r.any += any;
  };

  for (const g of popl.groups) {
    if (opts.groupFilter && !opts.groupFilter(g)) continue;
    const mem = g.members;
    const evs = mem.map((i) => evaluateTwinAll(twins[i], alts, ctx));
    const probsM = mem.map(() => new Float64Array(A));
    const choice = new Int16Array(mem.length);
    let groupStageProbs = null;
    if (g.size > 1 && hasGroupAlt) {
      // Group Intelligence: two-stage collective choice (group offer vs individual choices)
      const infl = mem.map((i) => twins[i].influence); const W = infl.reduce((a, b) => a + b, 0);
      const gIdx = []; for (let j = 0; j < A; j++) if (groupAlt[j]) gIdx.push(j);
      const iIdx = []; for (let j = 0; j < A; j++) if (!groupAlt[j]) iIdx.push(j);
      const V = gIdx.map((j) => mem.reduce((s, _, m) => s + (infl[m] / W) * evs[m][j].u, 0));
      const lsInd = mem.map((_, m) => logSumExp(iIdx.map((j) => evs[m][j].u)));
      const Vind = mem.reduce((s, _, m) => s + (infl[m] / W) * lsInd[m], 0);
      const lse = logSumExp([...V, Vind]);
      const pStage = [...V, Vind].map((v) => Math.exp(v - lse));
      groupStageProbs = pStage;
      const leaderU = draws.u1[mem[0]];
      const stage = pick(pStage, leaderU);
      for (let m = 0; m < mem.length; m++) {
        gIdx.forEach((j, k) => { probsM[m][j] = pStage[k]; });
        const pInd = pStage[pStage.length - 1];
        iIdx.forEach((j) => { probsM[m][j] = pInd * Math.exp(evs[m][j].u - lsInd[m]); });
        if (stage < gIdx.length) choice[m] = gIdx[stage];
        else {
          const cond = iIdx.map((j) => Math.exp(evs[m][j].u - lsInd[m]));
          choice[m] = iIdx[pick(cond, draws.u2[mem[m]])];
        }
      }
      groupsN++;
      const gp = gIdx.reduce((s, _, k) => s + pStage[k], 0);
      groupAdoptExp += candOffer?.kind === 'group' ? pStage[gIdx.indexOf(candIdx)] ?? 0 : gp;
      groupAdoptReal += (candOffer?.kind === 'group' ? choice[0] === candIdx : groupAlt[choice[0]]) ? 1 : 0;
    } else {
      for (let m = 0; m < mem.length; m++) {
        const us = evs[m].map((e) => e.u); const lse = logSumExp(us);
        for (let j = 0; j < A; j++) probsM[m][j] = Math.exp(us[j] - lse);
        choice[m] = pick(probsM[m], draws.u1[mem[m]]);
      }
      if (g.size > 1) {
        groupsN++;
        const pc = candIdx >= 0 ? mem.reduce((s, _, m) => s + probsM[m][candIdx], 0) / mem.length : 0;
        groupAdoptExp += pc;
        groupAdoptReal += candIdx >= 0 && choice.filter((c) => c === candIdx).length * 2 >= mem.length ? 1 : 0;
      }
    }
    for (let m = 0; m < mem.length; m++) {
      const i = mem[m], t = twins[i], ev = evs[m], pr = probsM[m];
      n++;
      for (let j = 0; j < A; j++) {
        const p = pr[j]; expShare[j] += p;
        if (alts[j].kind === 'outside' || alts[j].kind === 'delay') continue;
        const f = ev[j].f;
        const lc = lineCost(alts[j], { consumedGB: f.consumed, literacy: t.digitalLiteracy, esimCapable: t.esimCapable, revenue: f.perPersonCost, scenario: S }, params);
        revenue[j] += p * f.perPersonCost; cost[j] += p * lc.total;
        fitSum[j] += p * f.fit; suffSum[j] += p * f.s; exhaustSum[j] += p * (f.s < 0.999 ? 1 : 0); actSum[j] += p * f.activationSuccess;
        satSum[j] += p * (0.45 * f.s + 0.3 * f.fit + 0.25 * f.activationSuccess);
        gbSum[j] += p * f.consumed;
      }
      realized[choice[m]]++;
      if (detail) { detail.chosen[i] = choice[m]; for (let j = 0; j < A; j++) detail.probs[i * A + j] = pr[j]; }
      if (candIdx >= 0) {
        const pc = pr[candIdx]; const fc = ev[candIdx].f;
        if (fc.ratio <= 1) affordableCand++;
        for (const k of COMPONENT_KEYS) compCandSum[k] += ev[candIdx].c[k];
        const any = 1 - pr[outsideIdx] - pr[delayIdx];
        addSub('market', t.market, pc, any);
        addSub('language', fc.langOk ? 'supported' : 'unsupported', pc, any);
        addSub('literacy', t.digitalLiteracy < 0.4 ? 'low (<0.4)' : t.digitalLiteracy < 0.7 ? 'medium' : 'high (≥0.7)', pc, any);
        addSub('groupSize', t.groupSize === 1 ? 'solo' : t.groupSize <= 5 ? '2–5' : t.groupSize <= 9 ? '6–9' : '10+', pc, any);
        addSub('age', t.ageBand, pc, any);
        addSub('device', t.esimCapable ? 'eSIM-capable' : 'SIM only', pc, any);
        addSub('budget', t.spendingBand, pc, any);
        if (t.accessibilityNeed) addSub('accessibility', 'needs support', pc, any); else addSub('accessibility', 'no stated need', pc, any);
        if (detail) detail.pCand[i] = pc;
        if (choice[m] !== candIdx) {
          const rr = rejectionReasons(ev[candIdx], ev[choice[m]], alts[choice[m]], candOffer);
          for (let r = 0; r < REASONS.length; r++) if (rr.mask & (1 << r)) reasonAll[r]++;
          reasonDom[REASON_INDEX[rr.dominant]]++;
          if (detail) { detail.reasonMask[i] = rr.mask; detail.dominant[i] = REASON_INDEX[rr.dominant]; }
        }
      }
    }
  }
  const offerMetrics = alts.map((a, j) => {
    const sh = expShare[j] / n;
    const m = { id: a.id, name: a.name, kind: a.kind, brand: a.brand, expectedShare: round(sh, 5), realizedShare: round(realized[j] / n, 5) };
    if (a.kind !== 'outside' && a.kind !== 'delay') {
      const e = expShare[j] || 1e-12;
      Object.assign(m, { revenuePer1k: round((revenue[j] / n) * 1000, 2), costPer1k: round((cost[j] / n) * 1000, 2), contributionPer1k: round(((revenue[j] - cost[j]) / n) * 1000, 2),
        planFit: round(fitSum[j] / e, 4), dataSufficiency: round(suffSum[j] / e, 4), exhaustionRate: round(exhaustSum[j] / e, 4), activationSuccess: round(actSum[j] / e, 4), satisfactionProxy: round(satSum[j] / e, 4), dataVolumeGBPer1k: round((gbSum[j] / n) * 1000, 1) });
    }
    return m;
  });
  const own = offerMetrics.filter((m) => m.brand === 'own' && m.kind !== 'outside');
  const purchasable = offerMetrics.filter((m) => m.kind !== 'outside' && m.kind !== 'delay');
  const totE = purchasable.reduce((s, m) => s + m.expectedShare, 0) || 1e-12;
  const market = {
    n, groups: groupsN,
    anyPurchase: round(totE, 5),
    outsideRate: round(expShare[outsideIdx] / n, 5), delayRate: round(expShare[delayIdx] / n, 5),
    ownShare: round(own.reduce((s, m) => s + m.expectedShare, 0), 5),
    competitorShare: round(purchasable.filter((m) => m.brand === 'competitor').reduce((s, m) => s + m.expectedShare, 0), 5),
    ownContributionPer1k: round(own.reduce((s, m) => s + m.contributionPer1k, 0), 2),
    ownRevenuePer1k: round(own.reduce((s, m) => s + m.revenuePer1k, 0), 2),
    planFit: round(purchasable.reduce((s, m) => s + m.expectedShare * m.planFit, 0) / totE, 4),
    dataSufficiency: round(purchasable.reduce((s, m) => s + m.expectedShare * m.dataSufficiency, 0) / totE, 4),
    satisfactionProxy: round(purchasable.reduce((s, m) => s + m.expectedShare * m.satisfactionProxy, 0) / totE, 4),
    groupAdoption: groupsN ? round(groupAdoptExp / groupsN, 5) : null,
    groupAdoptionRealized: groupsN ? round(groupAdoptReal / groupsN, 5) : null,
  };
  let candidate = null;
  if (candIdx >= 0) {
    const cm = offerMetrics[candIdx];
    const rejected = n - realized[candIdx];
    candidate = { ...cm, affordableShare: round(affordableCand / n, 4),
      meanComponents: Object.fromEntries(COMPONENT_KEYS.map((k) => [k, round(compCandSum[k] / n, 4)])),
      rejections: Math.round(rejected),
      reasons: REASONS.map((r, i) => ({ code: r, count: reasonAll[i], share: rejected ? round(reasonAll[i] / rejected, 4) : 0, dominantCount: reasonDom[i], dominantShare: rejected ? round(reasonDom[i] / rejected, 4) : 0 }))
        .filter((r) => r.count > 0).sort((a, b) => b.dominantCount - a.dominantCount || b.count - a.count),
      subgroups: Object.fromEntries(Object.entries(sub).map(([dim, rows]) => [dim, Object.entries(rows).map(([key, r]) => ({ key, n: r.n, adoption: round(r.cand / r.n, 4), anyPurchase: round(r.any / r.n, 4) })).sort((a, b) => b.n - a.n)])) };
  }
  return { scenario: S, alternatives: alts.map((a) => ({ id: a.id, name: a.name, kind: a.kind, brand: a.brand })), offers: offerMetrics, market, candidate, detail: detail ? serializeDetail(detail) : null };
}

function serializeDetail(d) { return { chosen: Array.from(d.chosen), pCand: Array.from(d.pCand, (v) => round(v, 4)), reasonMask: Array.from(d.reasonMask), dominant: Array.from(d.dominant), probs: Array.from(d.probs, (v) => round(v, 4)) }; }

/** Subsample whole groups for bounded workloads (optimisation, variability). Deterministic. */
export function groupSubsample(popl, maxTwins) {
  if (popl.twins.length <= maxTwins) return null;
  const step = popl.twins.length / maxTwins;
  const keep = new Set(); let acc = 0;
  popl.groups.forEach((g, i) => { if (i % Math.max(1, Math.round(step)) === 0 && acc < maxTwins) { keep.add(g.id); acc += g.size; } });
  return (g) => keep.has(g.id);
}

/** Dynamic customer state: day-by-day experience simulation for twins who adopted the candidate (bounded sample). */
export function simulateExperience(popl, offer, scenarioIn, params, detail, candIdx, maxTwins = 1500) {
  const ctx = buildContext(popl, scenarioIn, params); const S = ctx.scenario;
  const rng = new Rng(popl.meta.seed, STREAMS.EXPERIENCE);
  const adopters = []; for (let i = 0; i < popl.twins.length && adopters.length < maxTwins; i++) if (detail.chosen[i] === candIdx) adopters.push(i);
  const byGroup = new Map();
  for (const i of adopters) { const g = popl.twins[i].groupId; if (!byGroup.has(g)) byGroup.set(g, []); byGroup.get(g).push(i); }
  let exhausted = 0, exhaustDaySum = 0, topUps = 0, actFail = 0, satSum = 0;
  const states = {};
  for (const [gid, mem] of byGroup) {
    const t0 = popl.twins[mem[0]]; const trip = ctx.context === 'traveler' ? Math.max(1, Math.round(t0.tripDays * S.tripDaysMult)) : 30;
    const pooled = offer.kind === 'group' && offer.allocationRule === 'free';
    const grp = ctx.groupsById.get(gid);
    const units = offer.kind === 'group' ? Math.max(1, Math.ceil(grp.size / offer.maxGroupSize)) : 1;
    let pool = pooled ? offer.sharedPoolGB * units * Math.ceil(trip / offer.validityDays) * (mem.length / grp.size) + offer.dataGB * mem.length : 0;
    const st = mem.map((i) => {
      const t = popl.twins[i]; const ev = evaluateOffer(t, offer, ctx);
      const own = pooled ? 0 : offer.kind === 'group' ? ((offer.sharedPoolGB * units) / grp.size + offer.dataGB) * ev.f.renewals : offer.dataGB * ev.f.renewals;
      const failed = rng.next() > ev.f.activationSuccess;
      return { i, t, ev, remaining: own, sat: 0.55 + 0.3 * ev.f.fit, exhaustedDay: null, topUp: false, failed, events: failed ? ['ACTIVATION_FAILURE_DAY1'] : [] };
    });
    for (let day = 1; day <= trip; day++) {
      for (const s of st) {
        if (day === 1 && s.failed) { s.sat -= 0.15; continue; }
        const use = s.t.dailyDataGB * S.demandMult * Math.exp(rng.normal(0, 0.35));
        if (rng.next() < S.congestion * 0.5) { s.sat -= 0.01 * s.t.reliabilityPref; }
        if (pooled) { if (pool >= use) pool -= use; else if (s.exhaustedDay === null) { s.exhaustedDay = day; } }
        else if (s.remaining >= use) s.remaining -= use; else if (s.exhaustedDay === null) s.exhaustedDay = day;
        if (s.exhaustedDay !== null && !s.topUp) {
          const spent = s.ev.f.perPersonCost; const topUpPrice = 15;
          if (s.t.budget * S.budgetMult - spent >= topUpPrice && rng.next() < 0.6) { s.topUp = true; s.remaining += 5; if (pooled) pool += 5; s.events.push(`TOP_UP_DAY${day}`); s.exhaustedDay = null; }
          else s.sat -= 0.02;
        }
      }
    }
    for (const s of st) {
      const wasExhausted = s.exhaustedDay !== null || s.topUp;
      if (wasExhausted) { exhausted++; exhaustDaySum += s.exhaustedDay ?? trip; }
      if (s.topUp) topUps++; if (s.failed) actFail++;
      s.sat = clamp(s.sat, 0, 1); satSum += s.sat;
      if (s.exhaustedDay !== null) s.events.push(`DATA_EXHAUSTED_DAY${s.exhaustedDay}`);
      states[s.t.id] = { satisfaction: round(s.sat, 3), events: s.events, synthetic: true };
    }
  }
  const k = adopters.length || 1;
  return { simulatedAdopters: adopters.length, sampled: adopters.length >= maxTwins, exhaustionRate: round(exhausted / k, 4), meanExhaustionDay: exhausted ? round(exhaustDaySum / exhausted, 1) : null,
    topUpRate: round(topUps / k, 4), activationFailureRate: round(actFail / k, 4), meanSatisfaction: round(satSum / k, 4), states,
    note: 'Day-by-day synthetic experience simulation with illustrative usage noise (log-sd 0.35), 60% top-up propensity and a 15 SAR / 5 GB illustrative top-up.' };
}
