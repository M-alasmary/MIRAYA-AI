// MIRAYA Core — Explainability Engine: per-twin utility decomposition and narrative explanations.
// Explanations are computed from the same equations that produced the decision; nothing is generated post hoc.
import { runMarket, decisionDraws, buildContext, evaluateTwinAll, alternativesFor } from './simulation.js';
import { rejectionReasons, COMPONENT_KEYS, COMPONENT_LABELS, REASON_TEXT, decodeReasonMask } from './behavioral.js';
import { LANGUAGE_NAMES } from './model.js';
import { round } from './stats.js';

export function explainTwin(popl, offers, scenario, params, twinId, candidateId, replicate = 0) {
  const idx = popl.twins.findIndex((t) => t.id === twinId);
  if (idx < 0) throw new Error(`Twin ${twinId} not found.`);
  const t = popl.twins[idx];
  const draws = decisionDraws(popl.meta.seed, popl.twins.length, replicate);
  const run = runMarket(popl, offers, scenario, params, { candidateId, draws, groupFilter: (g) => g.id === t.groupId, detail: true });
  const alts = alternativesFor(popl, offers);
  const ctx = buildContext(popl, scenario, params);
  const evs = evaluateTwinAll(t, alts, ctx);
  const A = alts.length;
  const probs = run.detail.probs.slice(idx * A, idx * A + A);
  const chosen = run.detail.chosen[idx];
  const ci = alts.findIndex((a) => a.id === candidateId);
  const table = alts.map((a, j) => ({ id: a.id, name: a.name, kind: a.kind, brand: a.brand, utility: round(evs[j].u, 3), probability: probs[j],
    components: Object.fromEntries(COMPONENT_KEYS.map((k) => [k, round(evs[j].c[k], 3)])),
    facts: a.kind === 'delay' ? null : { perPersonCostSAR: round(evs[j].f.perPersonCost, 2), costToBudget: round(evs[j].f.ratio, 3), dataSufficiency: round(evs[j].f.s, 3), renewals: evs[j].f.renewals, languageSupported: evs[j].f.langOk, compatible: evs[j].f.compatible, activationFriction: round(evs[j].f.friction || 0, 3) } }));
  let reasons = null, narrative;
  const who = `Synthetic twin ${t.id} (${t.market.replace(/_/g, ' ')}, ${LANGUAGE_NAMES[t.lang] || t.lang} speaker, age ${t.ageBand}, ${t.groupSize > 1 ? `group of ${t.groupSize}` : 'travelling solo'}, budget ${t.budget} SAR)`;
  if (ci >= 0 && chosen !== ci) {
    const rr = rejectionReasons(evs[ci], evs[chosen], alts[chosen], alts[ci]);
    reasons = { dominant: rr.dominant, all: decodeReasonMask(rr.mask), contributions: rr.contributions.map((c) => ({ ...c, label: COMPONENT_LABELS[c.component], delta: round(c.delta, 3) })) };
    const listed = reasons.all.filter((r) => r !== rr.dominant).slice(0, 3).map((r) => REASON_TEXT[r]);
    narrative = `${who} chose "${alts[chosen].name}" instead of "${alts[ci].name}". Dominant reason: ${REASON_TEXT[rr.dominant]}.${listed.length ? ` Also: ${listed.join('; ')}.` : ''}`;
  } else if (ci >= 0) {
    const others = table.filter((_, j) => j !== ci).sort((a, b) => b.utility - a.utility);
    const runner = others[0];
    const adv = COMPONENT_KEYS.map((k) => ({ k, d: evs[ci].c[k] - runner.components[k] })).filter((x) => x.d > 0.05).sort((a, b) => b.d - a.d).slice(0, 3);
    reasons = { accepted: true, advantages: adv.map((x) => ({ component: x.k, label: COMPONENT_LABELS[x.k], delta: round(x.d, 3) })), runnerUp: runner.name };
    narrative = `${who} chose "${alts[ci].name}". Versus the runner-up "${runner.name}", its largest modeled advantages were ${adv.map((x) => `${COMPONENT_LABELS[x.k].toLowerCase()} (+${x.d.toFixed(2)})`).join(', ') || 'small; the choice reflects modeled preference variation'}.`;
  } else narrative = `${who} chose "${alts[chosen].name}".`;
  const groupInfo = t.groupSize > 1 ? { groupId: t.groupId, size: t.groupSize, role: t.groupRole, members: popl.groups.find((g) => g.id === t.groupId).members.map((i) => popl.twins[i].id),
    note: 'Group offers are chosen collectively (influence-weighted two-stage logit); the leader carries 1.6× influence.' } : null;
  return { twin: t, synthetic: true, chosen: alts[chosen].id, chosenName: alts[chosen].name, probabilities: table, reasons, narrative, groupInfo,
    method: 'Utility decomposition from MIRAYA-BHV; reason codes from component differences and explicit constraints.' };
}
