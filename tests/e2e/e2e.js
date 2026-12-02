// Browser end-to-end tests: real DOM, real worker, real browser storage (the run adds one experiment record).
import { test, assert, runAll } from '../harness.js';

const frame = document.getElementById('frame');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const W = () => frame.contentWindow, D = () => frame.contentDocument;
async function load(url) { frame.src = url; await new Promise((r) => { frame.onload = r; }); await sleep(150); }
async function until(fn, timeout = 30000, step = 100) { const t0 = Date.now(); for (;;) { const v = fn(); if (v) return v; if (Date.now() - t0 > timeout) throw new Error('timeout waiting for condition'); await sleep(step); } }
const q = (s) => D().querySelector(s), qa = (s) => [...D().querySelectorAll(s)];
const click = (s) => { const el = typeof s === 'string' ? q(s) : s; assert(el, `element not found: ${s}`); el.click(); };
const setVal = (s, v) => { const el = q(s); assert(el, `input not found ${s}`); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); };
const lab = () => W().__miraya;
const G = 'E2E';

test(G, 'Homepage loads with brand, slogans, CTA and disclaimer', async () => {
  await load('../../index.html');
  const t = D().body.innerText;
  for (const s of ['Autonomous Customer Societies', 'Discover the Unspoken. Engineer the Future.', 'Launch the Decision Lab', 'Telethon 2026', 'Mohammed Alasmary', 'HOLD FOR CUSTOMER VALIDATION', 'Research prototype']) assert(t.includes(s), `missing: ${s}`);
  assert(D().body.innerHTML.includes('اكتشف ما لم يُقَل'), 'Arabic slogan');
  assert(qa('a[href="lab/"]').length >= 1, 'lab link');
});
test(G, 'Homepage → lab navigation', async () => {
  click('a.btn-primary[href="lab/"]'); await new Promise((r) => { frame.onload = r; }); await until(() => lab());
  assert(W().location.pathname.endsWith('/lab/'));
  await load('../../lab/?preset=pilgrims#overview'); await until(() => lab());
});
test(G, 'Empty state shown before any run', async () => {
  W().location.hash = 'arena'; await sleep(150);
  assert(q('#view .empty') && q('#view').innerText.includes('has no output yet'));
  W().location.hash = 'overview'; await sleep(150);
});
test(G, 'Pilgrim preset is loaded', () => { assert.equal(q('#preset').value, 'pilgrims'); assert.equal(q('#size').value, '1000'); });
test(G, 'Invalid input is rejected with an accessible error', async () => {
  setVal('#seed', ''); click('#view [data-action="run"]'); await sleep(200);
  const err = q('#view .error-box[role=alert]'); assert(err && err.innerText.includes('Seed'), 'seed error expected');
  assert(!lab().app.running);
});
test(G, 'Simulation runs with a real loading state and completes', async () => {
  setVal('#seed', '2026'); click('#view [data-action="run"]');
  await until(() => lab().app.running, 3000, 10);
  assert(q('#top-run').disabled, 'run button disabled while running');
  await until(() => !lab().app.running && lab().app.state?.status === 'completed', 60000);
  assert(q('#status').textContent.includes('Completed'));
  assert(qa('.timeline li.done').length === 8, 'eight agents completed in timeline');
});
test(G, 'Customer inspection opens a synthetic twin with a computed explanation', async () => {
  W().location.hash = 'world'; await sleep(200);
  click(qa('.society button.tw')[5]); await sleep(150);
  const p = q('#inspector'); assert(!p.hidden && p.innerText.includes('Synthetic twin') && p.innerText.includes('Offer comparison'));
  assert(/chose "/.test(p.innerText));
  click('#inspector [data-action="close-inspector"]'); assert(q('#inspector').hidden);
});
test(G, 'Offer comparison and rejection reasons are shown', async () => {
  W().location.hash = 'multiverse'; await sleep(200);
  const t = q('#view').innerText; assert(t.includes('Offer shares: baseline vs with candidate') && t.includes('PRICE_ABOVE_BUDGET'));
});
test(G, 'Counterfactual changes outcomes with the same seed', async () => {
  setVal('#cf-price', '-20'); click('[data-action="run-cf"]');
  await until(() => lab().app.cf && !lab().app.cfRunning, 30000);
  const cf = lab().app.cf; assert(cf.delta.adoption > 0 && cf.flips.awayFromCandidate === 0);
  assert(q('#view').innerText.includes('not a validated causal effect'));
});
test(G, 'Same-seed replay reproduces identical core results', async () => {
  W().location.hash = 'overview'; await sleep(150);
  click('[data-action="replay-current"]'); await until(() => lab().app.replayResult, 60000);
  assert(lab().app.replayResult.identical === true); await sleep(100); assert(q('#view').innerText.includes('Replay reproduced identical core results'));
});
test(G, 'Stress-test view shows a computed failure matrix', async () => {
  W().location.hash = 'arena'; await sleep(200); assert(q('#view').innerText.includes('Adversarial failure matrix') && qa('#view tbody tr').length >= 10);
});
test(G, 'Optimisation view shows a Pareto frontier and history', async () => {
  W().location.hash = 'evolution'; await sleep(200); assert(qa('#view circle[data-pareto]').length >= 2); assert(q('#view').innerText.includes('Evolution history'));
  const c = q('#view circle[data-pareto]'); c.dispatchEvent(new (W().MouseEvent)('click', { bubbles: true })); await sleep(150); assert(q('#view').innerText.includes('Configuration changes vs GENESIS'));
});
test(G, 'Evidence hold is visible in TRUTH and BOARDROOM', async () => {
  for (const v of ['truth', 'boardroom']) { W().location.hash = v; await sleep(200); assert(q('#view .hold')?.innerText.includes('HOLD FOR CUSTOMER VALIDATION'), v); }
});
test(G, 'Export produces an inspectable, labeled JSON record', async () => {
  // Capture the Blob handed to the download (the page CSP intentionally blocks fetching blob: URLs).
  let captured = null, blob = null; const orig = W().HTMLAnchorElement.prototype.click, origURL = W().URL.createObjectURL;
  W().URL.createObjectURL = (b) => { blob = b; return origURL.call(W().URL, b); };
  W().HTMLAnchorElement.prototype.click = function () { captured = { href: this.href, name: this.download }; };
  try { click('[data-action="export-json"]'); } finally { W().HTMLAnchorElement.prototype.click = orig; W().URL.createObjectURL = origURL; }
  assert(captured && captured.name.endsWith('.json') && blob);
  const rec = JSON.parse(await blob.text());
  assert(rec.label.includes('SYNTHETIC') && rec.schema === 'miraya.experiment.v1' && rec.coreResultsHash && rec.finalDecisionStatus === 'HOLD FOR CUSTOMER VALIDATION');
});
test(G, 'Run history persisted and replayable from history', async () => {
  W().location.hash = 'history'; await sleep(200);
  assert(qa('#view tbody tr').length >= 1 && q('#view').innerText.includes('sealed'));
});
test(G, 'Assistant answers from engine results', async () => {
  W().location.hash = 'intelligence'; await sleep(150);
  await lab().ask('What is the largest unmet need?'); const last = lab().app.chat.at(-1);
  assert(last.role === 'bot' && last.text.includes('Largest modeled opportunity'));
});
test(G, 'Keyboard: skip link, focusable controls and accessible names', async () => {
  W().location.hash = 'overview'; await sleep(200);
  assert(q('a.skip[href="#view"]'));
  const unnamed = qa('button, input, select, a[href]').filter((el) => {
    if (el.type === 'hidden' || el.hidden || el.closest('[hidden]')) return false;
    const name = el.getAttribute('aria-label') || el.innerText?.trim() || el.title || (el.id && D().querySelector(`label[for="${el.id}"]`)) || el.closest('label') || el.placeholder || el.querySelector?.('img[alt]');
    return !name;
  });
  assert(unnamed.length === 0, `${unnamed.length} controls without an accessible name: ${unnamed.slice(0, 3).map((e) => e.outerHTML.slice(0, 80)).join(' | ')}`);
  q('#seed').focus(); assert(D().activeElement === q('#seed'));
});
test(G, 'Mobile layout: no horizontal overflow at 375 px (lab and homepage)', async () => {
  frame.style.width = '375px'; await sleep(300);
  for (const v of ['overview', 'world', 'multiverse', 'evolution', 'truth']) { W().location.hash = v; await sleep(250); const de = D().documentElement; assert(de.scrollWidth <= de.clientWidth + 2, `${v}: scrollWidth ${de.scrollWidth} > ${de.clientWidth}`); }
  await load('../../index.html'); await sleep(200); const de = D().documentElement; assert(de.scrollWidth <= de.clientWidth + 2, `home: ${de.scrollWidth} > ${de.clientWidth}`);
  frame.style.width = '1280px';
});

const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const t0 = performance.now();
const res = await runAll((r) => { document.getElementById('summary').textContent = `Running… ${r.name}`; });
document.getElementById('summary').innerHTML = `<b class="${res.failed ? 'bad' : 'ok'}">${res.passed} passed, ${res.failed} failed</b> in ${Math.round(performance.now() - t0)} ms`;
document.getElementById('out').innerHTML = `<div class="table-wrap"><table><thead><tr><th>Test</th><th>Result</th><th class="num">ms</th></tr></thead><tbody>${res.results.map((r) => `<tr><td>${esc(r.name)}${r.error ? `<div class="bad tiny">${esc(r.error)}</div>` : ''}</td><td class="${r.status === 'passed' ? 'ok' : 'bad'}">${r.status}</td><td class="num">${r.ms}</td></tr>`).join('')}</tbody></table></div>`;
window.__E2E_RESULTS__ = { ...res, userAgent: navigator.userAgent };
