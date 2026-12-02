import { generatePopulation } from '../../src/core/population.js';
import { runMarket } from '../../src/core/simulation.js';
import { getCatalog } from '../../data/catalog.js';
import { normalizeOffer } from '../../src/core/products.js';
import { DEFAULT_PARAMS } from '../../src/core/model.js';

const sizes = [100, 500, 1000, 5000, 10000];
const rows = [];
const worker = new Worker(new URL('../../src/worker.js', import.meta.url), { type: 'module' });
let seq = 0;
const runInWorker = (config) => new Promise((resolve, reject) => {
  const id = ++seq; const stages = {};
  const onMsg = (e) => { if (e.data.id !== id) return; if (e.data.type === 'progress') { if (e.data.evt.type === 'stage-done') stages[e.data.evt.agent] = e.data.evt.durationMs; return; }
    worker.removeEventListener('message', onMsg); e.data.type === 'error' ? reject(new Error(e.data.error.message)) : resolve({ ...e.data, stages }); };
  worker.addEventListener('message', onMsg); worker.postMessage({ id, type: 'run', payload: { config, params: DEFAULT_PARAMS } });
});
const cand = normalizeOffer({ id: 'C', name: 'C', kind: 'group', priceSAR: 500, sharedPoolGB: 250, minGroupSize: 2, maxGroupSize: 8, validityDays: 30, activation: { physicalSim: true, esim: true }, languages: ['ar', 'en'], multilingualOnboarding: true, support: 'hotline' });
for (const n of sizes) {
  document.getElementById('summary').textContent = `Measuring ${n} twins…`;
  const t0 = performance.now(); const pop = generatePopulation({ preset: 'pilgrims', size: n, seed: 2026 }); const tGen = performance.now() - t0;
  const t1 = performance.now(); runMarket(pop, [...getCatalog('visitor').map(normalizeOffer), cand], 'normal', DEFAULT_PARAMS, { candidateId: 'C' }); const tSim = performance.now() - t1;
  let maxGap = 0, last = performance.now(), live = true;
  const tick = (t) => { maxGap = Math.max(maxGap, t - last); last = t; if (live) requestAnimationFrame(tick); }; requestAnimationFrame(tick);
  const t2 = performance.now(); const res = await runInWorker({ preset: 'pilgrims', size: n, seed: 2026 }); const tPipe = performance.now() - t2; live = false;
  const heap = performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null;
  rows.push({ n, generationMs: Math.round(tGen), marketRunMs: Math.round(tSim), pipelineMs: Math.round(tPipe), workerComputeMs: res.ms, stages: res.stages, maxMainThreadFrameGapMs: Math.round(maxGap), mainHeapMB: heap });
}
worker.terminate();
const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const ag = ['WORLD', 'RADAR', 'GENESIS', 'MULTIVERSE', 'ARENA', 'EVOLUTION', 'TRUTH', 'BOARDROOM'];
document.getElementById('summary').textContent = `Completed · ${navigator.userAgent} · ${navigator.hardwareConcurrency} logical cores`;
document.getElementById('out').innerHTML = `<div class="table-wrap"><table><thead><tr><th class="num">Twins</th><th class="num">Generate (ms)</th><th class="num">1 market run (ms)</th><th class="num">Full pipeline wall (ms)</th>${ag.map((a) => `<th class="num">${a}</th>`).join('')}<th class="num">Max UI frame gap (ms)</th><th class="num">Main heap (MB)</th></tr></thead><tbody>${rows.map((r) => `<tr><td class="num">${r.n}</td><td class="num">${r.generationMs}</td><td class="num">${r.marketRunMs}</td><td class="num">${r.pipelineMs}</td>${ag.map((a) => `<td class="num">${r.stages[a] ?? '—'}</td>`).join('')}<td class="num">${r.maxMainThreadFrameGapMs}</td><td class="num">${r.mainHeapMB ?? 'n/a'}</td></tr>`).join('')}</tbody></table></div><p class="tiny faint">Full pipeline = default configuration (6 scenarios × 3 replicates, NSGA-II 20 × 12 on a 500-twin subsample, TRUTH 5 cohorts ≤ 1,500 twins). Includes structured-clone transfer of results to the page.</p>`;
window.__PERF__ = { rows, userAgent: navigator.userAgent, cores: navigator.hardwareConcurrency, at: new Date().toISOString() };
