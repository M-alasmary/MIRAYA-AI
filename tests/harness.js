// Minimal dependency-free test harness (works in browsers and in Node ≥ 18 via tests/run-node.mjs).
export const registry = [];
export function test(group, name, fn) { registry.push({ group, name, fn }); }
export function assert(cond, msg = 'assertion failed') { if (!cond) throw new Error(msg); }
assert.equal = (a, b, msg = '') => { if (a !== b) throw new Error(`${msg} expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`); };
assert.deepEqual = (a, b, msg = '') => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${msg} values differ`); };
assert.close = (a, b, eps = 1e-9, msg = '') => { if (!(Math.abs(a - b) <= eps)) throw new Error(`${msg} expected ${b} ± ${eps}, got ${a}`); };
assert.throws = (fn, re, msg = '') => { let threw = false; try { fn(); } catch (e) { threw = true; if (re && !re.test(e.message)) throw new Error(`${msg} wrong error: ${e.message}`); } if (!threw) throw new Error(`${msg} expected an error`); };
export async function runAll(onResult = () => {}) {
  const results = [];
  for (const t of registry) {
    const t0 = (globalThis.performance || Date).now();
    let status = 'passed', error = null;
    try { await t.fn(); } catch (e) { status = 'failed'; error = e && e.message ? e.message : String(e); }
    const r = { group: t.group, name: t.name, status, error, ms: Math.round((globalThis.performance || Date).now() - t0) };
    results.push(r); onResult(r);
  }
  return { results, passed: results.filter((r) => r.status === 'passed').length, failed: results.filter((r) => r.status === 'failed').length };
}
