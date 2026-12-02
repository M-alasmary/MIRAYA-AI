import { test, assert } from '../harness.js';
import { generatePopulation } from '../../src/core/population.js';
import { buildContext, runMarket, decisionDraws } from '../../src/core/simulation.js';
import { evaluateOffer, rejectionReasons, COMPONENT_KEYS } from '../../src/core/behavioral.js';
import { normalizeOffer } from '../../src/core/products.js';
import { getCatalog } from '../../data/catalog.js';
import { DEFAULT_PARAMS } from '../../src/core/model.js';
import { resolveScenario } from '../../data/scenarios.js';

const G = 'Behavioral mechanisms';
const popl = generatePopulation({ preset: 'pilgrims', size: 600, seed: 99 });
const ctx = (s = 'normal') => buildContext(popl, s, DEFAULT_PARAMS);
const ind = (o = {}) => normalizeOffer({ id: 'I', name: 'I', kind: 'individual', priceSAR: 80, dataGB: 20, validityDays: 21, activation: { physicalSim: true, esim: true }, languages: ['ar', 'en'], support: 'digital', ...o });
const grp = (o = {}) => normalizeOffer({ id: 'G', name: 'G', kind: 'group', priceSAR: 400, sharedPoolGB: 150, minGroupSize: 2, maxGroupSize: 10, validityDays: 30, activation: { physicalSim: true, esim: true }, languages: ['ar', 'en'], support: 'hotline', ...o });
const twin = (pred) => popl.twins.find(pred);
const catalog = getCatalog('visitor').map(normalizeOffer);

test(G, 'Utility equals the sum of its decomposed components', () => {
  for (const t of popl.twins.slice(0, 100)) { const e = evaluateOffer(t, ind(), ctx()); assert.close(e.u, COMPONENT_KEYS.reduce((s, k) => s + e.c[k], 0), 1e-9); }
});
test(G, 'Increasing price reduces affordability', () => {
  for (const t of popl.twins.slice(0, 50)) assert(evaluateOffer(t, ind({ priceSAR: 150 }), ctx()).c.affordability < evaluateOffer(t, ind({ priceSAR: 80 }), ctx()).c.affordability);
});
test(G, 'Relevant price changes move modeled adoption (common draws)', () => {
  const d = decisionDraws(popl.meta.seed, popl.twins.length, 0);
  const lo = runMarket(popl, [...catalog, grp({ priceSAR: 300 })], 'normal', DEFAULT_PARAMS, { candidateId: 'G', draws: d }).candidate.expectedShare;
  const hi = runMarket(popl, [...catalog, grp({ priceSAR: 600 })], 'normal', DEFAULT_PARAMS, { candidateId: 'G', draws: d }).candidate.expectedShare;
  assert(lo > hi, `adoption at 300 (${lo}) should exceed adoption at 600 (${hi})`);
});
test(G, 'More suitable data improves data sufficiency where it was short', () => {
  const t = twin((x) => x.dailyDataGB * x.tripDays > 30);
  const a = evaluateOffer(t, ind({ dataGB: 10 }), ctx()), b = evaluateOffer(t, ind({ dataGB: 60 }), ctx());
  assert(a.f.s < 1 && b.f.s > a.f.s && b.c.data > a.c.data);
});
test(G, 'Multilingual onboarding removes language friction for covered languages', () => {
  const t = twin((x) => x.lang === 'ur');
  const a = evaluateOffer(t, ind(), ctx()), b = evaluateOffer(t, ind({ multilingualOnboarding: true }), ctx());
  assert(a.c.language < 0 && b.c.language === 0 && b.f.friction < a.f.friction);
  const h = twin((x) => x.lang === 'ha'); if (h) assert(evaluateOffer(h, ind({ multilingualOnboarding: true }), ctx()).c.language < 0, 'Hausa is outside the pack');
});
test(G, 'Activation compatibility gates the offer (eSIM-only vs SIM-only device)', () => {
  const t = twin((x) => !x.esimCapable);
  const e = evaluateOffer(t, ind({ activation: { physicalSim: false, esim: true } }), ctx());
  assert(!e.f.compatible && e.c.activation === -DEFAULT_PARAMS.beta.deviceIncompat);
  const chosen = evaluateOffer(t, ind(), ctx());
  assert(rejectionReasons(e, chosen, { kind: 'individual', brand: 'own' }, ind()).dominant === 'DEVICE_INCOMPATIBLE');
});
test(G, 'Competitor discounts raise competitor utility only', () => {
  const t = popl.twins[3]; const comp = catalog.find((o) => o.brand === 'competitor'), own = catalog.find((o) => o.brand === 'own');
  const c0 = ctx(), c1 = buildContext(popl, resolveScenario('competitor_discount'), DEFAULT_PARAMS);
  assert(evaluateOffer(t, comp, c1).u > evaluateOffer(t, comp, c0).u); assert.close(evaluateOffer(t, own, c1).u, evaluateOffer(t, own, c0).u, 1e-12);
});
test(G, 'Network congestion lowers modeled reliability', () => {
  const t = twin((x) => x.reliabilityPref > 0.3);
  assert(evaluateOffer(t, ind(), buildContext(popl, 'peak_congestion', DEFAULT_PARAMS)).c.reliability < evaluateOffer(t, ind(), ctx()).c.reliability);
});
test(G, 'Group-size changes affect pooled-data calculations', () => {
  const t = twin((x) => x.groupSize >= 4); const c = ctx(); const g = c.groupsById.get(t.groupId);
  const base = evaluateOffer(t, grp(), c);
  const bigger = { ...c, groupsById: new Map(c.groupsById).set(t.groupId, { ...g, size: g.size * 2, dailyDemandGB: g.dailyDemandGB * 2 }) };
  const e2 = evaluateOffer(t, grp({ maxGroupSize: 20 }), bigger);
  assert(e2.f.s <= base.f.s, 'doubling group demand on the same pool cannot improve sufficiency');
  assert.close(base.f.s, Math.min(1, (150 * Math.ceil(g.size / 10) * Math.ceil(t.tripDays / 30)) / (g.dailyDemandGB * t.tripDays)), 1e-9);
});
test(G, 'Equal allocation protects light users relative to free pooling', () => {
  const g = popl.groups.find((x) => x.size >= 4); const mem = g.members.map((i) => popl.twins[i]); const light = mem.reduce((a, b) => (a.dailyDataGB < b.dailyDataGB ? a : b));
  const pool = Math.round(g.dailyDemandGB * light.tripDays * 0.7);
  const free = evaluateOffer(light, grp({ sharedPoolGB: pool, allocationRule: 'free', maxGroupSize: 20 }), ctx());
  const eq = evaluateOffer(light, grp({ sharedPoolGB: pool, allocationRule: 'equal', maxGroupSize: 20 }), ctx());
  assert(eq.f.s >= free.f.s);
});
test(G, 'Price above budget produces PRICE_ABOVE_BUDGET', () => {
  const t = popl.twins[0]; const e = evaluateOffer(t, ind({ priceSAR: t.budget * 3 }), ctx());
  assert(e.f.ratio > 1); const r = rejectionReasons(e, evaluateOffer(t, ind({ priceSAR: 10 }), ctx()), { kind: 'individual', brand: 'own' }, ind());
  assert(r.dominant === 'PRICE_ABOVE_BUDGET');
});
test(G, 'Probabilities form a distribution and decisions are reproducible', () => {
  const d = decisionDraws(popl.meta.seed, popl.twins.length, 0);
  const a = runMarket(popl, catalog, 'normal', DEFAULT_PARAMS, { draws: d, detail: true }), b = runMarket(popl, catalog, 'normal', DEFAULT_PARAMS, { draws: d, detail: true });
  assert.deepEqual(a.detail.chosen, b.detail.chosen);
  const A = a.alternatives.length; for (let i = 0; i < 50; i++) assert.close(a.detail.probs.slice(i * A, i * A + A).reduce((s, v) => s + v, 0), 1, 1e-3);
  assert.close(a.offers.reduce((s, o) => s + o.expectedShare, 0), 1, 1e-3);
});
test(G, 'New customers have no fabricated history; residents compare against an existing plan', () => {
  assert(popl.twins.every((t) => t.history.length === 0 && t.lifecycle === 'new'));
  const res = generatePopulation({ preset: 'families', size: 200, seed: 1 });
  const r = runMarket(res, getCatalog('resident').map(normalizeOffer), 'normal', DEFAULT_PARAMS, {});
  assert(r.alternatives.some((a) => a.id === 'RETAIN') && r.market.outsideRate > 0);
});
