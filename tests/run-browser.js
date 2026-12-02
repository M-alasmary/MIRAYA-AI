import { runAll } from './harness.js';
import './unit/core.test.js';
import './unit/behavior.test.js';
import './integration/pipeline.test.js';

const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const t0 = performance.now();
const rows = [];
const res = await runAll((r) => { rows.push(r); document.getElementById('summary').textContent = `Running… ${rows.length} done`; });
const ms = Math.round(performance.now() - t0);
document.getElementById('summary').innerHTML = `<b class="${res.failed ? 'bad' : 'ok'}">${res.passed} passed, ${res.failed} failed</b> of ${res.results.length} tests in ${ms} ms · ${esc(navigator.userAgent)}`;
document.getElementById('out').innerHTML = `<div class="table-wrap"><table><thead><tr><th>Suite</th><th>Test</th><th>Result</th><th class="num">ms</th></tr></thead><tbody>${res.results.map((r) => `<tr><td>${esc(r.group)}</td><td>${esc(r.name)}${r.error ? `<div class="bad tiny">${esc(r.error)}</div>` : ''}</td><td class="${r.status === 'passed' ? 'ok' : 'bad'}">${r.status}</td><td class="num">${r.ms}</td></tr>`).join('')}</tbody></table></div>`;
window.__TEST_RESULTS__ = { ...res, ms, userAgent: navigator.userAgent, finishedAt: new Date().toISOString() };
