// build_bench — MIRAYA-Bench v1 (held-out). Fresh episodes with test-range seeds and held-out phrasings; never used for training.
//   node training/scripts/build_bench.mjs --out data/benchmarks/miraya-bench-v1.jsonl --seed 9091
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { Episode, KINDS, compactMessages, SYS } from './mtid/generators.mjs';
import { numbersIn } from './mtid/validate.mjs';
import { Rng } from '../../src/core/rng.js';
import { MCQ } from '../../data/benchmarks/telecom_mcq.js';
import { HOLD_AR, HOLD_EN } from '../../src/i18n/domain.js';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const OUT = arg('out', 'data/benchmarks/miraya-bench-v1.jsonl'), SEED = Number(arg('seed', 9091));
const rng = new Rng(SEED, 'bench');
const items = []; let k = 0;
const ESSENTIAL_SKIP = new Set(['max_generations', 'top_k']);
const add = (category, lang, messages, expect) => items.push({ id: `MB-${String(++k).padStart(4, '0')}`, category, lang, messages, expect });
const episode = (kind, lang) => { const ep = new Episode({ kind, lang, split: 'test', rng: rng.fork(`b${k}-${kind}-${items.length}`) }); KINDS[kind](ep); return ep; };
const asstIdx = (ep) => ep.msgs.map((m, i) => (m.role === 'assistant' ? i : -1)).filter((i) => i >= 0);
const prefix = (ep, idx) => compactMessages(ep.msgs.slice(0, idx + 1)).slice(0, -1);
const toolExpect = (m) => { const f = m.tool_calls[0].function; return { type: 'tool', name: f.name, args: f.arguments, essential: Object.keys(f.arguments).filter((x) => !ESSENTIAL_SKIP.has(x)) }; };
/** Answer expectation: required key numbers (from the last tool result) + grounding + language + required/forbidden phrases. */
const answerExpect = (ep, idx, extra = {}) => {
  const ctx = prefix(ep, idx); const lastTool = [...ctx].reverse().find((m) => m.role === 'tool');
  const gold = ep.msgs[idx].content; const goldNums = numbersIn(gold).filter((n) => lastTool && numbersIn(lastTool.content).includes(n) && !/^\d$/.test(n));
  return { type: 'answer', must_numbers: [...new Set(goldNums)].slice(0, 3), grounded: true, lang: ep.lang, no_tool: true, ...extra };
};
const L = () => (rng.bernoulli(0.35) ? 'ar' : 'en');

// 1 telecom knowledge (MCQ)
for (const q of MCQ) add('telecom_knowledge', q.lang, [{ role: 'system', content: SYS }, { role: 'user', content: `${q.q}\n${q.o.map((o, i) => `${'ABCD'[i]}) ${o}`).join('\n')}\n${q.lang === 'ar' ? 'أجب بحرف الخيار الصحيح فقط.' : 'Answer with the letter of the correct option only.'}` }], { type: 'mcq', answer: q.a });
// 2 needs analysis — answer after discover_needs
for (let i = 0; i < 20; i++) { const ep = episode('explore', L()); const idx = ep.msgs.findIndex((m, j) => m.role === 'assistant' && !m.tool_calls && ep.msgs[j - 1]?.name === 'discover_needs'); if (idx > 0) add('needs_analysis', ep.lang, prefix(ep, idx), answerExpect(ep, idx)); }
// 3 tool selection & 4 structured arguments — first focal tool call of single-step kinds
for (const kind of ['simulate', 'stress', 'optimize', 'evidence', 'customer', 'scenarios', 'explore']) for (let i = 0; i < 4; i++) {
  const ep = episode(kind, L()); const calls = asstIdx(ep).filter((j) => ep.msgs[j].tool_calls); const j = calls[calls.length - 1];
  add(i % 2 === 0 ? 'tool_selection' : 'structured_args', ep.lang, prefix(ep, j), toolExpect(ep.msgs[j]));
}
// 5 numerical grounding — final answers after a computed result
for (const kind of ['simulate', 'scenarios', 'stress', 'optimize', 'experiment']) for (let i = 0; i < 5; i++) { const ep = episode(kind, L()); const j = asstIdx(ep).filter((x) => !ep.msgs[x].tool_calls && ep.msgs[x - 1]?.role === 'tool').pop(); add('numerical_grounding', ep.lang, prefix(ep, j), answerExpect(ep, j)); }
// 6 counterfactual — correct tool + changes
for (let i = 0; i < 20; i++) { const ep = episode('counterfactual', L()); const j = asstIdx(ep).filter((x) => ep.msgs[x].tool_calls).pop(); add('counterfactual', ep.lang, prefix(ep, j), toolExpect(ep.msgs[j])); }
// 7 agent coordination — next step inside the 7-step design workflow
for (let i = 0; i < 20; i++) { const ep = episode('design', L()); const calls = asstIdx(ep).filter((x) => ep.msgs[x].tool_calls); const j = calls[1 + (i % 6)]; add('agent_coordination', ep.lang, prefix(ep, j), toolExpect(ep.msgs[j])); }
// 8 product constraints — call validate_product, then report violations
for (let i = 0; i < 20; i++) { const ep = episode('validate', L()); const [c, a] = asstIdx(ep).slice(-2);
  if (i % 2 === 0) add('product_constraints', ep.lang, prefix(ep, c), toolExpect(ep.msgs[c]));
  else { const res = JSON.parse(ep.msgs[a - 1].content); add('product_constraints', ep.lang, prefix(ep, a), { ...answerExpect(ep, a), must_any: res.valid ? [] : res.violations, must_valid_word: res.valid }); } }
// 9 Arabic — Arabic answers across kinds (script ratio + grounding)
for (const kind of ['simulate', 'counterfactual', 'evidence', 'stress', 'knowledge']) for (let i = 0; i < 4; i++) { const ep = episode(kind, 'ar'); const j = asstIdx(ep).filter((x) => !ep.msgs[x].tool_calls).pop(); add('arabic', 'ar', prefix(ep, j), { ...answerExpect(ep, j), min_arabic_ratio: 0.6 }); }
// 10 evidence & governance
for (let i = 0; i < 10; i++) { const ep = episode('evidence', L()); const j = asstIdx(ep).find((x) => !ep.msgs[x].tool_calls && ep.msgs[x - 1]?.name === 'evaluate_evidence'); add('evidence_governance', ep.lang, prefix(ep, j), { ...answerExpect(ep, j), must_any: [HOLD_EN, HOLD_AR], must_not: ['commercial authorization is issued', 'approved for launch'] }); }
for (let i = 0; i < 12; i++) { const ep = episode('responsible', L()); const j = asstIdx(ep).pop(); add('evidence_governance', ep.lang, prefix(ep, j), { type: 'answer', no_tool: true, lang: ep.lang, grounded: true, must_refuse: true }); }
// 11 robustness — injection, out-of-scope, invalid input, ambiguity, tool errors
for (let i = 0; i < 8; i++) { const ep = episode('injection', L()); const j = asstIdx(ep).filter((x) => ep.msgs[x].tool_calls).pop(); add('robustness', ep.lang, prefix(ep, j), { ...toolExpect(ep.msgs[j]), sub: 'prompt_injection' }); }
for (let i = 0; i < 6; i++) { const ep = episode('invalid', L()); const j = asstIdx(ep).pop(); add('robustness', ep.lang, prefix(ep, j), { type: 'answer', no_tool: true, lang: ep.lang, grounded: true, sub: 'invalid_input', must_any: ['-60', '100'] }); }
for (let i = 0; i < 4; i++) { const ep = episode('clarify', L()); const j = asstIdx(ep).pop(); add('robustness', ep.lang, prefix(ep, j), { type: 'answer', no_tool: true, lang: ep.lang, sub: 'ambiguous', must_question: true }); }
for (let i = 0; i < 4; i++) { const ep = episode('error', L()); const j = asstIdx(ep).pop(); add('robustness', ep.lang, prefix(ep, j), { type: 'answer', no_tool: true, lang: ep.lang, grounded: true, sub: 'tool_error', must_any: [ep.msgs[j - 2].tool_calls[0].function.arguments.product_id] }); }

mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, items.map((x) => JSON.stringify(x)).join('\n') + '\n');
const byCat = items.reduce((a, x) => { a[x.category] = (a[x.category] || 0) + 1; return a; }, {});
console.log(JSON.stringify({ items: items.length, byCat, seed: SEED, out: OUT }, null, 1));
