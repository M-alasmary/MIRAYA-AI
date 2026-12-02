// Node ≥ 18 runner for the same unit/behavioural/integration suites:  node tests/run-node.mjs
// NOTE: not executed during development (Node.js was not installed on the build machine).
import { runAll } from './harness.js';
import './unit/core.test.js';
import './unit/behavior.test.js';
import './integration/pipeline.test.js';

const res = await runAll((r) => console.log(`${r.status === 'passed' ? 'PASS' : 'FAIL'}  [${r.group}] ${r.name}${r.error ? `\n      ${r.error}` : ''}`));
console.log(`\n${res.passed} passed, ${res.failed} failed`);
process.exit(res.failed ? 1 : 0);
