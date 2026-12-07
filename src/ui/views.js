// MIRAYA Decision Lab — view renderers. Every number shown is read from the engine state.
import { esc, pct, pp, num, sar, signed, table, html, empty, kpi, hbars, label } from './dom.js';
import { barChart, histogramChart, scatterChart, lineChart, heatmap, tornado, rangePlot, PALETTE } from './charts.js';
import { histogram } from '../core/stats.js';
import { PRESET_LIST } from '../../data/presets.js';
import { SCENARIOS } from '../../data/scenarios.js';
import { STAGES } from '../orchestrator.js';
import { AGENTS } from '../agents/index.js';
import { CONSTRAINT_RULES, describeOffer, COMPONENTS, componentsOf } from '../core/products.js';
import { REASON_TEXT, COMPONENT_LABELS } from '../core/behavioral.js';
import { MODEL_EQUATIONS, LANGUAGE_NAMES } from '../core/model.js';
import { MODEL_REGISTRY, GOVERNANCE_REGISTRY } from '../core/registry.js';
import { EVIDENCE_CLASSES } from '../core/evidence.js';
import { SUGGESTIONS } from '../core/assistant.js';
import { RESEARCH_FIXTURES } from '../../data/research-fixtures.js';
import { SOURCES, GOVERNANCE_FRAMEWORKS } from '../../data/sources.js';
import { OBJECTIVES } from '../core/optimization.js';
import { MULTIVERSE_VERSION } from '../core/multiverse.js';

export const NAV = [
  { id: 'overview', n: '00', en: 'Overview', ar: 'نظرة عامة' },
  { id: 'world', n: '01', en: 'WORLD — Customer Societies', ar: 'WORLD — مجتمعات العملاء', agent: 'WORLD' },
  { id: 'radar', n: '02', en: 'RADAR — Needs Discovery', ar: 'RADAR — اكتشاف الاحتياجات', agent: 'RADAR' },
  { id: 'genesis', n: '03', en: 'GENESIS — Product Innovation', ar: 'GENESIS — ابتكار المنتجات', agent: 'GENESIS' },
  { id: 'multiverse', n: '04', en: 'MULTIVERSE — Market Simulation', ar: 'MULTIVERSE — محاكاة السوق', agent: 'MULTIVERSE' },
  { id: 'arena', n: '05', en: 'ARENA — Stress Testing', ar: 'ARENA — اختبار الإجهاد', agent: 'ARENA' },
  { id: 'evolution', n: '06', en: 'EVOLUTION — Optimization', ar: 'EVOLUTION — تحسين المنتج', agent: 'EVOLUTION' },
  { id: 'truth', n: '07', en: 'TRUTH — Evidence & Governance', ar: 'TRUTH — الأدلة والحوكمة', agent: 'TRUTH' },
  { id: 'boardroom', n: '08', en: 'BOARDROOM — Decisions', ar: 'BOARDROOM — ذكاء القرار', agent: 'BOARDROOM' },
  { sec: { en: 'Intelligence', ar: 'الذكاء' } },
  { id: 'intelligence', n: 'AI', en: 'MIRAYA Intelligence', ar: 'ذكاء مرايا' },
  { id: 'history', n: 'H', en: 'Experiment History', ar: 'سجل التجارب' },
  { id: 'knowledge', n: 'KG', en: 'Knowledge Graph', ar: 'الرسم المعرفي' },
  { id: 'inspector', n: 'M', en: 'Model Inspector', ar: 'مفتش النماذج' },
  { id: 'settings', n: 'S', en: 'Settings', ar: 'الإعدادات' },
];

const head = (title, purpose, actions = '') => `<div class="view-head"><div><h1>${esc(title)}</h1><p class="purpose">${esc(purpose)}</p></div><div class="actions">${actions}</div></div>`;
const synth = '<span class="synthetic-badge" title="All data in this view is synthetic or illustrative">Synthetic · illustrative</span>';
const btn = (action, text, cls = '', extra = '') => `<button class="btn ${cls}" data-action="${esc(action)}" ${extra}>${esc(text)}</button>`;
function needs(app, key, agent) {
  if (app.state && app.state[key] != null) return null;
  const failed = app.state?.error;
  return empty(`${agent} has no output yet`, failed ? `The last run stopped at ${failed.agent}: ${failed.message}` : `Run the pipeline through ${agent} to populate this view.`,
    `<div class="row" style="justify-content:center">${btn('run', 'Run Simulation', 'btn-primary')}${btn(`until:${agent}`, `Run until ${agent}`)}</div>`);
}
const holdBanner = (s) => s?.truth ? `<div class="hold" role="status"><div><strong>${esc(s.truth.decision.label)}</strong><p>${esc(s.truth.decision.rationale)}</p></div></div>` : `<div class="hold" role="status"><div><strong>HOLD FOR CUSTOMER VALIDATION</strong><p>All results are synthetic. TRUTH has not yet assessed this run; the hold applies by default.</p></div></div>`;

// ------------------------------------------------------------------ OVERVIEW
export function viewOverview(app) {
  const s = app.state, c = app.config, f = app.form;
  const presetOpts = PRESET_LIST.map((p) => `<option value="${p.id}" ${c.preset === p.id ? 'selected' : ''}>${esc(p.label)}</option>`).join('');
  const sizeOpts = [100, 500, 1000, 5000, 10000].map((n) => `<option ${c.size === n ? 'selected' : ''}>${n}</option>`).join('');
  const scen = Object.values(SCENARIOS);
  const range = (id, lbl, min, max, step, val, fmt = (v) => v, hint = '') => `<div class="field"><label for="${id}">${esc(lbl)}</label><div class="range-row"><input type="range" id="${id}" data-bind="${id}" min="${min}" max="${max}" step="${step}" value="${val}"><output for="${id}" id="${id}-out">${esc(fmt(val))}</output></div>${hint ? `<div class="hint">${esc(hint)}</div>` : ''}</div>`;
  const o = f.offer;
  const errs = app.formErrors?.length ? `<div class="error-box" role="alert"><b>Please fix:</b><ul>${app.formErrors.map((e) => `<li>${esc(e)}</li>`).join('')}</ul></div>` : '';
  const timeline = STAGES.map((a, i) => {
    const t = s?.timeline?.find((x) => x.agent === a); const live = app.progress[a];
    const st = live === 'running' ? 'running' : t ? (t.status === 'completed' ? 'done' : 'failed') : 'pending';
    return `<li class="${st}"><span class="a">${String(i + 1).padStart(2, '0')} ${a}</span><span class="t">${t ? `${num(t.durationMs)} ms${t.reused ? ' (reused)' : ''}` : live === 'running' ? 'running…' : '—'}</span><span>${esc(t ? t.summary : AGENTS[i].purpose)}</span></li>`;
  }).join('');
  const k = s?.multiverse ? s.multiverse.rows[0] : null;
  return `${head('Decision Laboratory', 'Configure a synthetic market, run the eight-agent pipeline, and inspect every computed result.',
    `${btn('run', app.running ? 'Running…' : 'Run Simulation', 'btn-primary', app.running ? 'disabled' : '')}${app.running ? btn('cancel', 'Cancel', 'btn-danger') : ''}${btn('present', 'Presentation mode')}`)}
  ${s ? `<div class="grid g4" style="margin-bottom:16px">
    ${kpi('Synthetic twins', num(s.populationSummary?.n ?? 0), `${num(s.populationSummary?.groups ?? 0)} groups · seed ${s.config.seed}`)}
    ${kpi('Top modeled need', s.radar ? s.radar.needs[0]?.label ?? '—' : '—', s.radar ? `${pct(s.radar.needs[0]?.frequency)} of twins` : 'run RADAR')}
    ${kpi('Candidate adoption', k ? pct(k.candidate.adoption) : '—', k ? `${s.candidate.name} · ${k.label}` : 'run MULTIVERSE')}
    ${kpi('Evidence status', s.truth ? 'HOLD' : '—', s.truth ? 'Customer validation required' : 'run TRUTH')}
  </div>` : ''}
  <div class="grid">
    <div class="card">
      <h3>Experiment configuration</h3>
      <p class="sub">All inputs are validated and bounded. Results are reproducible for equal inputs, seed and model version.</p>
      ${errs}
      <form id="config-form" class="controls" novalidate>
        <fieldset><legend>Society</legend>
          <div class="field"><label for="preset">Customer segment</label><select id="preset" data-bind="preset">${presetOpts}</select></div>
          <div class="field"><label for="size">Population size</label><select id="size" data-bind="size">${sizeOpts}</select></div>
          <div class="field"><label for="seed">Random seed</label><input type="text" id="seed" data-bind="seed" value="${esc(c.seed)}" maxlength="40" inputmode="numeric"><div class="hint">Same seed ⇒ same cohort.</div></div>
        </fieldset>
        <fieldset><legend>Population assumptions</legend>
          ${range('budgetMult', 'Customer budget (× preset)', 0.5, 2, 0.05, f.budgetMult, (v) => `×${Number(v).toFixed(2)}`)}
          ${range('budgetSigma', 'Budget distribution spread (log-sd)', 0.1, 0.9, 0.05, f.budgetSigma, (v) => Number(v).toFixed(2))}
          ${range('dailyDataMult', 'Individual data demand (× preset)', 0.4, 3, 0.05, f.dailyDataMult, (v) => `×${Number(v).toFixed(2)}`)}
          <div class="field"><label for="tripDaysMean">Mean trip duration (days)</label><input type="number" id="tripDaysMean" data-bind="tripDaysMean" min="1" max="90" value="${esc(f.tripDaysMean ?? '')}" placeholder="preset default"></div>
          <div class="field"><label for="groupSizeMean">Actual mean group size</label><input type="number" id="groupSizeMean" data-bind="groupSizeMean" min="1" max="20" step="0.5" value="${esc(f.groupSizeMean ?? '')}" placeholder="preset default"></div>
        </fieldset>
        <fieldset><legend>Market conditions</legend>
          <div class="field"><label for="primaryScenario">Primary scenario</label><select id="primaryScenario" data-bind="primaryScenario">${scen.map((x) => `<option value="${x.id}" ${c.primaryScenario === x.id ? 'selected' : ''}>${esc(x.label)}</option>`).join('')}</select></div>
          ${range('competitorDiscount', 'Competitor discount', 0, 0.6, 0.05, f.competitorDiscount, (v) => pct(Number(v), 0), 'Applied on top of the primary scenario')}
          ${range('congestion', 'Network congestion (0–1)', 0, 1, 0.05, f.congestion, (v) => Number(v).toFixed(2))}
          <details><summary>Comparison scenarios (${c.scenarios.length})</summary>${scen.map((x) => `<label class="check"><input type="checkbox" data-scenario="${x.id}" ${c.scenarios.includes(x.id) ? 'checked' : ''}> ${esc(x.label)}</label>`).join('')}</details>
        </fieldset>
        <fieldset><legend>Business objectives (weights)</legend>
          ${OBJECTIVES.map((ob) => range(`w-${ob.key}`, ob.label, 0, 5, 0.5, c.weights[ob.key], (v) => Number(v).toFixed(1))).join('')}
          <div class="hint">Weights only choose a preference pick on the Pareto set; trade-offs stay visible.</div>
        </fieldset>
        <fieldset style="grid-column:1/-1"><legend>Candidate offer (optional override of GENESIS design)</legend>
          <label class="check"><input type="checkbox" id="offer-enabled" data-bind="offer-enabled" ${o.enabled ? 'checked' : ''}> Override the generated candidate with these settings</label>
          <div class="controls" style="grid-template-columns:repeat(auto-fit,minmax(150px,1fr))">
            <div class="field"><label for="o-price">Offer price (SAR)</label><input type="number" id="o-price" data-offer="priceSAR" min="1" max="5000" value="${esc(o.priceSAR ?? '')}" placeholder="GENESIS"></div>
            <div class="field"><label for="o-pool">Shared-data pool (GB)</label><input type="number" id="o-pool" data-offer="sharedPoolGB" min="0" max="5000" value="${esc(o.sharedPoolGB ?? '')}" placeholder="GENESIS"></div>
            <div class="field"><label for="o-data">Data allowance per line (GB)</label><input type="number" id="o-data" data-offer="dataGB" min="0" max="2000" value="${esc(o.dataGB ?? '')}" placeholder="GENESIS"></div>
            <div class="field"><label for="o-grp">Supported product group size</label><input type="number" id="o-grp" data-offer="maxGroupSize" min="2" max="20" value="${esc(o.maxGroupSize ?? '')}" placeholder="GENESIS"></div>
            <div class="field"><label for="o-val">Validity period (days)</label><select id="o-val" data-offer="validityDays"><option value="">GENESIS</option>${[7, 10, 14, 21, 30, 45, 60].map((v) => `<option ${Number(o.validityDays) === v ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
            <div class="field"><label>Activation & support</label>
              <label class="check"><input type="checkbox" data-offer="physicalSim" ${o.physicalSim !== false ? 'checked' : ''}> Physical SIM</label>
              <label class="check"><input type="checkbox" data-offer="esim" ${o.esim !== false ? 'checked' : ''}> eSIM</label>
              <label class="check"><input type="checkbox" data-offer="multilingualOnboarding" ${o.multilingualOnboarding ? 'checked' : ''}> Multilingual activation</label>
              <label class="check"><input type="checkbox" data-offer="accessibility" ${o.accessibility ? 'checked' : ''}> Accessibility support</label></div>
          </div>
        </fieldset>
        <fieldset class="tech-only" style="grid-column:1/-1"><legend>Computational budget</legend>
          <div class="controls">
            <div class="field"><label for="replicates">Decision replicates</label><input type="number" id="replicates" data-bind="replicates" min="1" max="5" value="${c.replicates}"></div>
            <div class="field"><label for="evoGen">Max generations</label><input type="number" id="evoGen" data-bind="evoGen" min="1" max="30" value="${c.evolution.maxGenerations}"></div>
            <div class="field"><label for="evoEval">Evaluation budget</label><input type="number" id="evoEval" data-bind="evoEval" min="10" max="600" value="${c.evolution.maxEvaluations}"></div>
            <div class="field"><label for="evoPop">Optimisation population</label><input type="number" id="evoPop" data-bind="evoPop" min="6" max="40" value="${c.evolution.populationSize}"></div>
          </div>
        </fieldset>
      </form>
      <div class="row" style="margin-top:8px">
        ${btn('run', 'Run Simulation', 'btn-primary', app.running ? 'disabled' : '')}
        ${btn('until:WORLD', 'Generate Customer Society', '', app.running ? 'disabled' : '')}
        ${btn('until:RADAR', 'Discover Needs', '', app.running ? 'disabled' : '')}
        ${btn('until:GENESIS', 'Generate Product', '', app.running ? 'disabled' : '')}
        ${btn('until:ARENA', 'Challenge Offer', '', app.running ? 'disabled' : '')}
        ${btn('until:EVOLUTION', 'Evolve Product', '', app.running ? 'disabled' : '')}
        ${btn('reset', 'Reset Preset', 'btn-ghost')}
      </div>
    </div>
    <div class="card">
      <div class="row"><h3 style="margin:0">Agent execution timeline</h3><span class="spacer"></span>${s?.execution ? `<span class="tag">${num(s.execution.totalMs)} ms total</span>` : ''}</div>
      <p class="sub" style="margin-top:6px">Real stage timings and outputs from the orchestrator — no decorative progress.</p>
      <div class="progress" aria-hidden="true"><div style="width:${app.running ? (Object.values(app.progress).filter((v) => v === 'done').length / STAGES.length) * 100 : s?.timeline ? (s.timeline.filter((t) => t.status === 'completed').length / STAGES.length) * 100 : 0}%"></div></div>
      <ol class="timeline" style="margin-top:12px" aria-live="polite">${timeline}</ol>
      ${s ? `<hr><div class="row small">${btn('export-json', 'Export JSON', 'btn-sm', s.record ? '' : 'disabled')}${btn('export-csv', 'Export CSV', 'btn-sm', s.population ? '' : 'disabled')}${btn('export-md', 'Export summary', 'btn-sm', s.record ? '' : 'disabled')}${btn('replay-current', 'Replay run', 'btn-sm', s.record ? '' : 'disabled')}</div>
      <p class="tiny faint" style="margin-top:8px">${esc(s.experimentId)} · ${esc(s.modelVersion)} · hash ${esc(s.coreResultsHash || '—')}${app.cachedRun ? ' · served from in-session cache (identical inputs)' : ''}</p>` : ''}
      ${app.replayResult ? `<div class="notice" style="margin-top:10px">${app.replayResult.identical ? '✔ Replay reproduced identical core results' : '✖ Replay produced different core results'} (original ${esc(app.replayResult.originalHash)}, replay ${esc(app.replayResult.replayHash)}).</div>` : ''}
    </div>
  </div>
  <div style="margin-top:16px">${holdBanner(s)}</div>`;
}

// ------------------------------------------------------------------ WORLD
export function viewWorld(app) {
  const miss = needs(app, 'population', 'WORLD'); if (miss) return head('WORLD — Autonomous Customer Society Engine', 'Seeded synthetic societies of customer digital twins.') + miss;
  const s = app.state, P = s.population, sm = s.populationSummary;
  const det = s.multiverse?.primary?.detail; const alts = s.multiverse?.primary?.alternatives;
  const cls = (i) => {
    if (!det) return 'c-none';
    const a = alts[det.chosen[i]]; if (!a) return 'c-none';
    if (a.id === s.candidate.id) return 'c-cand'; if (a.kind === 'delay') return 'c-delay'; if (a.kind === 'outside') return 'c-out'; return a.brand === 'competitor' ? 'c-comp' : 'c-own';
  };
  const maxShow = 1200; let shown = 0; const groupsShown = [];
  for (const g of P.groups) { if (shown >= maxShow) break; groupsShown.push(g); shown += g.size; }
  const filter = app.worldFilter || '';
  const society = groupsShown.map((g) => `<div class="grp" title="${esc(`${g.id} · ${g.size} member(s) · ${g.market}`)}">${g.members.map((i) => { const t = P.twins[i]; const dim = filter && !(`${t.id} ${t.market} ${t.lang} ${t.ageBand}`.toLowerCase().includes(filter.toLowerCase())); return `<button class="tw ${cls(i)} ${app.selectedTwin === t.id ? 'sel' : ''}" style="${dim ? 'opacity:.18' : ''}" data-twin="${t.id}" aria-label="${esc(`Inspect ${t.id}`)}"></button>`; }).join('')}</div>`).join('');
  const bars = (obj, map = (k) => k) => hbars(Object.entries(obj).sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ label: map(k), value: v / sm.n })), { fmt: (v) => pct(v) });
  const budgets = P.twins.map((t) => t.budget), data = P.twins.map((t) => t.dailyDataGB), gsz = P.groups.map((g) => g.size);
  const seg = s.segmentation;
  const digitalCalibration = sm.officialDigitalProfile ? `<div class="card" style="margin-top:16px"><h3>Official digital-use margins · ${esc(P.meta.officialDigitalProfile.sourceDatasetId)} · ${P.meta.officialDigitalProfile.reportingPeriod}</h3><p class="sub">Independent aggregate targets from GASTAT, sampled independently in this synthetic society. No individual correlations are inferred. Values below are the seeded sample rates.</p>${table(['Indicator', { label: 'Synthetic sample', num: true }, { label: 'Official target', num: true }], Object.entries(sm.officialDigitalProfile).map(([k,v]) => [k.replace(/([A-Z])/g,' $1').replace(/^./,x=>x.toUpperCase()), pct(v), pct(P.meta.officialDigitalProfile.independentMarginals[k])]))}<p class="tiny faint"><a href="/data/saudi-open-data/processed/03_ict_behavior.csv" target="_blank" rel="noopener noreferrer">Open normalized GASTAT CSV</a> · <a href="/data/saudi-open-data/manifests/dataset_manifest.json" target="_blank" rel="noopener noreferrer">DS03 source manifest</a> · 15–74 years · 2025. Remaining population, budget and choice assumptions are illustrative.</p></div>` : '';
  return `${head('WORLD — Autonomous Customer Society Engine', 'Every twin below is a synthetic customer with its own budget, data demand, device, language, literacy, group and behaviour. Click any square to inspect the decision.', synth)}
  <div class="grid g4" style="margin-bottom:16px">
    ${kpi('Twins / groups', `${num(sm.n)} / ${num(sm.groups)}`, `${pct(sm.groupSize.soloShare)} of units solo`)}
    ${kpi('Median budget', sar(sm.budget.p50), `p10 ${sar(sm.budget.p10)} · p90 ${sar(sm.budget.p90)}`)}
    ${kpi('Median daily data', `${sm.dailyData.p50} GB`, `p90 ${sm.dailyData.p90} GB`)}
    ${kpi('eSIM-capable', pct(sm.esimShare), `${pct(sm.lowLiteracyShare)} low digital literacy`)}
  </div>
  <div class="card" style="margin-bottom:16px">
    <div class="row"><h3 style="margin:0">Customer society</h3><span class="spacer"></span><label for="world-filter" class="sr-only">Search twins</label><input id="world-filter" type="text" data-bind="world-filter" placeholder="Search id, market, language, age…" value="${esc(filter)}" style="max-width:260px"><input id="twin-id" type="text" placeholder="T-00001" style="max-width:110px" aria-label="Twin id">${btn('inspect-id', 'Inspect Customer', 'btn-sm')}</div>
    <p class="sub" style="margin-top:8px">${shown < sm.n ? `Representative sample: first ${num(groupsShown.length)} groups (${num(shown)} of ${num(sm.n)} twins). Aggregate charts use the full population.` : `Entire population (${num(sm.n)} twins), boxed by group.`} ${det ? 'Colour = realised decision in the primary scenario.' : 'Run MULTIVERSE to colour twins by decision.'}</p>
    <div class="legend" style="margin-bottom:10px"><span><i class="c-cand"></i>Candidate</span><span><i class="c-own"></i>Other own offer</span><span><i class="c-comp"></i>Competitor</span><span><i class="c-out"></i>${P.meta.context === 'resident' ? 'Retain existing plan' : 'Roaming / Wi-Fi fallback'}</span><span><i class="c-delay"></i>Delay</span></div>
    <div class="society" role="group" aria-label="Synthetic customer society">${society}</div>
  </div>
  <div class="grid g3">
    <div class="card"><h3>Market / origin mix</h3>${bars(sm.markets, (k) => k.replace(/_/g, ' '))}</div>
    <div class="card"><h3>Preferred language</h3>${bars(sm.languages, (k) => LANGUAGE_NAMES[k] || k)}</div>
    <div class="card"><h3>Age band & device</h3>${bars(sm.ageBands)}<hr>${bars(sm.devices, (k) => k.replace(/_/g, ' '))}</div>
  </div>
  <div class="grid g3" style="margin-top:16px">
    <div class="card"><h3>Budget distribution</h3>${histogramChart({ bins: histogram(budgets, 14, 0, Math.ceil(Math.max(...budgets) / 50) * 50), caption: 'Telecom budget per twin (SAR, synthetic)', xFmt: (v) => Math.round(v) })}</div>
    <div class="card"><h3>Daily data demand</h3>${histogramChart({ bins: histogram(data, 14, 0, Math.min(Math.max(...data), 12)), caption: 'Daily data demand per twin (GB, synthetic)', xFmt: (v) => v.toFixed(1), color: PALETTE[1] })}</div>
    <div class="card"><h3>Group size</h3>${histogramChart({ bins: histogram(gsz, Math.min(16, Math.max(...gsz)), 0.5, Math.max(...gsz) + 0.5), caption: 'Members per group (synthetic)', xFmt: (v) => Math.round(v + 0.5), color: PALETTE[2] })}</div>
  </div>
  ${digitalCalibration}
  <div class="grid g2" style="margin-top:16px">
    <div class="card"><h3>Explainable segmentation</h3><p class="sub">${esc(seg.method)} · k = ${seg.k} · ${seg.iterations} iterations · inertia ${seg.inertia} · ${num(seg.sampled)} twins</p>
      ${table(['Cluster', { label: 'Share', num: true }, 'Most distinctive features (z-score)'], seg.clusters.map((c) => [c.label, pct(c.share), c.distinctive.map((d) => `${d.feature.replace(/_/g, ' ')} ${d.z > 0 ? '+' : ''}${d.z}`).join(', ')]))}
      <p class="tiny faint" style="margin-top:8px">Clusters describe this synthetic cohort only — they are not validated market segments.</p></div>
    <div class="card"><h3>Population generation assumptions</h3><ul class="small">${P.meta.assumptions.map((a) => `<li>${esc(a)}</li>`).join('')}</ul>
      <p class="tiny faint">Generator ${esc(P.meta.generator)} · cohort hash ${esc(P.meta.cohortHash)} · seed ${esc(P.meta.seed)}</p></div>
  </div>`;
}

// ------------------------------------------------------------------ RADAR
export function viewRadar(app) {
  const miss = needs(app, 'radar', 'RADAR'); if (miss) return head('RADAR — Autonomous Customer Needs Discovery', 'Gap analysis between twin requirements and the baseline catalog.') + miss;
  const s = app.state, R = s.radar;
  const sel = R.needs.find((n) => n.code === app.selectedNeed) || R.needs[0];
  return `${head('RADAR — Autonomous Customer Needs Discovery', 'Potential unmet needs found by comparing each twin with its best-fitting catalog offer. These are simulated mismatches, not market findings.', synth)}
  <div class="grid g2">
    <div class="card"><h3>Opportunity matrix</h3><p class="sub">Frequency × severity. Click a point or row for evidence.</p>
      ${scatterChart({ points: R.needs.map((n, i) => ({ id: n.code, x: n.frequency, y: n.severity, label: `${n.label}: ${pct(n.frequency)}, severity ${n.severity}`, color: PALETTE[i % PALETTE.length], size: 4 + n.opportunity * 30 })), caption: 'Need frequency (x) vs mean severity among affected twins (y)', xLabel: 'Frequency', yLabel: 'Severity', xFmt: (v) => pct(v, 0), yFmt: (v) => v.toFixed(2), onClickAttr: 'data-need', selectedId: sel?.code })}</div>
    <div class="card"><h3>Ranked opportunities</h3>${hbars(R.needs.map((n) => ({ label: `${n.rank}. ${n.label}`, value: n.opportunity })), { fmt: (v) => v.toFixed(3) })}
      <p class="tiny faint">Opportunity = frequency × mean severity, under model assumptions.</p></div>
  </div>
  <div class="card" style="margin-top:16px"><h3>Ranked needs</h3>
    ${table(['#', 'Need', { label: 'Frequency', num: true }, { label: '90% interval', num: true }, { label: 'Severity', num: true }, 'Affected segment', 'Uncertainty', ''],
      R.needs.map((n) => [n.rank, n.label, pct(n.frequency), `${pct(n.ci.lo)}–${pct(n.ci.hi)}`, n.severity.toFixed(2), n.affectedSegment, n.uncertainty.level, html(`<button class="btn btn-sm" data-need="${esc(n.code)}">Evidence</button>`)]))}
  </div>
  ${sel ? `<div class="grid g2" style="margin-top:16px">
    <div class="card"><h3>Evidence inspector — ${esc(sel.label)}</h3><p class="sub">${esc(sel.description)}</p>
      <ul class="small">${sel.supportingObservations.map((o) => `<li>${esc(o)}</li>`).join('')}</ul>
      <h4 class="small">Contributing variables</h4>${sel.contributingVariables.length ? table(['Variable', { label: 'SMD', num: true }, 'Direction'], sel.contributingVariables.map((v) => [v.variable, v.smd, v.direction])) : '<p class="small muted">No variable with |SMD| ≥ 0.2.</p>'}
      <h4 class="small" style="margin-top:12px">Linked synthetic twins</h4><div class="row">${sel.exampleTwinIds.map((id) => `<button class="btn btn-sm" data-twin="${esc(id)}">${esc(id)}</button>`).join('')}</div>
      <p class="small" style="margin-top:12px"><b>Recommended next action:</b> ${esc(sel.recommendedAction)}</p>
      <p class="tiny faint">${esc(sel.uncertainty.note)}</p></div>
    <div class="card"><h3>Breakdown by market</h3>${hbars(sel.breakdown.market.map((m) => ({ label: `${m.key.replace(/_/g, ' ')} (n=${m.n})`, value: m.frequency })))}
      <h4 class="small" style="margin-top:12px">By language (n ≥ 15)</h4>${hbars(sel.breakdown.language.map((m) => ({ label: `${LANGUAGE_NAMES[m.key] || m.key} (n=${m.n})`, value: m.frequency, color: PALETTE[1] })))}
      <h4 class="small" style="margin-top:12px">Suggested product innovation</h4><p class="small">${esc(sel.intervention)}</p></div>
  </div>` : ''}
  <div class="card" style="margin-top:16px"><h3>Customer segment heatmap</h3>${heatmap({ rows: R.heatmap.rows, cols: R.heatmap.cols, values: R.heatmap.values, caption: 'Share of twins affected, by need and market' })}</div>
  <div class="card" style="margin-top:16px"><h3>Hypothesis explorer</h3><p class="sub">Generated from observed synthetic mismatches. Evidence status for all: synthetic simulation only.</p>
    <div class="grid g2">${(s.hypotheses || []).map((h) => `<div class="card" style="background:var(--panel-2)"><div class="row"><span class="tag violet">${esc(h.hypothesisId)}</span><span class="tag">${esc(h.source || 'RADAR')}</span></div><p style="margin:10px 0 8px">${esc(h.description)}</p>
      <details><summary>Assumptions, alternatives & validation</summary><p class="small"><b>Intervention:</b> ${esc(h.proposedIntervention)}</p><p class="small"><b>Research method:</b> ${esc(h.suggestedResearchMethod)}</p>
      <p class="small"><b>Alternative explanations:</b></p><ul class="small">${(h.alternativeExplanations || []).map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
      <p class="small"><b>Validation requirements:</b></p><ul class="small">${(h.validationRequirements || []).map((x) => `<li>${esc(x)}</li>`).join('')}</ul><p class="tiny warn">${esc(h.evidenceStatus)}</p></details></div>`).join('')}</div></div>
  <p class="tiny faint" style="margin-top:12px">${esc(R.method)}</p>`;
}

// ------------------------------------------------------------------ GENESIS
const geneCell = (k, v, on = true) => `<div class="gene ${on ? 'on' : 'off'}"><b>${esc(k)}</b>${esc(v)}</div>`;
export function genomeView(o) {
  return `<div class="genome">${[
    geneCell('Segment', (o.targetSegment || '—').replace(/_/g, ' ')), geneCell('Kind', o.kind),
    geneCell('Price', `${o.priceSAR} SAR`), o.kind === 'group' ? geneCell('Shared pool', `${o.sharedPoolGB} GB`) : geneCell('Data', `${o.dataGB} GB`),
    o.kind === 'group' ? geneCell('Group size', `${o.minGroupSize}–${o.maxGroupSize}`) : geneCell('Lines', '1'), geneCell('Validity', `${o.validityDays} d`),
    geneCell('Physical SIM', o.activation.physicalSim ? 'yes' : 'no', o.activation.physicalSim), geneCell('eSIM', o.activation.esim ? 'yes' : 'no', o.activation.esim),
    geneCell('Multilingual', o.multilingualOnboarding ? '11 languages' : 'ar, en', o.multilingualOnboarding), geneCell('Accessibility', o.accessibility ? 'yes' : 'no', o.accessibility),
    geneCell('Support', o.support.replace('_', '-')), geneCell('Spending cap', o.spendingCap ? 'yes' : 'no', o.spendingCap),
    o.kind === 'group' ? geneCell('Allocation', o.allocationRule) : '',
  ].join('')}</div>`;
}
export function viewGenesis(app) {
  const miss = needs(app, 'genesis', 'GENESIS'); if (miss) return head('GENESIS — Autonomous Telecom Product Innovation', 'Needs become typed product configurations.') + miss;
  const s = app.state, G = s.genesis, cand = s.candidate;
  const card = (c) => `<div class="card" style="background:${c.id === cand.id || (cand.origin === 'user-configured' && c.id === cand.id) ? 'var(--panel-2)' : 'var(--panel)'}">
    <div class="row"><h3 style="margin:0">${esc(c.name)}</h3><span class="tag ${c.id === cand.id ? 'teal' : ''}">${esc(c.id)}${c.id === cand.id ? ' · selected' : ''}</span><span class="tag">${esc(c.origin)}</span></div>
    <p class="small" style="margin:8px 0">${esc(c.valueProposition)}</p>${genomeView(c)}
    <div class="grid g2" style="margin-top:12px">
      <div><h4 class="small">Needs addressed</h4><div class="row">${c.needsAddressed.map((n) => `<span class="tag teal">${esc(n.replace(/_/g, ' ').toLowerCase())}</span>`).join('') || '<span class="muted small">none</span>'}</div>
        <h4 class="small" style="margin-top:10px">Differentiation vs catalog</h4><p class="small">${esc(c.differentiation.join(', ') || 'none')}</p></div>
      <div><h4 class="small">Design-point economics (illustrative)</h4><p class="small">Revenue ${sar(c.modeledCosts.revenue)} · modeled cost ${sar(c.modeledCosts.cost)} · contribution ${sar(c.modeledCosts.contribution)} (${pct(c.modeledCosts.marginPct, 0)})</p>
        <h4 class="small">Risks</h4><ul class="small">${c.risks.map((r) => `<li>${esc(r)}</li>`).join('')}</ul></div>
    </div>
    <div class="row" style="margin-top:8px">${c.id !== cand.id ? btn(`select-candidate:${c.id}`, 'Use this candidate', 'btn-sm') : ''}${btn(`challenge:${c.id}`, 'Challenge Offer', 'btn-sm')}</div>
  </div>`;
  const v = cand.constraintCheck || { violations: [] };
  const bad = new Set((app.builderCheck?.violations || []).map((x) => x.code));
  const b = app.builder || cand;
  const ps = G.candidates.find((c) => c.id === (cand.parentId && G.candidates.some((x) => x.id === cand.parentId) ? cand.parentId : cand.id))?.priceSearch || [];
  return `${head('GENESIS — Autonomous Telecom Product Innovation', 'TELECOM PRODUCT = SEGMENT + CONNECTIVITY + PRICING + VALIDITY + ACTIVATION + SUPPORT + SHARING + OPTIONS. Candidates are validated by 13 explicit constraints and scored by simulation.', synth)}
  <div class="grid g2">
    <div class="card"><h3>Rule base that fired</h3>${table(['Feature', 'Enabled', 'Rule'], G.featureRules.map((r) => [r.feature, html(r.enabled ? '<span class="ok">✔</span>' : '<span class="muted">—</span>'), r.rule]))}
      <h4 class="small" style="margin-top:12px">Search log</h4><ul class="small">${G.searchLog.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>${G.rejected.length ? `<p class="small warn">${G.rejected.length} candidate(s) rejected.</p>` : ''}</div>
    <div class="card"><h3>Price search for selected candidate</h3>${ps.length ? lineChart({ xs: ps.map((p) => `${p.priceSAR}`), series: [{ name: 'Adoption', values: ps.map((p) => p.adoption ?? 0) }], caption: 'Modeled adoption by grid price (SAR) — subsample of whole groups', yFmt: (x) => pct(x, 0), xLabel: 'Price (SAR)' })
      + table([{ label: 'Price', num: true }, 'Feasible', { label: 'Adoption', num: true }, { label: 'Contribution /1k', num: true }], ps.map((p) => [p.priceSAR, p.feasible ? 'yes' : `no (${(p.violations || []).join(', ')})`, p.adoption != null ? pct(p.adoption) : '—', p.contributionPer1k != null ? num(p.contributionPer1k) : '—'])) : '<p class="muted small">Price search not available for user-configured offers.</p>'}</div>
  </div>
  <h2 style="font-size:18px;margin:22px 0 10px">Candidate products</h2>
  <div class="grid g2">${G.candidates.map(card).join('')}</div>
  <div class="grid g2" style="margin-top:16px">
    <div class="card"><h3>Product builder</h3><p class="sub">Edit the selected candidate. Constraints are checked live; “Apply & re-simulate” re-runs the pipeline with your configuration.</p>
      <form id="builder" class="controls" style="grid-template-columns:repeat(2,minmax(0,1fr))" novalidate>
        <div class="field"><label for="b-price">Price (SAR)</label><input type="number" id="b-price" data-builder="priceSAR" value="${esc(b.priceSAR)}" min="1" max="5000"></div>
        ${b.kind === 'group' ? `<div class="field"><label for="b-pool">Shared pool (GB)</label><input type="number" id="b-pool" data-builder="sharedPoolGB" value="${esc(b.sharedPoolGB)}" min="0"></div>
        <div class="field"><label for="b-min">Min group size</label><input type="number" id="b-min" data-builder="minGroupSize" value="${esc(b.minGroupSize)}" min="1" max="20"></div>
        <div class="field"><label for="b-max">Max group size</label><input type="number" id="b-max" data-builder="maxGroupSize" value="${esc(b.maxGroupSize)}" min="1" max="20"></div>
        <div class="field"><label for="b-alloc">Allocation rule</label><select id="b-alloc" data-builder="allocationRule">${['free', 'equal'].map((x) => `<option ${b.allocationRule === x ? 'selected' : ''}>${x}</option>`).join('')}</select></div>`
        : `<div class="field"><label for="b-data">Data (GB)</label><input type="number" id="b-data" data-builder="dataGB" value="${esc(b.dataGB)}" min="0"></div>`}
        <div class="field"><label for="b-val">Validity (days)</label><input type="number" id="b-val" data-builder="validityDays" value="${esc(b.validityDays)}" min="1" max="90"></div>
        <div class="field"><label for="b-sup">Support</label><select id="b-sup" data-builder="support">${['none', 'digital', 'hotline', 'in_person'].map((x) => `<option ${b.support === x ? 'selected' : ''}>${x}</option>`).join('')}</select></div>
        <div class="field" style="grid-column:1/-1"><label class="check"><input type="checkbox" data-builder="physicalSim" ${b.activation.physicalSim ? 'checked' : ''}> Physical SIM</label><label class="check"><input type="checkbox" data-builder="esim" ${b.activation.esim ? 'checked' : ''}> eSIM</label>
          <label class="check"><input type="checkbox" data-builder="multilingualOnboarding" ${b.multilingualOnboarding ? 'checked' : ''}> Multilingual onboarding</label><label class="check"><input type="checkbox" data-builder="accessibility" ${b.accessibility ? 'checked' : ''}> Accessibility support</label><label class="check"><input type="checkbox" data-builder="spendingCap" ${b.spendingCap ? 'checked' : ''}> Spending cap</label></div>
      </form>
      <div class="row">${btn('builder-apply', 'Apply & re-simulate', 'btn-primary', app.builderCheck && !app.builderCheck.valid ? 'disabled' : '')}${btn('builder-reset', 'Reset to GENESIS', 'btn-ghost')}</div></div>
    <div class="card"><h3>Constraint inspector</h3><p class="sub">${app.builderCheck ? (app.builderCheck.valid ? '<span class="ok">Builder configuration satisfies all constraints.</span>' : `<span class="bad">${app.builderCheck.violations.length} violation(s) — the configuration will be rejected.</span>`) : `Selected candidate: ${v.violations.length ? `${v.violations.length} violation(s)` : 'all constraints satisfied'}.`}</p>
      ${CONSTRAINT_RULES.map((r) => `<div class="rule"><span class="${bad.has(r.code) ? 'bad' : 'ok'}">${bad.has(r.code) ? '✖' : '✔'}</span><span><b class="mono">${esc(r.code)}</b> ${esc(r.text)}</span></div>`).join('')}</div>
  </div>
  <div class="card" style="margin-top:16px"><h3>Compare candidates</h3>${btn('compare-candidates', app.compare ? 'Re-run comparison' : 'Compare Candidates', 'btn-sm')}
    ${app.compare ? table(['Candidate', { label: 'Adoption', num: true }, { label: 'Affordable share', num: true }, { label: 'Plan fit', num: true }, { label: 'Contribution /1k', num: true }], app.compare.map((r) => [r.name, pct(r.adoption), pct(r.affordableShare), r.planFit.toFixed(3), num(r.contributionPer1k)])) + '<p class="tiny faint">Each candidate added alone to the baseline catalog; full cohort, primary scenario, identical decision draws.</p>' : '<p class="small muted">Runs each candidate against the same cohort and draws.</p>'}</div>
  <div class="card" style="margin-top:16px"><h3>Need → product relationships</h3>${table(['Need', 'Components that address it', 'Candidates containing them'], (s.radar?.needs || []).map((n) => {
    const comps = Object.entries(COMPONENTS).filter(([, c]) => c.addresses.includes(n.code));
    return [n.label, comps.map(([, c]) => c.label).join(', ') || '—', G.candidates.filter((c) => comps.some(([id]) => componentsOf(c).includes(id))).map((c) => c.id).join(', ') || '—'];
  }))}</div>`;
}

// ------------------------------------------------------------------ MULTIVERSE
export function viewMultiverse(app) {
  const miss = needs(app, 'multiverse', 'MULTIVERSE'); if (miss) return head('MULTIVERSE — Alternative Market Simulation', 'Same cohort, many market conditions.') + miss;
  const s = app.state, M = s.multiverse, rows = M.rows, prim = M.primary, c = prim.candidate;
  const cf = app.cf, cfIn = app.cfInput;
  const offerNames = prim.offers.map((o) => o.name.replace(' (illustrative)', ''));
  const baseOffers = rows[0].baseline.offers;
  return `${head('MULTIVERSE — Alternative Market Simulation', `Baseline catalog vs. catalog + "${s.candidate.name}" across ${rows.length} scenarios, ${s.config.replicates} decision replicates each, with common random numbers.`, synth)}
  <div class="grid g4" style="margin-bottom:16px">
    ${kpi('Candidate adoption', pct(c.expectedShare), `realised ${pct(c.realizedShare)} · ${rows[0].label}`)}
    ${kpi('Any purchase', `${pct(rows[0].baseline.anyPurchase)} → ${pct(rows[0].withCandidate.anyPurchase)}`, `${pp(rows[0].delta.anyPurchase)} vs baseline`)}
    ${kpi('Own contribution /1k twins', `${num(rows[0].baseline.ownContributionPer1k)} → ${num(rows[0].withCandidate.ownContributionPer1k)}`, `${signed(rows[0].delta.ownContributionPer1k)} SAR (illustrative)`)}
    ${kpi('Scenario robustness', M.robustness.ratio.toFixed(2), `worst: ${M.robustness.worstScenario.replace(/_/g, ' ')}`)}
  </div>
  <div class="grid g2">
    <div class="card"><h3>Adoption across scenarios</h3>${barChart({ categories: rows.map((r) => r.label.replace(/\s*\(.*\)/, '')), series: [{ name: 'Baseline any-purchase', values: rows.map((r) => r.baseline.anyPurchase), color: PALETTE[5] }, { name: 'With candidate any-purchase', values: rows.map((r) => r.withCandidate.anyPurchase), color: PALETTE[1] }, { name: 'Candidate adoption', values: rows.map((r) => r.candidate.adoption), color: PALETTE[0] }], caption: 'Expected shares (probability-weighted) per scenario', yFmt: (v) => pct(v, 0) })}</div>
    <div class="card"><h3>Illustrative operator contribution</h3>${barChart({ categories: rows.map((r) => r.label.replace(/\s*\(.*\)/, '')), series: [{ name: 'Baseline own contribution', values: rows.map((r) => r.baseline.ownContributionPer1k), color: PALETTE[5] }, { name: 'With candidate own contribution', values: rows.map((r) => r.withCandidate.ownContributionPer1k), color: PALETTE[0] }], caption: 'SAR per 1,000 twins: revenue − modeled variable costs (not profit)', yFmt: (v) => num(v) })}</div>
  </div>
  <div class="grid g2" style="margin-top:16px">
    <div class="card"><h3>Offer shares: baseline vs with candidate</h3>${barChart({ categories: offerNames, series: [{ name: 'Baseline', values: prim.offers.map((o) => baseOffers.find((b) => b.id === o.id)?.expectedShare ?? 0), color: PALETTE[5] }, { name: 'With candidate', values: prim.offers.map((o) => o.expectedShare), color: PALETTE[0] }], caption: `Primary scenario (${rows[0].label})`, yFmt: (v) => pct(v, 0) })}</div>
    <div class="card"><h3>Rejection reasons (dominant)</h3><p class="sub">${num(c.rejections)} twins did not choose the candidate. Reasons come from utility components and constraints.</p>
      ${hbars(c.reasons.slice(0, 8).map((r) => ({ label: r.code, value: r.dominantShare, color: PALETTE[4] })))}
      <details><summary>All contributing reasons</summary>${table(['Code', { label: 'Dominant', num: true }, { label: 'Contributing', num: true }, 'Meaning'], c.reasons.map((r) => [r.code, pct(r.dominantShare), pct(r.share), REASON_TEXT[r.code] || '']))}</details>
      <div class="row" style="margin-top:10px">${btn('inspect-top-reason', 'Inspect a twin with the leading reason', 'btn-sm')}</div></div>
  </div>
  <div class="card" style="margin-top:16px"><h3>Baseline vs candidate by scenario</h3>
    ${table(['Scenario', { label: 'Baseline buy', num: true }, { label: 'With cand. buy', num: true }, { label: 'Cand. adoption', num: true }, { label: 'Realised (mean ± sd)', num: true }, { label: 'Affordable', num: true }, { label: 'Plan fit', num: true }, { label: 'Exhaustion', num: true }, { label: 'Contribution /1k', num: true }],
      rows.map((r) => [r.label, pct(r.baseline.anyPurchase), pct(r.withCandidate.anyPurchase), pct(r.candidate.adoption), `${pct(r.candidate.realizedMean)} ± ${(r.candidate.realizedSd * 100).toFixed(1)}`, pct(r.candidate.affordableShare), r.candidate.planFit.toFixed(3), pct(r.candidate.exhaustionRate), num(r.candidate.contributionPer1k)]))}
    <p class="tiny faint" style="margin-top:8px">${esc(M.crn)} Realised spread reflects decision draws only.</p></div>
  <div class="grid g2" style="margin-top:16px">
    <div class="card"><h3>Subgroup outcomes</h3>${Object.entries(c.subgroups).filter(([d]) => ['market', 'language', 'literacy', 'groupSize', 'device', 'accessibility'].includes(d)).map(([dim, r]) => `<h4 class="small" style="margin:10px 0 4px">${esc(label(dim))}</h4>${hbars(r.map((x) => ({ label: `${x.key.replace(/_/g, ' ')} (n=${x.n})`, value: x.adoption })))}`).join('')}</div>
    <div class="card"><h3>Dynamic experience simulation</h3><p class="sub">Day-by-day synthetic usage for ${num(s.experience.simulatedAdopters)} adopters${s.experience.sampled ? ' (bounded sample)' : ''}.</p>
      <div class="grid g2">${kpi('Exhausted data', pct(s.experience.exhaustionRate), s.experience.meanExhaustionDay ? `mean day ${s.experience.meanExhaustionDay}` : '')}${kpi('Topped up', pct(s.experience.topUpRate))}${kpi('Activation failures', pct(s.experience.activationFailureRate))}${kpi('Satisfaction proxy', s.experience.meanSatisfaction.toFixed(2), '0–1, synthetic')}</div>
      <p class="tiny faint" style="margin-top:8px">${esc(s.experience.note)}</p></div>
  </div>
  <div class="card" style="margin-top:16px" id="counterfactual"><h3>Counterfactual analysis</h3><p class="sub">Preserves the cohort and the random draws, changes only what you select, then explains the modeled mechanism.</p>
    <form id="cf-form" class="controls" novalidate>
      <div class="field"><label for="cf-price">Price change (%)</label><input type="number" id="cf-price" data-cf="pricePct" min="-60" max="100" step="1" value="${esc(cfIn.pricePct)}"></div>
      ${s.candidate.kind === 'group' ? `<div class="field"><label for="cf-pool">Shared pool change (GB)</label><input type="number" id="cf-pool" data-cf="sharedPoolGB" min="-500" max="1000" step="5" value="${esc(cfIn.sharedPoolGB)}"></div>
      <div class="field"><label for="cf-grp">Supported group size</label><input type="number" id="cf-grp" data-cf="maxGroupSize" min="2" max="20" value="${esc(cfIn.maxGroupSize ?? s.candidate.maxGroupSize)}"></div>` : `<div class="field"><label for="cf-data">Data change (GB)</label><input type="number" id="cf-data" data-cf="dataGB" min="-200" max="500" value="${esc(cfIn.dataGB)}"></div>`}
      <div class="field"><label for="cf-comp">Competitor discount</label><input type="number" id="cf-comp" data-cf="competitorDiscount" min="0" max="0.6" step="0.05" value="${esc(cfIn.competitorDiscount ?? s.primaryScenario.competitorDiscount)}"></div>
      <div class="field"><label for="cf-cong">Network congestion</label><input type="number" id="cf-cong" data-cf="congestion" min="0" max="1" step="0.05" value="${esc(cfIn.congestion ?? s.primaryScenario.congestion)}"></div>
      <div class="field"><label for="cf-trip">Trip duration ×</label><input type="number" id="cf-trip" data-cf="tripDaysMult" min="0.3" max="3" step="0.1" value="${esc(cfIn.tripDaysMult ?? 1)}"></div>
      <div class="field"><label>&nbsp;</label><label class="check"><input type="checkbox" data-cf="multilingual" ${(cfIn.multilingual ?? s.candidate.multilingualOnboarding) ? 'checked' : ''}> Multilingual activation</label></div>
    </form>
    <div class="row">${btn('run-cf', app.cfRunning ? 'Running…' : 'Run Counterfactual', 'btn-primary', app.cfRunning ? 'disabled' : '')}${app.cfError ? `<span class="bad small" role="alert">${esc(app.cfError)}</span>` : ''}</div>
    ${cf ? `<hr><p>${esc(cf.explanation)}</p>
      ${table(['Metric', { label: 'Before', num: true }, { label: 'After', num: true }, { label: 'Change', num: true }], [
        ['Candidate adoption', pct(cf.before.adoption), pct(cf.after.adoption), pp(cf.delta.adoption)], ['Affordable share', pct(cf.before.affordableShare), pct(cf.after.affordableShare), pp(cf.delta.affordableShare)],
        ['Plan fit', cf.before.planFit.toFixed(3), cf.after.planFit.toFixed(3), signed(cf.delta.planFit, 3)], ['Candidate contribution /1k', num(cf.before.contributionPer1k), num(cf.after.contributionPer1k), signed(cf.delta.contributionPer1k)],
        ['Own contribution /1k', num(cf.before.ownContributionPer1k), num(cf.after.ownContributionPer1k), signed(cf.delta.ownContributionPer1k)], ['Any purchase', pct(cf.before.anyPurchase), pct(cf.after.anyPurchase), pp(cf.delta.anyPurchase)],
        ['Exhaustion (adopters)', pct(cf.before.exhaustionRate), pct(cf.after.exhaustionRate), pp(cf.delta.exhaustionRate)]])}
      <div class="grid g2" style="margin-top:12px"><div><h4 class="small">Mechanisms (mean utility change)</h4>${table(['Component', { label: 'Δ utility', num: true }], cf.mechanisms.map((m) => [m.label, signed(m.meanDelta, 4)]))}
        <p class="small">Switched to candidate: <b>${num(cf.flips.toCandidate)}</b> · away: <b>${num(cf.flips.awayFromCandidate)}</b> · realised Δ ${pp(cf.realizedDelta.mean)} ± ${(cf.realizedDelta.sd * 100).toFixed(1)} over ${cf.realizedDelta.replicates} replicates.</p>
        ${cf.constraintCheck.valid ? '' : `<p class="small bad">Modified offer violates: ${esc(cf.constraintCheck.violations.map((v) => v.code).join(', '))}</p>`}</div>
        <div><h4 class="small">Subgroup changes (language & literacy)</h4>${table(['Subgroup', { label: 'Before', num: true }, { label: 'After', num: true }, { label: 'Δ', num: true }], [...(cf.subgroupDeltas.language || []), ...(cf.subgroupDeltas.literacy || [])].map((r) => [r.key, pct(r.before), pct(r.after), pp(r.delta)]))}</div></div>
      <p class="tiny warn" style="margin-top:8px">${esc(cf.caveat)}</p>` : ''}
  </div>`;
}

// ------------------------------------------------------------------ ARENA
export function viewArena(app) {
  const miss = needs(app, 'arena', 'ARENA'); if (miss) return head('ARENA — Adversarial Product Intelligence', 'Structured challengers attempt to break the product.') + miss;
  const s = app.state, A = app.arenaOverride || s.arena;
  const crit = ['relAdoptionDrop', 'exhaustionRate', 'activationSuccess', 'relativeToOverall', 'relContributionDrop', 'overBudgetAdopterShare', 'languageGap'];
  const cell = (ch, m) => {
    const f = ch.failures.find((x) => x.metric === m); const v = ch.metrics?.[m];
    const used = ch.failures.some((x) => x.metric === m) || (ch.id && crit.includes(m) && ch.metrics && JSON.stringify(ch).includes(`"metric":"${m}"`));
    if (v === undefined) return html('—');
    const cls = f ? (f.failed ? 'cell-fail' : 'cell-watch') : '';
    return { html: `<span title="${f ? esc(f.supportingCalculation) : ''}">${esc(m === 'contributionPer1k' ? num(v) : pct(v))}</span>`, cls };
  };
  return `${head('ARENA — Adversarial Product Intelligence', `Ten computational challengers stress "${A.candidateId}" with defined sub-populations, conditions and thresholds.`, `${synth}${btn('rerun-arena', 'Re-run challengers', 'btn-sm')}`)}
  <div class="grid g4" style="margin-bottom:16px">${kpi('Challengers passed', `${A.passed} / ${A.passed + A.failed}`)}${kpi('Failures found', String(A.failures.filter((f) => f.failed).length), `${A.failures.filter((f) => !f.failed).length} watch items`)}${kpi('Robustness (mean)', A.robustnessIndex.mean.toFixed(2), 'stressed ÷ baseline adoption')}${kpi('Robustness (min)', A.robustnessIndex.min.toFixed(2))}</div>
  <div class="card"><h3>Adversarial failure matrix</h3><p class="sub">Red = threshold breached · amber = within 30% of threshold. Hover a cell for the calculation.</p>
    ${table(['Challenger', 'Stress', { label: 'n', num: true }, { label: 'Base adopt.', num: true }, { label: 'Stressed', num: true }, { label: 'Adoption drop', num: true }, { label: 'Exhaustion', num: true }, { label: 'Activation', num: true }, { label: 'Over-budget adopters', num: true }, { label: 'Lang. gap', num: true }, 'Result'],
      A.challengers.map((ch) => ch.skipped ? [ch.role, ch.description, 0, '—', '—', '—', '—', '—', '—', '—', html('<span class="muted">skipped</span>')] : [ch.role, ch.description, ch.metrics.n, pct(ch.metrics.baselineAdoption), pct(ch.metrics.stressedAdoption), cell(ch, 'relAdoptionDrop'), cell(ch, 'exhaustionRate'), cell(ch, 'activationSuccess'), cell(ch, 'overBudgetAdopterShare'), cell(ch, 'languageGap'),
        html(ch.passed ? '<span class="ok">passed</span>' : '<span class="bad">failed</span>')]))}</div>
  <div class="grid g2" style="margin-top:16px">
    <div class="card"><h3>Failure severity ranking</h3>${A.failures.length ? A.failures.map((f) => `<div class="card" style="background:var(--panel-2);margin-bottom:10px"><div class="row"><b class="sev-${esc(f.severity)}">${esc(f.severity.toUpperCase())}</b><span class="mono">${esc(f.failureMode)}</span><span class="spacer"></span><span class="tag">${esc(f.affectedSegment)}</span></div>
      <p class="small" style="margin:6px 0">${esc(f.supportingCalculation)}</p><p class="small"><b>Trigger:</b> ${esc(f.triggeringConditions)}</p><p class="small"><b>Mitigation:</b> ${esc(f.mitigation)}</p><p class="tiny faint">${esc(f.remainingRisk)}</p></div>`).join('') : '<p class="muted">No failures or watch items.</p>'}</div>
    <div class="card"><h3>Robustness by challenger</h3>${hbars(A.challengers.filter((c) => !c.skipped).map((c) => ({ label: c.role, value: c.robustness, color: c.passed ? PALETTE[0] : PALETTE[4] })), { max: 1, fmt: (v) => v.toFixed(2) })}
      <h4 class="small" style="margin-top:14px">Hints passed to EVOLUTION</h4>${A.mitigationHints.length ? `<ul class="small">${A.mitigationHints.map((h) => `<li><span class="mono">${esc(h.mode)}</span> → ${esc(h.field)} ${h.value !== undefined ? `= ${esc(h.value)}` : h.direction > 0 ? '↑' : '↓'}</li>`).join('')}</ul>` : '<p class="small muted">None — no failed criteria.</p>'}</div>
  </div>`;
}

// ------------------------------------------------------------------ EVOLUTION
export function viewEvolution(app) {
  const miss = needs(app, 'evolution', 'EVOLUTION'); if (miss) return head('EVOLUTION — Self-Evolving Product Optimization', 'Constrained multi-objective search.') + miss;
  const s = app.state, E = s.evolution, pick = app.localPick || s.preference;
  const sel = E.pareto.find((p) => p.id === (app.selectedPareto || pick?.pickId)) || E.pareto[0];
  const all = [{ ...E.base, isBase: true }, ...E.pareto];
  const pts = all.map((p) => ({ id: p.id, x: p.values.adoption, y: p.values.contribution, label: `${p.id}${p.isBase ? ' (GENESIS base)' : ''}: adoption ${pct(p.values.adoption)}, contribution ${num(p.values.contribution)}, affordable ${pct(p.values.affordability)}`, color: p.isBase ? PALETTE[2] : p.id === pick?.pickId ? PALETTE[1] : PALETTE[0], size: p.isBase || p.id === pick?.pickId ? 7 : 5, highlight: p.id === pick?.pickId }));
  const H = E.history;
  return `${head('EVOLUTION — Self-Evolving Product Optimization', `Constrained NSGA-II over a ${E.genome.length}-gene product genome, five objectives, seeded by ARENA hints. Bounded: configuration only — no code, policy or governance changes.`, synth)}
  <div class="grid g4" style="margin-bottom:16px">${kpi('Generations', String(E.generations), E.stopReason)}${kpi('Feasible evaluations', num(E.evaluations), `${num(E.cacheHits)} cache hits · ${num(E.elapsedMs)} ms`)}${kpi('Pareto alternatives', String(E.pareto.length), `${E.rejected.length} sampled infeasible rejected`)}${kpi('Hypervolume vs random', `${E.baselineComparison.hypervolume2D.nsga2} vs ${E.baselineComparison.hypervolume2D.randomSearch}`, 'adoption × contribution')}</div>
  <div class="grid g2" style="grid-template-columns:minmax(0,1.3fr) minmax(0,1fr)">
    <div class="card"><h3>Pareto frontier</h3><p class="sub">Feasible non-dominated alternatives (5 objectives, projected on adoption × contribution). Amber = GENESIS base, violet = preference pick. Click a point.</p>
      ${scatterChart({ points: pts, caption: 'Modeled adoption vs illustrative contribution (SAR / 1k twins)', xLabel: 'Adoption', yLabel: 'Contribution /1k', xFmt: (v) => pct(v, 0), yFmt: (v) => num(v), onClickAttr: 'data-pareto', selectedId: sel?.id })}</div>
    <div class="card"><h3>Decision preferences</h3><p class="sub">Change weights to move the preference pick. All Pareto alternatives stay visible.</p>
      ${OBJECTIVES.map((o) => `<div class="field"><label for="pw-${o.key}">${esc(o.label)}</label><div class="range-row"><input type="range" id="pw-${o.key}" data-pref="${o.key}" min="0" max="5" step="0.5" value="${esc(app.config.weights[o.key])}"><output>${esc(Number(app.config.weights[o.key]).toFixed(1))}</output></div></div>`).join('')}
      <p class="small">Preference pick: <b>${esc(pick?.pickId || '—')}</b></p><p class="tiny faint">${esc(pick?.note || '')}</p></div>
  </div>
  ${sel ? `<div class="card" style="margin-top:16px"><div class="row"><h3 style="margin:0">Candidate ${esc(sel.id)}</h3><span class="tag">generation ${sel.generation}</span><span class="tag">${esc(sel.ops.join(', '))}</span>${sel.constraintsSatisfied ? '<span class="tag ok">constraints satisfied</span>' : ''}</div>
    <div class="grid g3" style="margin-top:12px">
      <div><h4 class="small">Objective values</h4>${table(['Objective', { label: 'Value', num: true }, { label: 'vs base', num: true }], OBJECTIVES.map((o) => [o.label, o.key === 'contribution' ? num(sel.values[o.key]) : pct(sel.values[o.key]), o.key === 'contribution' ? signed(sel.values[o.key] - E.base.values[o.key]) : pp(sel.values[o.key] - E.base.values[o.key])]))}</div>
      <div><h4 class="small">Configuration changes vs GENESIS</h4>${sel.changes.length ? table(['Field', 'Original', 'Modified'], sel.changes.map((d) => [d.field, String(d.from), String(d.to)])) : '<p class="small muted">Identical to base.</p>'}<p class="small" style="margin-top:8px">${esc(describeOffer(sel.offer))}</p></div>
      <div><h4 class="small">Gains</h4><p class="small ok">${esc(sel.gains.map((g) => g.label).join(', ') || 'none')}</p><h4 class="small">Sacrifices</h4><p class="small warn">${esc(sel.sacrifices.map((g) => g.label).join(', ') || 'none')}</p>
        <h4 class="small">Remaining risks</h4><ul class="small">${(sel.risks.length ? sel.risks : ['No modeled risk flags; real-world risks remain unvalidated.']).map((r) => `<li>${esc(r)}</li>`).join('')}</ul>
        ${btn(`adopt-pareto:${sel.id}`, 'Challenge this alternative in ARENA', 'btn-sm')}</div>
    </div></div>` : ''}
  <div class="grid g2" style="margin-top:16px">
    <div class="card"><h3>Optimisation generations</h3>${lineChart({ xs: H.map((h) => `G${h.generation}`), series: [{ name: 'Best adoption', values: H.map((h) => h.best.adoption) }, { name: 'Best robustness', values: H.map((h) => h.best.robustness) }, { name: 'Best low-literacy adoption', values: H.map((h) => h.best.underserved) }], caption: 'Best archived value per objective by generation', yFmt: (v) => pct(v, 0) })}
      ${lineChart({ xs: H.map((h) => `G${h.generation}`), series: [{ name: 'Pareto archive size', values: H.map((h) => h.paretoSize), color: PALETTE[2] }, { name: 'Infeasible in population', values: H.map((h) => h.populationInfeasible), color: PALETTE[4] }], caption: 'Archive growth and constraint rejections per generation', yFmt: (v) => v.toFixed(0) })}</div>
    <div class="card"><h3>Evolution history</h3>${table([{ label: 'Gen', num: true }, { label: 'Feasible', num: true }, { label: 'Infeasible', num: true }, { label: 'Pareto', num: true }, { label: 'Evals', num: true }, { label: 'Best adopt.', num: true }, { label: 'Best contrib.', num: true }], H.map((h) => [h.generation, h.populationFeasible, h.populationInfeasible, h.paretoSize, h.evaluations, pct(h.best.adoption), num(h.best.contribution)]), { maxHeight: 300 })}
      <h4 class="small" style="margin-top:12px">Rejected configurations (sample)</h4>${table(['Id', { label: 'Gen', num: true }, 'Violations'], E.rejected.slice(0, 12).map((r) => [r.id, r.generation, r.violations.join(', ')]), { maxHeight: 220 })}
      <p class="tiny faint" style="margin-top:8px">Stop reason: ${esc(E.stopReason)}. Baseline: ${esc(E.baselineComparison.method)} (${E.baselineComparison.randomSearchEvaluations} evaluations, Pareto ${E.baselineComparison.randomParetoSize}).</p></div>
  </div>
  <div class="card tech-only" style="margin-top:16px"><h3>Product genome</h3>${table(['Gene', 'Type', 'Domain'], E.genome.map((g) => [g.key, g.type, g.type === 'real' || g.type === 'int' ? `${g.lo} – ${g.hi}` : g.options ? g.options.join(', ') : 'true / false']))}
    <p class="tiny faint">Adverse objective scenario: ${esc(E.adverseScenario.label)}. ${esc(E.note)}</p></div>`;
}

// ------------------------------------------------------------------ TRUTH
export function viewTruth(app) {
  const miss = needs(app, 'truth', 'TRUTH'); if (miss) return head('TRUTH — Evidence, Uncertainty & Responsible AI', 'Independent evidence assessment.') + holdBanner(app.state) + '<br>' + miss;
  const s = app.state, T = s.truth, V = T.variability;
  const classes = Object.entries(EVIDENCE_CLASSES).map(([k, l]) => ({ k, l, items: T.inventory.filter((i) => i.evidenceClass === k) }));
  return `${head('TRUTH — Evidence, Uncertainty & Responsible AI', 'TRUTH re-runs its own seeded experiments and enforces the validation hold. It cannot be overridden by optimisation results or executive preference.', synth)}
  ${holdBanner(s)}
  <div class="grid g2" style="margin-top:16px">
    <div class="card"><h3>Decision status</h3>${table(['Status', 'Applies', 'Reason'], [
      ['Hold for customer validation', html(T.decision.hold ? '<span class="warn">YES (primary)</span>' : 'no'), T.decision.rationale],
      ...T.decision.secondary.map((x) => [x.label, html('<span class="ok">yes</span>'), x.reason]),
      ['Commercial authorization', html('<span class="bad">NOT ISSUED</span>'), T.decision.commercialAuthorization.reason]])}</div>
    <div class="card"><h3>Evidence inventory</h3>${classes.map((c) => `<div class="row" style="margin:6px 0"><b class="small">${esc(c.l)}</b><span class="spacer"></span><span class="tag ${c.items.length ? (c.k.startsWith('SYN') || c.k.startsWith('ILL') ? 'warn' : 'ok') : ''}">${c.items.length}</span></div>${c.items.length ? `<ul class="tiny muted" style="margin-top:0">${c.items.slice(0, 4).map((i) => `<li>${esc(i.item)}</li>`).join('')}${c.items.length > 4 ? `<li>… ${c.items.length - 4} more</li>` : ''}</ul>` : ''}`).join('')}</div>
  </div>
  <div class="grid g2" style="margin-top:16px">
    <div class="card"><h3>Simulation variability</h3><p class="sub">${esc(V.label)} ${V.replicates} independently seeded cohorts of ${num(V.cohortSize)} twins.</p>
      ${rangePlot({ rows: [{ label: 'Adoption', ...V.adoption }, { label: 'Realised adoption', ...V.realized }, { label: 'Affordable share', ...V.affordableShare }], caption: 'Range (line), p05–p95 (box) and mean (dot) across seeded cohorts', fmt: (v) => pct(v) })}
      ${rangePlot({ rows: [{ label: 'Contribution /1k', ...V.contributionPer1k }], caption: 'Candidate contribution across seeded cohorts (SAR per 1,000 twins)', fmt: (v) => num(v) })}</div>
    <div class="card"><h3>Sensitivity to assumptions</h3><p class="sub">${esc(T.sensitivity.label)} Base adoption ${pct(T.sensitivity.baseAdoption)}.</p>
      ${tornado({ rows: T.sensitivity.rows.map((r) => ({ label: r.path, low: r.adoptionLow, high: r.adoptionHigh })), base: T.sensitivity.baseAdoption, caption: 'Candidate adoption when each parameter is moved −25% / +25%', fmt: (v) => pct(v) })}</div>
  </div>
  <div class="grid g2" style="margin-top:16px">
    <div class="card"><h3>Subgroup disparity & coverage</h3>${table(['Dimension', { label: 'Gap', num: true }, 'Highest', 'Lowest', 'Low coverage (n<30)'], T.disparity.map((d) => {
      const cov = T.coverage.find((c) => c.dimension === d.dimension);
      return [label(d.dimension), d.insufficient ? '—' : pp(d.gap, 0), d.highest ? `${d.highest.key} ${pct(d.highest.adoption, 0)}` : '—', d.lowest ? `${d.lowest.key} ${pct(d.lowest.adoption, 0)}` : '—', cov?.lowCoverage.map((x) => `${x.key} (${x.n})`).join(', ') || 'none'];
    }))}</div>
    <div class="card"><h3>Governance warnings</h3><ul class="small">${T.governanceWarnings.map((w) => `<li>${esc(w)}</li>`).join('')}</ul><h4 class="small">Known limitations</h4><ul class="small">${T.limitations.map((w) => `<li>${esc(w)}</li>`).join('')}</ul>
      <h4 class="small">Human approval required for</h4><div class="row">${T.humanApprovalRequired.map((h) => `<span class="tag violet">${esc(h)}</span>`).join('')}</div></div>
  </div>
  <div class="card" style="margin-top:16px"><h3>Research recommendations</h3><p class="sub">Ranked by model sensitivity, prior uncertainty, affected population, decision impact and illustrative effort. No research responses are fabricated.</p>
    ${table([{ label: '#', num: true }, 'Question', 'Method', { label: 'Priority', num: true }, 'Rationale'], T.research.map((r) => [r.rank, r.question, r.method, r.priorityScore.toFixed(3), r.rationale]))}</div>
  ${viewLearning(app)}`;
}

export function viewLearning(app) {
  const L = app.learning || {};
  const reg = app.paramRegistry;
  return `<div class="card" style="margin-top:16px"><h3>Evidence-driven learning workflow</h3><p class="sub">Demonstrated with explicitly labeled <b>synthetic research fixtures</b>. Fixtures never count as real-world evidence and never lift the hold.</p>
    <div class="row"><label for="fixture" class="sr-only">Fixture</label><select id="fixture" style="max-width:420px">${RESEARCH_FIXTURES.map((f) => `<option value="${f.id}" ${L.fixtureId === f.id ? 'selected' : ''}>${esc(f.id)} — ${esc(f.title)}</option>`).join('')}</select>${btn('learn-ingest', '1–4 · Ingest, verify, propose', 'btn-sm')}${btn('learn-evaluate', '5–6 · Evaluate & compare', 'btn-sm', L.proposal ? '' : 'disabled')}</div>
    ${L.steps ? `<ol class="small" style="margin-top:12px">${L.steps.map((st) => `<li><b>${esc(st.step)}</b> — <span class="${st.ok ? 'ok' : 'bad'}">${st.ok ? 'ok' : 'rejected'}</span>: ${esc(st.detail)}</li>`).join('')}</ol>` : ''}
    ${L.proposal ? `<p class="small">Proposal <span class="mono">${esc(L.proposal.proposalId)}</span>: version <b>${esc(L.proposal.version)}</b> from ${esc(L.proposal.parent)} — ${esc(L.proposal.affected.map((a) => `${a.path} ${a.current} → ${a.proposed}`).join('; '))}</p>` : ''}
    ${L.comparison ? `${table(['Metric', { label: 'Current version', num: true }, { label: 'Proposed version', num: true }], [['Candidate adoption', pct(L.comparison.previous.adoption), pct(L.comparison.proposed.adoption)], ['Affordable share', pct(L.comparison.previous.affordableShare), pct(L.comparison.proposed.affordableShare)], ['Candidate contribution /1k', num(L.comparison.previous.contributionPer1k), num(L.comparison.proposed.contributionPer1k)], ['Top rejection reason', L.comparison.previous.topReason, L.comparison.proposed.topReason]])}
      <div class="row" style="margin-top:10px"><label for="approver" class="sr-only">Approver name</label><input id="approver" type="text" placeholder="Approver name (required)" maxlength="80" style="max-width:260px">${btn('learn-approve', '7–9 · Approve & register version', 'btn-primary btn-sm')}</div>` : ''}
    ${L.registered ? `<p class="small ok" style="margin-top:8px">Registered ${esc(L.registered.version)} (${esc(L.registered.provenance)}) approved by ${esc(L.registered.approvedBy)}. Historical experiments keep their stored parameter version.</p>` : ''}
    <h4 class="small" style="margin-top:14px">Parameter versions</h4>${table(['Version', 'Status', 'Provenance', 'Approved by', ''], reg.list().map((v) => [v.version, v.status, v.provenance, v.approvedBy, html(v.status === 'active' ? '<span class="tag teal">active</span>' : `<button class="btn btn-sm" data-action="activate-version:${esc(v.version)}">Activate</button>`)]))}
  </div>`;
}

// ------------------------------------------------------------------ BOARDROOM
export function viewBoardroom(app) {
  const miss = needs(app, 'boardroom', 'BOARDROOM'); if (miss) return head('BOARDROOM — Decision Intelligence', 'Unified executive command center.') + miss;
  const s = app.state, B = s.boardroom;
  const dim = (title, items) => `<div class="card dim-card"><h3>${esc(title)}</h3><ul>${items.map(([k, v]) => `<li><span class="muted">${esc(k)}</span><span>${esc(v)}</span></li>`).join('')}</ul></div>`;
  return `${head('BOARDROOM — Autonomous Decision Intelligence', 'Four independent decision dimensions. No universal product score.', `${synth}<div class="mode-switch" role="group" aria-label="Mode"><button data-action="mode:exec" aria-pressed="${app.mode === 'exec'}">Executive</button><button data-action="mode:tech" aria-pressed="${app.mode === 'tech'}">Technical</button></div>${btn('export-json', 'Export', 'btn-sm')}`)}
  <div class="card" style="margin-bottom:16px"><p style="font:600 19px/1.35 var(--heading);margin:0">${esc(B.headline)}</p></div>
  ${holdBanner(s)}
  <div class="grid g3" style="margin-top:16px">
    <div class="card"><h3>Discovered needs</h3><ol class="small">${B.topNeeds.map((n) => `<li><b>${esc(n.label)}</b> — ${pct(n.frequency)} of twins, severity ${n.severity.toFixed(2)}</li>`).join('')}</ol></div>
    <div class="card"><h3>Proposed product</h3><p><b>${esc(B.proposedProduct.name)}</b></p><p class="small muted">${esc(B.proposedProduct.summary)}</p></div>
    <div class="card"><h3>Why customers reject it</h3><ol class="small">${B.topRejectionReasons.map((r) => `<li><span class="mono">${esc(r.code)}</span> — ${pct(r.dominantShare)} of non-adopters</li>`).join('')}</ol></div>
  </div>
  <div class="card" style="margin-top:16px"><h3>Key comparison (primary scenario)</h3>${table(['Option', { label: 'Candidate adoption', num: true }, { label: 'Any purchase', num: true }, { label: 'Affordable share', num: true }, { label: 'Plan fit', num: true }, { label: 'Candidate contrib. /1k', num: true }, { label: 'Own contrib. /1k', num: true }],
    B.comparison.map((r) => [r.option, r.adoption == null ? '—' : pct(r.adoption), pct(r.anyPurchase), r.affordableShare == null ? '—' : pct(r.affordableShare), r.planFit.toFixed(3), r.contributionPer1k == null ? '—' : num(r.contributionPer1k), num(r.ownContributionPer1k)]))}
    <p class="tiny faint" style="margin-top:6px">Contribution = illustrative revenue − modeled variable costs. Not profit.</p></div>
  <div class="grid g4" style="margin-top:16px">${dim('Customer value', B.dimensions.customer)}${dim('Business value', B.dimensions.business)}${dim('Operational value', B.dimensions.operational)}${dim('Responsible AI', B.dimensions.responsible)}</div>
  <div class="grid g3" style="margin-top:16px">
    <div class="card"><h3>Trade-offs (Pareto)</h3>${B.tradeoffs.length ? table(['Alt.', { label: 'Adopt.', num: true }, { label: 'Contrib.', num: true }, 'Gains / sacrifices'], B.tradeoffs.map((t) => [t.id, pct(t.values.adoption, 0), num(t.values.contribution), `+ ${t.gains.join(', ') || '—'} / − ${t.sacrifices.join(', ') || '—'}`])) : '<p class="muted small">No Pareto set.</p>'}</div>
    <div class="card"><h3>Failure risks</h3>${B.failureRisks.length ? `<ul class="small">${B.failureRisks.map((f) => `<li><b class="sev-${esc(f.severity)}">${esc(f.severity)}</b> ${esc(f.mode)} (${esc(f.role)}) — ${esc(f.mitigation)}</li>`).join('')}</ul>` : '<p class="small muted">No failed ARENA criteria.</p>'}<h4 class="small">Evidence limitations</h4><ul class="small">${B.evidenceLimitations.map((l) => `<li>${esc(l)}</li>`).join('')}</ul></div>
    <div class="card"><h3>Recommended next steps</h3><ol class="small">${B.nextSteps.map((n) => `<li>${esc(n)}</li>`).join('')}</ol></div>
  </div>
  <div class="card tech-only" style="margin-top:16px"><h3>Technical mode — model & experiment metadata</h3>
    <div class="grid g2"><div>${table(['Field', 'Value'], [['Experiment', s.experimentId], ['Seed', String(s.config.seed)], ['Population', `${s.config.size} · ${s.config.preset}`], ['Cohort hash', s.population.meta.cohortHash], ['Model version', s.modelVersion], ['Core version', s.coreVersion], ['Orchestrator', s.orchestrator], ['Core results hash', s.coreResultsHash || '—'], ['Total compute', `${num(s.execution.totalMs)} ms`], ['Simulation engine', MULTIVERSE_VERSION]])}</div>
      <div><h4 class="small">Decision formulas</h4><ul class="tiny mono">${Object.entries(MODEL_EQUATIONS).map(([k, v]) => `<li><b>${esc(k)}</b>: ${esc(v)}</li>`).join('')}</ul></div></div>
    <h4 class="small">Behavioral parameters (${esc(s.params.modelVersion)})</h4>${table(['Coefficient', { label: 'Value', num: true }], Object.entries(s.params.beta).map(([k, v]) => [`β.${k}`, v]))}
    <h4 class="small" style="margin-top:12px">Stress scenarios & candidate configuration</h4><pre class="mono" style="white-space:pre-wrap;max-height:260px;overflow:auto;background:#0c1424;padding:10px;border-radius:6px">${esc(JSON.stringify({ candidate: s.candidate && { ...s.candidate, constraintCheck: undefined, priceSearch: undefined }, primaryScenario: s.primaryScenario }, null, 2))}</pre></div>`;
}

// ------------------------------------------------------------------ INTELLIGENCE
export function viewIntelligence(app) {
  return `${head('MIRAYA Intelligence', 'A deterministic executive assistant. It maps questions to whitelisted engine tools and answers only with computed numbers. No external language model is used or required.', '<span class="tag">offline · deterministic</span>')}
  <div class="card"><div class="chips" style="margin-bottom:12px">${SUGGESTIONS.map((q) => `<button data-ask="${esc(q)}">${esc(q)}</button>`).join('')}</div>
    <div class="chat" id="chat" aria-live="polite">${app.chat.length ? app.chat.map((m) => `<div class="msg ${m.role}">${esc(m.text)}${m.meta ? `<div class="meta">${esc(m.meta)}</div>` : ''}</div>`).join('') : '<p class="muted small">Ask about rejections, needs, segments, counterfactuals, robustness, Pareto trade-offs, research or a specific twin (e.g. “Explain twin T-00012”).</p>'}</div>
    <form id="ask-form" class="row" style="margin-top:12px"><label for="ask" class="sr-only">Question</label><input id="ask" type="text" maxlength="500" placeholder="Ask MIRAYA Intelligence…" autocomplete="off" style="flex:1"><button class="btn btn-primary" type="submit" ${app.asking ? 'disabled' : ''}>${app.asking ? 'Working…' : 'Ask'}</button></form>
    <p class="tiny faint" style="margin-top:8px">Protections: 500-character limit, control-character stripping, intent whitelist, bounded tool parameters, text-only rendering, audited tool calls.</p></div>
  <div class="card tech-only" style="margin-top:16px"><h3>Tool audit log (this session)</h3>${table(['Time', 'Intent', 'Tool calls'], app.audit.slice(-20).reverse().map((a) => [a.at, a.intent, a.calls]))}</div>`;
}

// ------------------------------------------------------------------ HISTORY
export function viewHistory(app) {
  const recs = app.store.list().sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  return `${head('Experiment History', 'Institutional memory: immutable, integrity-sealed experiment records. Replay re-runs a record with its stored inputs and parameter version.', `${btn('import-open', 'Import experiment JSON', 'btn-sm')}<input type="file" id="import-file" accept="application/json,.json" hidden>`)}
  ${recs.length ? table(['Experiment', 'Created', 'Society', { label: 'Twins', num: true }, 'Seed', 'Model', { label: 'Cand. adoption', num: true }, 'Status', 'Integrity', 'Actions'], recs.map((r) => {
    const c = r.offers?.find((o) => o.role === 'candidate');
    return [html(`<span class="mono">${esc(r.experimentId)}</span>`), new Date(r.createdAt).toLocaleString(), r.segmentLabel, num(r.size), String(r.seed), r.modelVersion, c ? pct(c.adoption) : '—', r.finalDecisionStatus || '—', html(app.store.verify(r.experimentId) ? '<span class="ok">sealed ✔</span>' : '<span class="bad">mismatch</span>'),
      html(`<div class="row">${btn(`replay:${r.experimentId}`, app.replaying === r.experimentId ? 'Replaying…' : 'Replay', 'btn-sm')}${btn(`load:${r.experimentId}`, 'Reload config', 'btn-sm')}${btn(`exp-json:${r.experimentId}`, 'JSON', 'btn-sm')}${btn(`exp-csv:${r.experimentId}`, 'CSV', 'btn-sm')}${btn(`exp-md:${r.experimentId}`, 'Summary', 'btn-sm')}${btn(`delete:${r.experimentId}`, 'Delete', 'btn-sm btn-danger')}</div>`)];
  })) : empty('No stored experiments yet', 'Complete a full pipeline run; the experiment record is saved automatically.', btn('run', 'Run Simulation', 'btn-primary'))}
  ${app.historyReplay ? `<div class="card" style="margin-top:16px"><h3>Replay result — ${esc(app.historyReplay.id)}</h3><p class="${app.historyReplay.identical ? 'ok' : 'bad'}">${app.historyReplay.identical ? '✔ Identical core results reproduced' : '✖ Core results differ'} — original hash ${esc(app.historyReplay.originalHash)}, replay hash ${esc(app.historyReplay.replayHash)}.</p><p class="small muted">${esc(app.historyReplay.note)}</p>
    ${table(['Agent', { label: 'ms', num: true }, 'Summary'], app.historyReplay.timeline.map((t) => [t.agent, t.durationMs, t.summary]))}</div>` : ''}
  ${app.importResult ? `<div class="card" style="margin-top:16px"><h3>Imported record</h3><p class="small">${esc(app.importResult)}</p></div>` : ''}
  <div class="card tech-only" style="margin-top:16px"><h3>Memory audit log</h3>${table(['Time', 'Action', 'Details'], app.store.auditLog().slice(-15).reverse().map((a) => [a.at, a.action, JSON.stringify(a.details)]))}</div>`;
}

// ------------------------------------------------------------------ KNOWLEDGE GRAPH
export function viewKnowledge(app) {
  const g = app.graph; const st = g.stats();
  const q = app.kq || { type: 'offersAddressingNeed', arg: 'GROUP_SHARING_GAP' };
  let result = [];
  try {
    if (q.type === 'offersAddressingNeed') result = g.offersAddressingNeed(q.arg);
    if (q.type === 'recurringRejectionReasons') result = g.recurringRejectionReasons(q.arg || null);
    if (q.type === 'experimentsForSegment') result = g.experimentsForSegment(q.arg);
    if (q.type === 'researchForEvidenceGaps') result = g.researchForEvidenceGaps();
    if (q.type === 'feasibleComponents') result = g.feasibleComponents(q.arg);
  } catch { result = []; }
  const types = Object.keys(st.byType);
  const W = 640, H = 360, cx = W / 2, cy = H / 2;
  const nodes = [...g.nodes.values()].slice(0, 260);
  const pos = new Map();
  nodes.forEach((n) => { const ti = types.indexOf(n.type); const same = nodes.filter((m) => m.type === n.type); const k = same.indexOf(n); const ring = 50 + ti * 20; const ang = (2 * Math.PI * k) / Math.max(1, same.length) + ti * 0.7; pos.set(n.id, [cx + ring * 2 * Math.cos(ang) * 0.9, cy + ring * Math.sin(ang) * 0.95]); });
  const edges = g.edges.filter((e) => pos.has(e.from) && pos.has(e.to)).slice(0, 700);
  const svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Knowledge graph overview: ${st.nodes} nodes, ${st.edges} edges">${edges.map((e) => { const [x1, y1] = pos.get(e.from), [x2, y2] = pos.get(e.to); return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="rgba(163,175,194,.12)"/>`; }).join('')}${nodes.map((n) => { const [x, y] = pos.get(n.id); return `<circle cx="${x}" cy="${y}" r="3.2" fill="${PALETTE[types.indexOf(n.type) % PALETTE.length]}"><title>${esc(`${n.type}: ${n.label}`)}</title></circle>`; }).join('')}</svg>`;
  const needOpts = [...g.byType('NEED')].map((n) => `<option value="${esc(n.id.replace('NEED:', ''))}" ${q.arg === n.id.replace('NEED:', '') ? 'selected' : ''}>${esc(n.label)}</option>`).join('');
  const segOpts = [...g.byType('SEGMENT')].map((n) => `<option value="${esc(n.id.replace('SEGMENT:', ''))}" ${q.arg === n.id.replace('SEGMENT:', '') ? 'selected' : ''}>${esc(n.label)}</option>`).join('');
  return `${head('MIRAYA Knowledge Graph', 'A typed property graph built from domain knowledge (components ADDRESS needs) and every stored experiment. Queries below perform real retrieval used by the agents.', `<span class="tag">${st.nodes} nodes · ${st.edges} edges</span>`)}
  <div class="grid g2">
    <div class="card"><h3>Graph overview</h3><figure class="chart">${svg}<div class="legend">${types.map((t, i) => `<span><i style="background:${PALETTE[i % PALETTE.length]}"></i>${esc(t)} (${st.byType[t]})</span>`).join('')}</div><figcaption>Nodes arranged on rings by type; hover for labels.</figcaption></figure>
      <details><summary>Relations</summary>${table(['Relation', { label: 'Edges', num: true }], Object.entries(st.byRelation).map(([k, v]) => [k, v]))}</details></div>
    <div class="card"><h3>Reasoning queries</h3>
      <div class="field"><label for="kq-type">Query</label><select id="kq-type" data-kq="type">${[['offersAddressingNeed', 'Find prior offers addressing a need'], ['feasibleComponents', 'Reuse known feasible components for a need'], ['recurringRejectionReasons', 'Recurring rejection reasons for a segment'], ['experimentsForSegment', 'Previous experiments for a segment'], ['researchForEvidenceGaps', 'Research linked to evidence gaps']].map(([v, l]) => `<option value="${v}" ${q.type === v ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></div>
      ${['offersAddressingNeed', 'feasibleComponents'].includes(q.type) ? `<div class="field"><label for="kq-arg">Need</label><select id="kq-arg" data-kq="arg">${needOpts}</select></div>` : ['recurringRejectionReasons', 'experimentsForSegment'].includes(q.type) ? `<div class="field"><label for="kq-arg">Segment</label><select id="kq-arg" data-kq="arg">${segOpts || '<option value="">(no experiments yet)</option>'}</select></div>` : ''}
      ${result.length ? table(Object.keys(result[0]).map((k) => ({ label: k, num: typeof result[0][k] === 'number' })), result.slice(0, 20).map((r) => Object.values(r).map((v) => (typeof v === 'object' ? JSON.stringify(v) : typeof v === 'number' ? (v < 1 && v > 0 ? pct(v) : String(v)) : String(v ?? '—'))))) : '<p class="small muted">No results yet — complete a full run to add experiment knowledge.</p>'}</div>
  </div>`;
}

// ------------------------------------------------------------------ MODEL INSPECTOR
export function viewInspector(app) {
  const active = app.paramRegistry.active();
  return `${head('Model Inspector', 'Model registry, active parameter version, equations, constraints and agent contracts.', '')}
  <div class="card"><h3>Model registry</h3>${MODEL_REGISTRY.map((m) => `<details><summary><b>${esc(m.modelId)}</b> ${esc(m.name)} · v${esc(m.version)} · <span class="warn">${esc(m.approvalStatus)}</span></summary>${table(['Field', 'Value'], Object.entries(m).filter(([k]) => !['modelId', 'name', 'version'].includes(k)).map(([k, v]) => [label(k.replace(/([A-Z])/g, ' $1')), v]))}</details>`).join('')}</div>
  <div class="grid g2" style="margin-top:16px">
    <div class="card"><h3>Active parameters — ${esc(active.version)}</h3><p class="sub">${esc(active.provenance)}</p>${table(['Parameter', { label: 'Value', num: true }], [...Object.entries(active.params.beta).map(([k, v]) => [`beta.${k}`, v]), ...Object.entries(active.params.cost).filter(([, v]) => typeof v === 'number').map(([k, v]) => [`cost.${k}`, v]), ...Object.entries(active.params.cost.support).map(([k, v]) => [`cost.support.${k}`, v]), ...Object.entries(active.params.policy).filter(([, v]) => typeof v === 'number').map(([k, v]) => [`policy.${k}`, v])], { maxHeight: 420 })}</div>
    <div class="card"><h3>Equations</h3><ul class="small mono">${Object.entries(MODEL_EQUATIONS).map(([k, v]) => `<li style="margin-bottom:6px"><b>${esc(k)}</b>: ${esc(v)}</li>`).join('')}</ul>
      <p class="tiny faint">Symbols: c cost per person, b budget, τ taste multiplier, σ price sensitivity, s data sufficiency (0–1), e surplus ratio, r renewals, w unused validity share, λ digital literacy, f activation friction, α activation tolerance, ρ reliability preference, κ congestion, π sharing preference, θ risk tolerance, ℓ loyalty, k switching cost.</p></div>
  </div>
  <div class="card" style="margin-top:16px"><h3>Agent contracts</h3>${table(['Agent', 'Version', 'Requires', 'Produces', 'Purpose'], AGENTS.map((a) => [a.id, a.version, a.requires.join(', '), a.produces.join(', '), a.purpose]))}</div>
  <div class="card" style="margin-top:16px"><h3>Product constraints</h3>${table(['Code', 'Rule'], CONSTRAINT_RULES.map((r) => [r.code, r.text]))}</div>
  <div class="card" style="margin-top:16px"><h3>Governance registry</h3>${table(['Field', 'Value'], Object.entries(GOVERNANCE_REGISTRY.system).map(([k, v]) => [label(k), v]))}
    <h4 class="small" style="margin-top:12px">Risk assessment</h4>${table(['Risk', 'Likelihood', 'Impact', 'Control'], GOVERNANCE_REGISTRY.riskAssessment.map((r) => [r.risk, r.likelihood, r.impact, r.control]))}
    <h4 class="small" style="margin-top:12px">Incident procedure</h4><ol class="small">${GOVERNANCE_REGISTRY.incidentProcedure.map((x) => `<li>${esc(x)}</li>`).join('')}</ol>
    <h4 class="small">Frameworks used as design principles (no certification claimed)</h4>${table(['Framework', 'Use'], GOVERNANCE_FRAMEWORKS.map((f) => [html(`<a href="${esc(f.url)}" rel="noopener noreferrer" target="_blank">${esc(f.title)}</a>`), f.use]))}
    <h4 class="small" style="margin-top:12px">Saudi market source registry (pointers — nothing imported)</h4>${table(['Source', 'Organisation', 'Scope', 'Evidence class', 'Retrieved'], SOURCES.map((s) => [html(`<a href="${esc(s.url)}" rel="noopener noreferrer" target="_blank">${esc(s.title)}</a>`), s.organization, s.geographicScope, s.evidenceClass, s.retrieved ? 'yes' : 'no']))}</div>`;
}

// ------------------------------------------------------------------ SETTINGS
export function viewSettings(app) {
  let bytes = 0; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith('miraya.')) bytes += (localStorage.getItem(k) || '').length * 2; } } catch { /* storage unavailable */ }
  return `${head('Settings', 'Interface, language and storage preferences.', '')}
  <div class="grid g2">
    <div class="card"><h3>Interface</h3>
      <div class="field"><label>Language / اللغة</label><div class="mode-switch" role="group"><button data-action="lang:en" aria-pressed="${app.lang === 'en'}">English</button><button data-action="lang:ar" aria-pressed="${app.lang === 'ar'}" lang="ar">العربية</button></div><div class="hint">Arabic switches navigation labels and the layout direction to RTL. Engine output text remains English in this prototype.</div></div>
      <div class="field"><label>Mode</label><div class="mode-switch" role="group"><button data-action="mode:exec" aria-pressed="${app.mode === 'exec'}">Executive</button><button data-action="mode:tech" aria-pressed="${app.mode === 'tech'}">Technical</button></div></div>
      <label class="check"><input type="checkbox" data-bind="reduced-motion" ${app.reducedMotion ? 'checked' : ''}> Reduce motion (also follows the system setting)</label></div>
    <div class="card"><h3>Storage</h3><p class="small">MIRAYA stores experiment records, parameter versions and audit logs in this browser only (≈ ${num(bytes / 1024, 1)} KB). Nothing is sent to any server.</p>
      <div class="row">${btn('clear-memory', 'Delete all stored experiments & versions…', 'btn-danger btn-sm')}</div></div>
  </div>
  <div class="card" style="margin-top:16px"><h3>About this prototype</h3><p class="small">MIRAYA AI | مرايا — Telethon 2026 · Customer Needs Analysis · Team lead: Mohammed Alasmary. Research prototype: all customers, offers, prices, costs and outcomes are synthetic or illustrative and are not validated customer behaviour.</p></div>`;
}

export const VIEWS = { overview: viewOverview, world: viewWorld, radar: viewRadar, genesis: viewGenesis, multiverse: viewMultiverse, arena: viewArena, evolution: viewEvolution, truth: viewTruth, boardroom: viewBoardroom,
  intelligence: viewIntelligence, history: viewHistory, knowledge: viewKnowledge, inspector: viewInspector, settings: viewSettings };
