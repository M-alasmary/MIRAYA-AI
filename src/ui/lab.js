// MIRAYA Decision Lab controller: state, routing, worker client, actions, inspector, assistant, presentation mode.
import { VIEWS, NAV, genomeView } from './views.js';
import { esc, $, $$, toast, download, pct, num, table, html } from './dom.js';
import { exportJson, twinsCsv, recordCsv, recordMarkdown, validateImported } from './exporters.js';
import { DEFAULT_CONFIG, normalizeConfig, validateConfig, STAGES } from '../orchestrator.js';
import { ExperimentStore } from '../core/memory.js';
import { ParamRegistry, ingestFinding, proposeUpdate, approveProposal } from '../core/registry.js';
import { buildGraph } from '../core/knowledge.js';
import { explainTwin } from '../core/explain.js';
import { answer, sanitize } from '../core/assistant.js';
import { preferencePick } from '../core/optimization.js';
import { normalizeOffer, validateOffer } from '../core/products.js';
import { PRESETS } from '../../data/presets.js';
import { SCENARIOS, resolveScenario } from '../../data/scenarios.js';
import { RESEARCH_FIXTURES } from '../../data/research-fixtures.js';
import { REASONS, REASON_TEXT, COMPONENT_LABELS } from '../core/behavioral.js';
import { decodeNeedMask } from '../core/needs.js';
import { LANGUAGE_NAMES } from '../core/model.js';

// ---------------------------------------------------------------- storage
function safeStorage() {
  try { const k = '__miraya_probe'; localStorage.setItem(k, '1'); localStorage.removeItem(k); return localStorage; }
  catch { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), get length() { return m.size; }, key: (i) => [...m.keys()][i] }; }
}
const storage = safeStorage();

// ---------------------------------------------------------------- app state
const params = new URLSearchParams(location.search);
const initialPreset = PRESETS[params.get('preset')] ? params.get('preset') : 'pilgrims';
const app = {
  config: normalizeConfig({ ...DEFAULT_CONFIG, preset: initialPreset }),
  form: null, state: null, view: 'overview', mode: 'exec', lang: 'en', running: false, progress: {}, formErrors: [],
  selectedTwin: null, selectedNeed: null, selectedPareto: null, localPick: null, worldFilter: '',
  chat: [], audit: [], asking: false, cf: null, cfInput: { pricePct: -10, sharedPoolGB: 0, dataGB: 0 }, cfRunning: false, cfError: null,
  builder: null, builderCheck: null, compare: null, arenaOverride: null, learning: {}, kq: null, replayResult: null, historyReplay: null, replaying: null, importResult: null,
  reducedMotion: false, cachedRun: false,
  store: new ExperimentStore(storage), paramRegistry: new ParamRegistry(storage), graph: null,
};
app.graph = buildGraph(app.store.list());
function defaultForm(presetId, scenarioId = 'normal') {
  const p = PRESETS[presetId], s = resolveScenario(scenarioId);
  return { budgetMult: 1, budgetSigma: p.budget.sigma, dailyDataMult: 1, tripDaysMean: '', groupSizeMean: '', competitorDiscount: s.competitorDiscount, congestion: s.congestion,
    offer: { enabled: false, physicalSim: true, esim: true, multilingualOnboarding: true, accessibility: false } };
}
app.form = defaultForm(app.config.preset);

// ---------------------------------------------------------------- worker client
let worker, seq = 0; const pending = new Map();
function spawn() {
  worker = new Worker(new URL('../worker.js', import.meta.url), { type: 'module' });
  worker.onmessage = (e) => {
    const m = e.data; const p = pending.get(m.id); if (!p) return;
    if (m.type === 'progress') { p.onProgress?.(m.evt); return; }
    pending.delete(m.id);
    if (m.type === 'error') p.reject(Object.assign(new Error(m.error.message), m.error)); else p.resolve(m);
  };
  worker.onerror = (e) => { for (const p of pending.values()) p.reject(new Error(`Compute worker failed: ${e.message || 'unknown error'}`)); pending.clear(); };
}
spawn();
const call = (type, payload, onProgress) => new Promise((resolve, reject) => { const id = ++seq; pending.set(id, { resolve, reject, onProgress }); worker.postMessage({ id, type, payload }); });
function cancelAll() { worker.terminate(); for (const p of pending.values()) p.reject(Object.assign(new Error('Cancelled by user.'), { code: 'CANCELLED' })); pending.clear(); spawn(); }

// ---------------------------------------------------------------- rendering
const status = (t) => { $('#status').textContent = t; };
function renderNav() {
  const done = new Set((app.state?.timeline || []).filter((t) => t.status === 'completed').map((t) => t.agent));
  const failed = new Set((app.state?.timeline || []).filter((t) => t.status === 'failed').map((t) => t.agent));
  $('#lab-nav').innerHTML = NAV.map((n) => n.sec ? `<div class="sec">${esc(app.lang === 'ar' ? n.sec.ar : n.sec.en)}</div>`
    : `<a href="#${n.id}" ${app.view === n.id ? 'aria-current="page"' : ''}><span class="n">${esc(n.n)}</span><span ${app.lang === 'ar' ? 'lang="ar"' : ''}>${esc(app.lang === 'ar' ? n.ar : n.en)}</span>${n.agent ? `<span class="dot ${app.progress[n.agent] === 'running' ? 'run' : failed.has(n.agent) ? 'fail' : done.has(n.agent) ? 'done' : ''}" aria-hidden="true"></span>` : '<span></span>'}</a>`).join('');
}
function render(keepScroll = true) {
  const y = window.scrollY;
  document.body.classList.toggle('exec', app.mode === 'exec'); document.body.classList.toggle('tech', app.mode === 'tech');
  document.body.classList.toggle('reduced-motion', app.reducedMotion);
  document.documentElement.dir = app.lang === 'ar' ? 'rtl' : 'ltr'; document.documentElement.lang = app.lang;
  // Engine output is English in this prototype: keep analytical content LTR so the bidi algorithm does not garble it.
  $('#view').setAttribute('dir', 'ltr'); $('#view').setAttribute('lang', 'en'); $('#inspector').setAttribute('dir', 'ltr');
  $$('.lab-top .mode-switch button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.action === `mode:${app.mode}`)));
  $('#top-run').disabled = app.running;
  renderNav();
  try { $('#view').innerHTML = VIEWS[app.view](app); }
  catch (err) { console.error(err); $('#view').innerHTML = `<div class="error-box" role="alert">This view could not be rendered: ${esc(err.message)}</div>`; }
  if (keepScroll) window.scrollTo(0, y);
}
function go(view) { if (!VIEWS[view]) view = 'overview'; app.view = view; if (location.hash !== `#${view}`) history.replaceState(null, '', `#${view}`); render(false); $('#view').focus({ preventScroll: true }); $('#lab-nav').classList.remove('open'); }
window.addEventListener('hashchange', () => { const v = location.hash.slice(1); if (v !== app.view && VIEWS[v]) { app.view = v; render(false); } });

// ---------------------------------------------------------------- config assembly
function buildConfig() {
  const f = app.form, p = PRESETS[app.config.preset];
  const overrides = {};
  if (Number(f.budgetMult) !== 1) overrides.budgetMult = Number(f.budgetMult);
  if (Math.abs(Number(f.budgetSigma) - p.budget.sigma) > 1e-9) overrides.budgetSigma = Number(f.budgetSigma);
  if (Number(f.dailyDataMult) !== 1) overrides.dailyDataMult = Number(f.dailyDataMult);
  if (f.tripDaysMean !== '' && f.tripDaysMean != null) overrides.tripDaysMean = Number(f.tripDaysMean);
  if (f.groupSizeMean !== '' && f.groupSizeMean != null) overrides.groupSizeMean = Number(f.groupSizeMean);
  const sc = resolveScenario(app.config.primaryScenario); const marketOverrides = {};
  if (Math.abs(Number(f.competitorDiscount) - sc.competitorDiscount) > 1e-9) marketOverrides.competitorDiscount = Number(f.competitorDiscount);
  if (Math.abs(Number(f.congestion) - sc.congestion) > 1e-9) marketOverrides.congestion = Number(f.congestion);
  let candidatePatch = app.config.candidatePatch || null;
  if (f.offer.enabled) {
    candidatePatch = {};
    for (const k of ['priceSAR', 'sharedPoolGB', 'dataGB', 'maxGroupSize', 'validityDays']) if (f.offer[k] !== undefined && f.offer[k] !== '') candidatePatch[k] = Number(f.offer[k]);
    candidatePatch.activation = { physicalSim: !!f.offer.physicalSim, esim: !!f.offer.esim };
    candidatePatch.multilingualOnboarding = !!f.offer.multilingualOnboarding; candidatePatch.accessibility = !!f.offer.accessibility;
    if (candidatePatch.accessibility) candidatePatch.support = 'hotline';
  }
  const seedRaw = String(app.config.seed).trim();
  return normalizeConfig({ ...app.config, seed: /^\d+$/.test(seedRaw) ? Number(seedRaw) : seedRaw, overrides, marketOverrides, candidatePatch });
}

// ---------------------------------------------------------------- pipeline
async function runPipeline(until = 'BOARDROOM', extra = {}) {
  if (app.running) return;
  const cfg = buildConfig(); Object.assign(cfg, extra);
  const errors = validateConfig(cfg);
  app.formErrors = errors;
  if (errors.length) { app.view = 'overview'; render(); status('Input validation failed.'); return; }
  app.running = true; app.progress = {}; app.cachedRun = false; app.replayResult = null; app.cf = null; app.compare = null; app.arenaOverride = null; app.builder = null; app.builderCheck = null; app.localPick = null; app.selectedPareto = null;
  status(`Running ${until === 'BOARDROOM' ? 'full pipeline' : `pipeline until ${until}`}…`);
  render();
  const digest = app.store.digestFor(cfg.preset);
  const t0 = performance.now();
  try {
    const res = await call('run', { config: cfg, params: app.paramRegistry.active().params, until, memoryHint: digest?.config ? { experimentId: digest.experimentId, config: digest.config } : null, approvedEvidence: app.store.listEvidence() },
      (evt) => { if (evt.type === 'stage-start') app.progress[evt.agent] = 'running'; else app.progress[evt.agent] = evt.type === 'stage-done' ? 'done' : 'failed'; status(`${evt.agent}: ${evt.type.replace('stage-', '')}`); if (app.view === 'overview') render(); else renderNav(); });
    app.state = res.state; app.cachedRun = !!res.cached; app.config = { ...app.config, ...cfg, candidatePatch: cfg.candidatePatch };
    if (res.state.status === 'failed') { status(`Stopped at ${res.state.error.agent}: ${res.state.error.message}`); toast(`${res.state.error.agent} failed: ${res.state.error.message}`, 7000); }
    else {
      status(`${res.state.status === 'completed' ? 'Completed' : `Completed until ${until}`} in ${num(performance.now() - t0)} ms${res.cached ? ' (cached)' : ''}.`);
      if (res.state.record && !app.store.get(res.state.record.experimentId)) {
        try { app.store.save(res.state.record); app.graph = buildGraph(app.store.list()); } catch (err) { toast(err.message, 7000); }
      }
    }
  } catch (err) {
    status(err.code === 'CANCELLED' ? 'Run cancelled. Previous results kept.' : `Error: ${err.message}`);
    if (err.code !== 'CANCELLED') toast(err.message, 7000);
  } finally { app.running = false; app.progress = {}; render(); }
}

// ---------------------------------------------------------------- inspector
function offersFor(s) { return s.multiverse || s.candidate ? [...s.catalog, s.candidate] : s.catalog; }
function openInspector(twinId) {
  const s = app.state; if (!s?.population) return;
  let r;
  try { r = explainTwin(s.population, offersFor(s), s.primaryScenario, s.params, twinId, s.candidate?.id ?? null); }
  catch (err) { toast(err.message); return; }
  app.selectedTwin = twinId;
  const t = r.twin; const panel = $('#inspector');
  const cand = r.probabilities.find((x) => x.id === s.candidate?.id), chosen = r.probabilities.find((x) => x.id === r.chosen);
  const comps = Object.keys(COMPONENT_LABELS);
  const ubar = (row, color) => comps.map((k) => { const v = row.components[k]; const w = Math.min(50, Math.abs(v) * 12); return `<div class="ubar"><span>${esc(COMPONENT_LABELS[k])}</span><span class="z"><i style="${v >= 0 ? `inset-inline-start:50%;width:${w}%` : `inset-inline-start:${50 - w}%;width:${w}%`};background:${v >= 0 ? color : 'var(--coral)'}"></i></span><span class="mono" style="text-align:end">${v.toFixed(2)}</span></div>`; }).join('');
  const needMask = s.radar ? decodeNeedMask(s.radar.twinMasks[s.population.twins.findIndex((x) => x.id === twinId)]) : [];
  const exp = s.experience?.states?.[twinId];
  const attr = (k, v) => `<div><span>${esc(k)}</span><span>${esc(v)}</span></div>`;
  panel.innerHTML = `<div class="row"><h2 style="margin:0">${esc(t.id)}</h2><span class="synthetic-badge">Synthetic twin</span><span class="spacer"></span><button class="btn btn-sm" data-action="close-inspector" aria-label="Close inspector">Close</button></div>
    <p class="small" style="margin-top:10px">${esc(r.narrative)}</p>
    <h3 class="small" style="margin-top:14px">Profile</h3><div class="attr">${[
      attr('Segment', t.segment.replace(/_/g, ' ')), attr('Market', t.market.replace(/_/g, ' ')), attr('Language', LANGUAGE_NAMES[t.lang] || t.lang), attr('Age band', t.ageBand),
      attr('Budget', `${t.budget} SAR`), attr('Spending band', t.spendingBand), attr('Price sensitivity', t.priceSens), attr('Daily data', `${t.dailyDataGB} GB`),
      attr('Trip / cycle', `${t.tripDays} days`), attr('Device', t.device.replace(/_/g, ' ')), attr('eSIM capable', t.esimCapable ? 'yes' : 'no'), attr('Digital literacy', t.digitalLiteracy),
      attr('Accessibility need', t.accessibilityNeed ? 'yes' : 'no'), attr('Support preference', t.supportPref.replace('_', '-')), attr('Reliability pref.', t.reliabilityPref), attr('Risk tolerance', t.riskTolerance),
      attr('Group', `${t.groupId} (${t.groupSize}, ${t.groupRole})`), attr('Sharing preference', t.sharePreference), attr('Lifecycle', t.lifecycle), attr('Existing plan', t.existingPlan ? `${t.existingPlan.costSAR} SAR / ${t.existingPlan.dataGB} GB` : 'none (new)')].join('')}</div>
    ${needMask.length ? `<h3 class="small" style="margin-top:14px">RADAR needs flagged</h3><div class="row">${needMask.map((n) => `<span class="tag teal">${esc(n.replace(/_/g, ' ').toLowerCase())}</span>`).join('')}</div>` : ''}
    <h3 class="small" style="margin-top:14px">Offer comparison</h3>${table(['Alternative', { label: 'U', num: true }, { label: 'P', num: true }, { label: 'Cost/person', num: true }, { label: 'Cost÷budget', num: true }, { label: 'Data suff.', num: true }, 'Lang', 'Compatible'],
      r.probabilities.map((x) => [html(`${x.id === r.chosen ? '<b>▶ </b>' : ''}${esc(x.name.replace(' (illustrative)', ''))}`), x.utility.toFixed(2), pct(x.probability), x.facts ? num(x.facts.perPersonCostSAR, 1) : '—', x.facts ? x.facts.costToBudget.toFixed(2) : '—', x.facts ? pct(x.facts.dataSufficiency, 0) : '—', x.facts ? (x.facts.languageSupported ? '✔' : '✖') : '—', x.facts ? (x.facts.compatible ? '✔' : '✖') : '—']))}
    ${cand ? `<h3 class="small" style="margin-top:14px">Utility breakdown — ${esc(cand.name)}</h3>${ubar(cand, 'var(--teal)')}` : ''}
    ${chosen && chosen !== cand ? `<h3 class="small" style="margin-top:14px">Utility breakdown — chosen: ${esc(chosen.name)}</h3>${ubar(chosen, 'var(--violet-text)')}` : ''}
    ${r.reasons && !r.reasons.accepted ? `<h3 class="small" style="margin-top:14px">Rejection reasons (computed)</h3><p class="small"><b class="mono">${esc(r.reasons.dominant)}</b> (dominant) — ${esc(REASON_TEXT[r.reasons.dominant] || '')}</p><ul class="small">${r.reasons.all.filter((x) => x !== r.reasons.dominant).map((x) => `<li><span class="mono">${esc(x)}</span> — ${esc(REASON_TEXT[x] || '')}</li>`).join('')}</ul>
      ${r.reasons.contributions.length ? table(['Component favouring the chosen alternative', { label: 'Δ utility', num: true }], r.reasons.contributions.map((c) => [c.label, c.delta.toFixed(3)])) : ''}` : ''}
    ${r.reasons?.accepted ? `<h3 class="small" style="margin-top:14px">Acceptance reasons (computed)</h3><ul class="small">${r.reasons.advantages.map((a) => `<li>${esc(a.label)} +${a.delta}</li>`).join('') || '<li>Modeled preference variation</li>'}</ul>` : ''}
    ${r.groupInfo ? `<h3 class="small" style="margin-top:14px">Group membership</h3><p class="tiny muted">${esc(r.groupInfo.note)}</p><div class="row">${r.groupInfo.members.map((id) => `<button class="btn btn-sm ${id === t.id ? 'btn-primary' : ''}" data-twin="${esc(id)}">${esc(id)}</button>`).join('')}</div>` : ''}
    ${exp ? `<h3 class="small" style="margin-top:14px">Simulated experience (dynamic state)</h3><p class="small">Satisfaction ${exp.satisfaction} · events: ${esc(exp.events.join(', ') || 'none')}</p>` : ''}
    <p class="tiny faint" style="margin-top:14px">${esc(r.method)}</p>`;
  panel.hidden = false; panel.focus();
  $$('.society .tw.sel').forEach((b) => b.classList.remove('sel'));
  $$(`.society .tw[data-twin="${CSS.escape(twinId)}"]`).forEach((b) => b.classList.add('sel'));
}
function closeInspector() { $('#inspector').hidden = true; app.selectedTwin = null; $$('.society .tw.sel').forEach((b) => b.classList.remove('sel')); }

function topReasonTwin() {
  const s = app.state; const det = s?.multiverse?.primary?.detail; if (!det) return null;
  const top = s.multiverse.primary.candidate.reasons[0]; if (!top) return null;
  const idx = det.dominant.findIndex((d) => REASONS[d] === top.code);
  return idx >= 0 ? s.population.twins[idx].id : null;
}

// ---------------------------------------------------------------- assistant
async function ask(q) {
  const question = sanitize(q); if (!question || app.asking) return;
  app.chat.push({ role: 'user', text: question }); app.asking = true; render();
  try {
    const res = await answer(question, app.state, {
      counterfactual: async (changes) => (await call('counterfactual', { changes })).result,
      explainTwin: (id) => explainTwin(app.state.population, offersFor(app.state), app.state.primaryScenario, app.state.params, id, app.state.candidate?.id ?? null),
    });
    app.chat.push({ role: 'bot', text: res.text, meta: `intent: ${res.intent}${res.toolCalls.length ? ` · tools: ${res.toolCalls.map((c) => c.tool).join(', ')}` : ''}${res.sources.length ? ` · sources: ${res.sources.join(', ')}` : ''}` });
    app.audit.push({ at: new Date().toLocaleTimeString(), intent: res.intent, calls: res.toolCalls.map((c) => `${c.tool}${c.args ? ` ${JSON.stringify(c.args)}` : ''}`).join('; ') || '—' });
  } catch (err) { app.chat.push({ role: 'bot', text: `I could not complete that: ${err.message}` }); }
  finally { app.asking = false; render(); const ch = $('#chat'); if (ch) ch.scrollTop = ch.scrollHeight; $('#ask')?.focus(); }
}

// ---------------------------------------------------------------- learning workflow
function learnIngest() {
  const id = $('#fixture')?.value; const fx = RESEARCH_FIXTURES.find((f) => f.id === id); if (!fx) return;
  const active = app.paramRegistry.active();
  const ing = ingestFinding(fx, active);
  app.learning = { fixtureId: id, steps: ing.steps };
  if (ing.ok) {
    app.learning.proposal = proposeUpdate(ing, active, fx);
    app.learning.steps.push({ step: 'propose_update', ok: true, detail: `Proposed version ${app.learning.proposal.version} (parent ${active.version}).` });
    try { app.store.addEvidence({ id: fx.id, title: fx.title, provenance: fx.provenance, evidenceClass: 'SYNTHETIC_FIXTURE', label: fx.label }); } catch (err) { app.learning.steps.push({ step: 'register_evidence', ok: false, detail: err.message }); }
  }
  render();
}
async function learnEvaluate() {
  const L = app.learning; if (!L.proposal) return;
  if (!app.state?.candidate) { toast('Run a simulation first so the proposal can be evaluated on a cohort.'); return; }
  try {
    const r = await call('compareParams', { paramsA: app.paramRegistry.active().params, paramsB: L.proposal.params });
    L.comparison = r.result; L.steps.push({ step: 'evaluate_and_compare', ok: true, detail: `Adoption ${pct(r.result.previous.adoption)} → ${pct(r.result.proposed.adoption)} on the current cohort (same draws). ${r.result.note}` });
  } catch (err) { L.steps.push({ step: 'evaluate_and_compare', ok: false, detail: err.message }); }
  render();
}
function learnApprove() {
  const L = app.learning; const name = $('#approver')?.value?.trim();
  try { L.registered = approveProposal(app.paramRegistry, L.proposal, name, L.comparison); L.steps.push({ step: 'approve_and_register', ok: true, detail: `Registered ${L.registered.version}; not activated automatically. Historical experiments remain pinned to their stored parameters.` }); L.proposal = null; L.comparison = null; }
  catch (err) { toast(err.message); }
  render();
}

// ---------------------------------------------------------------- presentation mode
const PRESENT = [
  { t: 'The problem', d: 'Historical data cannot describe needs that have not appeared yet: new visitors have no history, seasons change needs, and pilots are expensive. MIRAYA experiments first.', run: () => go('overview') },
  { t: 'Load the international pilgrim preset', d: 'Seeded society of 1,000 synthetic pilgrims (seed 2026). Every value is an illustrative assumption.', run: () => { resetPreset('pilgrims'); app.config.size = 1000; app.config.seed = 2026; go('overview'); } },
  { t: 'Run the simulation — WORLD', d: 'The orchestrator runs all eight agents. WORLD generates the cohort; the timeline shows real stage timings.', run: async () => { await runPipeline(); go('world'); } },
  { t: 'RADAR discovers mismatches', d: 'Needs are ranked by frequency × severity, with bootstrap intervals and contributing variables.', run: () => go('radar') },
  { t: 'GENESIS constructs Pilgrim Connect', d: 'Rules turn needs into typed components; 13 constraints validate; a price grid is scored by simulation.', run: () => go('genesis') },
  { t: 'MULTIVERSE compares with the baseline', d: 'Same cohort and identical random draws across baseline, candidate and scenarios.', run: () => go('multiverse') },
  { t: 'Inspect the leading rejection reason', d: 'Open a twin whose dominant reason is the most common one — the explanation is the utility decomposition itself.', run: () => { go('multiverse'); const id = topReasonTwin(); if (id) openInspector(id); } },
  { t: 'Change one variable', d: 'Price −10% with multilingual activation on. Only these inputs change.', run: () => { closeInspector(); app.cfInput = { ...app.cfInput, pricePct: -10, multilingual: true }; go('multiverse'); document.getElementById('counterfactual')?.scrollIntoView({ block: 'start' }); } },
  { t: 'Re-run with the same seed', d: 'The counterfactual preserves cohort and draws, then reports adoption, affordability, fit, contribution and subgroup changes.', run: async () => { await runCf(); document.getElementById('counterfactual')?.scrollIntoView({ block: 'start' }); } },
  { t: 'ARENA under adverse conditions', d: 'Ten challengers with thresholds; failures come with calculations and mitigations.', run: () => go('arena') },
  { t: 'EVOLUTION trade-offs', d: 'Constrained NSGA-II Pareto alternatives — gains and sacrifices are explicit.', run: () => go('evolution') },
  { t: 'TRUTH: HOLD FOR CUSTOMER VALIDATION', d: 'Variability, sensitivity and disparity — and a hold that no favourable result can override.', run: () => go('truth') },
  { t: 'Export the experiment', d: 'A self-describing JSON record with synthetic labels, seed, model version and core-results hash.', run: () => { if (app.state?.record) download(`${app.state.experimentId}.json`, exportJson(app.state.record)); go('boardroom'); } },
];
let pIdx = -1;
function renderPresent() {
  const el = $('#present');
  if (pIdx < 0) { el.hidden = true; document.body.classList.remove('presenting'); return; }
  document.body.classList.add('presenting'); el.hidden = false;
  const s = PRESENT[pIdx];
  el.innerHTML = `<span class="stepno">${pIdx + 1}/${PRESENT.length}</span><div><h3>${esc(s.t)}</h3><p>${esc(s.d)}</p></div><div class="row">${pIdx === 0 ? '<a class="btn btn-sm" href="../" target="_blank" rel="noopener">Open homepage</a>' : ''}<button class="btn btn-sm" data-action="present-prev" ${pIdx === 0 ? 'disabled' : ''}>Back</button><button class="btn btn-primary btn-sm" data-action="present-next">${pIdx === PRESENT.length - 1 ? 'Finish' : 'Next'}</button><button class="btn btn-sm btn-ghost" data-action="present-exit">Exit</button></div>`;
}
async function presentStep(i) { pIdx = i; renderPresent(); try { await PRESENT[i].run(); } catch (err) { toast(err.message); } renderPresent(); }

// ---------------------------------------------------------------- misc actions
function resetPreset(presetId = app.config.preset) {
  app.config = normalizeConfig({ ...DEFAULT_CONFIG, preset: presetId, seed: app.config.seed, size: app.config.size });
  app.form = defaultForm(presetId); app.formErrors = [];
}
async function runCf() {
  if (!app.state?.candidate) { app.cfError = 'Run the simulation first.'; render(); return; }
  const c = app.cfInput, s = app.state, ch = {};
  if (Number(c.pricePct)) ch.pricePct = Number(c.pricePct);
  if (s.candidate.kind === 'group' && Number(c.sharedPoolGB)) ch.sharedPoolGB = Number(c.sharedPoolGB);
  if (s.candidate.kind === 'individual' && Number(c.dataGB)) ch.dataGB = Number(c.dataGB);
  if (c.maxGroupSize !== undefined && c.maxGroupSize !== '' && Number(c.maxGroupSize) !== s.candidate.maxGroupSize) ch.maxGroupSize = Number(c.maxGroupSize);
  if (c.competitorDiscount !== undefined && c.competitorDiscount !== '') ch.competitorDiscount = Number(c.competitorDiscount);
  if (c.congestion !== undefined && c.congestion !== '') ch.congestion = Number(c.congestion);
  if (c.tripDaysMult !== undefined && c.tripDaysMult !== '') ch.tripDaysMult = Number(c.tripDaysMult);
  if (c.multilingual !== undefined) ch.multilingual = !!c.multilingual;
  app.cfRunning = true; app.cfError = null; render();
  try { app.cf = (await call('counterfactual', { changes: ch, scenarioId: s.config.primaryScenario })).result; }
  catch (err) { app.cfError = err.message === 'Run a simulation first.' ? 'The compute worker was reset (e.g. after Cancel). Re-run the simulation.' : err.message; }
  finally { app.cfRunning = false; render(); }
}
async function runArenaFor(offer) {
  status('ARENA: running challengers…');
  try { app.arenaOverride = (await call('arena', { offer })).result; status('ARENA complete.'); go('arena'); }
  catch (err) { toast(err.violations ? `${err.message} ${err.violations.map((v) => v.code).join(', ')}` : err.message, 6000); status('ARENA failed.'); }
}
function exportCurrent(kind) {
  const s = app.state; if (!s) return;
  if (kind === 'json' && s.record) download(`${s.experimentId}.json`, exportJson(s.record));
  if (kind === 'csv' && s.population) download(`${s.experimentId}-twins.csv`, twinsCsv(s), 'text/csv');
  if (kind === 'md' && s.record) download(`${s.experimentId}-summary.md`, recordMarkdown(s.record), 'text/markdown');
}
async function replay(record, where) {
  app.replaying = record.experimentId; render(); status(`Replaying ${record.experimentId}…`);
  try {
    const r = (await call('replay', { record })).result;
    if (where === 'history') app.historyReplay = { id: record.experimentId, ...r }; else app.replayResult = r;
    status(r.identical ? 'Replay reproduced identical core results.' : 'Replay produced different core results.');
  } catch (err) { toast(err.message); status('Replay failed.'); }
  finally { app.replaying = null; render(); }
}

const ACTIONS = {
  run: () => runPipeline(), cancel: () => cancelAll(), present: () => presentStep(0),
  'present-next': () => (pIdx >= PRESENT.length - 1 ? ((pIdx = -1), renderPresent()) : presentStep(pIdx + 1)), 'present-prev': () => presentStep(Math.max(0, pIdx - 1)), 'present-exit': () => { pIdx = -1; renderPresent(); },
  reset: () => { resetPreset(); app.config.candidatePatch = null; app.config.candidateId = null; render(); toast('Preset defaults restored.'); },
  until: (a) => runPipeline(a), 'export-json': () => exportCurrent('json'), 'export-csv': () => exportCurrent('csv'), 'export-md': () => exportCurrent('md'),
  'replay-current': () => app.state?.record && replay(app.state.record, 'overview'),
  'select-candidate': (id) => { app.config.candidateId = id; app.config.candidatePatch = null; app.form.offer.enabled = false; runPipeline(); },
  challenge: (id) => { const o = app.state.genesis.candidates.find((c) => c.id === id); if (o) runArenaFor(o); },
  'rerun-arena': () => runArenaFor(app.state.candidate),
  'adopt-pareto': (id) => { const p = app.state.evolution.pareto.find((x) => x.id === id); if (p) runArenaFor(p.offer); },
  'builder-apply': () => {
    const b = app.builder; if (!b) { toast('Change a field first.'); return; }
    app.config.candidateId = app.state.candidate.origin === 'user-configured' ? app.config.candidateId : app.state.candidate.id;
    app.config.candidatePatch = { priceSAR: b.priceSAR, sharedPoolGB: b.sharedPoolGB, dataGB: b.dataGB, minGroupSize: b.minGroupSize, maxGroupSize: b.maxGroupSize, validityDays: b.validityDays, support: b.support, activation: { ...b.activation }, multilingualOnboarding: b.multilingualOnboarding, accessibility: b.accessibility, spendingCap: b.spendingCap, allocationRule: b.allocationRule };
    app.form.offer.enabled = false; runPipeline();
  },
  'builder-reset': () => { app.builder = null; app.builderCheck = null; app.config.candidatePatch = null; render(); },
  'compare-candidates': async () => { status('Comparing candidates…'); try { app.compare = (await call('compare', {})).result; status('Comparison complete.'); } catch (err) { toast(err.message); } render(); },
  'inspect-id': () => { const id = ($('#twin-id')?.value || '').trim().toUpperCase(); if (/^T-\d{5}$/.test(id)) openInspector(id); else toast('Enter a twin id like T-00042.'); },
  'inspect-top-reason': () => { const id = topReasonTwin(); if (id) openInspector(id); else toast('No rejecting twin found.'); },
  'run-cf': () => runCf(), 'close-inspector': () => closeInspector(),
  mode: (m) => { app.mode = m === 'tech' ? 'tech' : 'exec'; render(); }, lang: (l) => { app.lang = l === 'ar' ? 'ar' : 'en'; render(); },
  'learn-ingest': () => learnIngest(), 'learn-evaluate': () => learnEvaluate(), 'learn-approve': () => learnApprove(),
  'activate-version': (v) => { if (confirm(`Activate parameter version ${v} for NEW experiments? Historical experiments keep their stored parameters.`)) { app.paramRegistry.activate(v, 'lab user'); toast(`Version ${v} active for new experiments.`); render(); } },
  replay: (id) => { const r = app.store.get(id); if (r) replay(r, 'history'); },
  load: (id) => { const r = app.store.get(id); if (!r) return; app.config = normalizeConfig({ ...r.config }); app.form = defaultForm(r.config.preset, r.config.primaryScenario); toast(`Configuration of ${id} loaded. Its stored parameter version is used only for replay.`); go('overview'); },
  'exp-json': (id) => { const r = app.store.get(id); if (r) download(`${id}.json`, exportJson(r)); },
  'exp-csv': (id) => { const r = app.store.get(id); if (r) download(`${id}.csv`, recordCsv(r), 'text/csv'); },
  'exp-md': (id) => { const r = app.store.get(id); if (r) download(`${id}-summary.md`, recordMarkdown(r), 'text/markdown'); },
  delete: (id) => { if (confirm(`Permanently delete experiment ${id} from this browser's memory? This cannot be undone (export it first if needed).`)) { app.store.delete(id); app.graph = buildGraph(app.store.list()); render(); } },
  'import-open': () => $('#import-file')?.click(),
  'clear-memory': () => { if (confirm('Permanently delete ALL stored experiments, evidence records, parameter versions and audit logs from this browser? This cannot be undone.')) { app.store.clearAll(); for (const k of ['miraya.registry.params.v1', 'miraya.registry.learning.v1']) storage.removeItem(k); app.paramRegistry = new ParamRegistry(storage); app.graph = buildGraph([]); render(); toast('Local MIRAYA storage cleared.'); } },
};

// ---------------------------------------------------------------- events
document.addEventListener('click', (e) => {
  const a = e.target.closest('[data-action]');
  if (a && !a.disabled) { e.preventDefault(); const [name, ...rest] = a.dataset.action.split(':'); const arg = rest.join(':'); const fn = ACTIONS[name]; if (fn) fn(arg || undefined); return; }
  const tw = e.target.closest('[data-twin]'); if (tw) { openInspector(tw.dataset.twin); return; }
  const nd = e.target.closest('[data-need]'); if (nd) { app.selectedNeed = nd.dataset.need; render(); return; }
  const pr = e.target.closest('[data-pareto]'); if (pr) { app.selectedPareto = pr.getAttribute('data-pareto'); render(); return; }
  const q = e.target.closest('[data-ask]'); if (q) { ask(q.dataset.ask); return; }
  if (e.target.closest('#nav-toggle')) { const n = $('#lab-nav'); const o = n.classList.toggle('open'); $('#nav-toggle').setAttribute('aria-expanded', String(o)); }
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { if (!$('#inspector').hidden) closeInspector(); else if (pIdx >= 0) { pIdx = -1; renderPresent(); } }
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('circle[role=button]')) { e.preventDefault(); e.target.dispatchEvent(new MouseEvent('click', { bubbles: true })); }
});
document.addEventListener('submit', (e) => { e.preventDefault(); if (e.target.id === 'ask-form') { const v = $('#ask').value; $('#ask').value = ''; ask(v); } });
const SCENARIO_LINKED = ['primaryScenario'];
document.addEventListener('input', (e) => {
  const t = e.target; const v = t.type === 'checkbox' ? t.checked : t.value;
  if (t.dataset.bind) {
    const k = t.dataset.bind; const out = document.getElementById(`${t.id}-out`);
    if (['budgetMult', 'budgetSigma', 'dailyDataMult', 'competitorDiscount', 'congestion'].includes(k)) { app.form[k] = Number(v); if (out) out.textContent = k === 'competitorDiscount' ? pct(Number(v), 0) : k.endsWith('Mult') ? `×${Number(v).toFixed(2)}` : Number(v).toFixed(2); }
    else if (['tripDaysMean', 'groupSizeMean'].includes(k)) app.form[k] = v;
    else if (k.startsWith('w-')) { app.config.weights[k.slice(2)] = Number(v); if (out) out.textContent = Number(v).toFixed(1); }
    else if (k === 'seed') app.config.seed = v;
    else if (k === 'replicates') app.config.replicates = Number(v);
    else if (k === 'evoGen') app.config.evolution.maxGenerations = Number(v);
    else if (k === 'evoEval') app.config.evolution.maxEvaluations = Number(v);
    else if (k === 'evoPop') app.config.evolution.populationSize = Number(v);
    else if (k === 'offer-enabled') app.form.offer.enabled = !!v;
    else if (k === 'world-filter') { app.worldFilter = v; clearTimeout(app._ft); app._ft = setTimeout(() => { render(); const f = $('#world-filter'); if (f) { f.focus(); f.setSelectionRange(f.value.length, f.value.length); } }, 250); }
    else if (k === 'reduced-motion') { app.reducedMotion = !!v; render(); }
  }
  if (t.dataset.offer) app.form.offer[t.dataset.offer] = t.type === 'checkbox' ? t.checked : t.value;
  if (t.dataset.cf) app.cfInput[t.dataset.cf] = t.type === 'checkbox' ? t.checked : t.value;
  if (t.dataset.pref) { app.config.weights[t.dataset.pref] = Number(v); t.nextElementSibling.textContent = Number(v).toFixed(1); }
});
document.addEventListener('change', (e) => {
  const t = e.target;
  if (t.dataset.bind === 'preset') { app.config.preset = t.value; app.config.candidatePatch = null; app.config.candidateId = null; app.form = defaultForm(t.value, app.config.primaryScenario); render(); }
  else if (t.dataset.bind === 'size') app.config.size = Number(t.value);
  else if (SCENARIO_LINKED.includes(t.dataset.bind)) { app.config.primaryScenario = t.value; const s = resolveScenario(t.value); app.form.competitorDiscount = s.competitorDiscount; app.form.congestion = s.congestion; render(); }
  else if (t.dataset.scenario) { const id = t.dataset.scenario; app.config.scenarios = t.checked ? [...new Set([...app.config.scenarios, id])] : app.config.scenarios.filter((x) => x !== id); }
  else if (t.dataset.builder) {
    const b = app.builder || JSON.parse(JSON.stringify(app.state.candidate));
    const k = t.dataset.builder;
    if (['physicalSim', 'esim'].includes(k)) b.activation[k] = t.checked;
    else if (t.type === 'checkbox') b[k] = t.checked;
    else if (t.tagName === 'SELECT') b[k] = t.value;
    else b[k] = Number(t.value);
    app.builder = b; app.builderCheck = validateOffer(normalizeOffer(b), app.state.params); render();
  }
  else if (t.dataset.pref && app.state?.evolution) { app.localPick = preferencePick(app.state.evolution.pareto, app.config.weights); app.selectedPareto = app.localPick?.pickId; render(); }
  else if (t.dataset.kq) { app.kq = { ...(app.kq || { type: 'offersAddressingNeed', arg: 'GROUP_SHARING_GAP' }), [t.dataset.kq]: t.value }; if (t.dataset.kq === 'type') app.kq.arg = ['recurringRejectionReasons', 'experimentsForSegment'].includes(t.value) ? (app.graph.byType('SEGMENT')[0]?.id.replace('SEGMENT:', '') || '') : 'GROUP_SHARING_GAP'; render(); }
  else if (t.id === 'import-file' && t.files?.[0]) {
    const f = t.files[0];
    if (f.size > 5_000_000) { toast('File too large (limit 5 MB).'); return; }
    f.text().then((text) => {
      try { const rec = validateImported(text); app.importResult = `Validated ${rec.experimentId} (schema ok). Replaying with its stored inputs and parameters to verify reproducibility — imported files are not added to institutional memory.`; replay(rec, 'history'); }
      catch (err) { app.importResult = `Import rejected: ${err.message}`; render(); }
    });
    t.value = '';
  }
});

// ---------------------------------------------------------------- boot
if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) app.reducedMotion = true;
app.view = VIEWS[location.hash.slice(1)] ? location.hash.slice(1) : 'overview';
render(false);
status(`Ready · ${app.store.list().length} stored experiment(s) · parameters ${app.paramRegistry.active().version}`);
window.__miraya = { app, ACTIONS, runPipeline, openInspector, ask, call, STAGES };
