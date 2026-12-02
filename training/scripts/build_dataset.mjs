// build_dataset — generate MTID-v1 from the real MIRAYA engine.
//   node training/scripts/build_dataset.mjs --episodes 1500 --seed 2026 --out training/datasets/mtid-v1 [--ar 0.35] [--setup-keep 0.3]
import { mkdirSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { Episode, KINDS, KIND_WEIGHTS, expandSamples, SYS } from './mtid/generators.mjs';
import { checkSample } from './mtid/validate.mjs';
import { Rng } from '../../src/core/rng.js';
import { PROMPT_VERSION } from '../../src/llm/prompt.js';
import { TOOLS_VERSION } from '../../src/tools/registry.js';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const N = Number(arg('episodes', 1500)), SEED = Number(arg('seed', 2026)), OUT = arg('out', 'training/datasets/mtid-v1');
const AR_SHARE = Number(arg('ar', 0.35)), SETUP_KEEP = Number(arg('setup-keep', 0.3));
if (!(Number.isInteger(N) && N > 0 && N <= 20000)) { console.error('--episodes must be an integer 1..20000'); process.exit(2); }
if (!(AR_SHARE >= 0 && AR_SHARE <= 1) || !(SETUP_KEEP >= 0 && SETUP_KEEP <= 1)) { console.error('--ar and --setup-keep must be in [0,1]'); process.exit(2); }
mkdirSync(OUT, { recursive: true });

const rng = new Rng(SEED, 'mtid/build');
const kinds = Object.entries(KIND_WEIGHTS);
const splitOf = (i) => { const h = parseInt(createHash('sha1').update(`ep-${SEED}-${i}`).digest('hex').slice(0, 8), 16) % 100; return h < 80 ? 'train' : h < 90 ? 'val' : 'test'; };
const splits = { train: [], val: [], test: [] };
const rejected = []; const seen = new Set();
const stats = { episodes: 0, episodeErrors: 0, byKind: {}, byLang: {}, turnTypes: {} };
const t0 = Date.now();

for (let i = 0; i < N; i++) {
  const kind = rng.weighted(kinds); const lang = rng.bernoulli(AR_SHARE) ? 'ar' : 'en'; const split = splitOf(i);
  const ep = new Episode({ kind, lang, split, rng: rng.fork(`ep${i}`) });
  try { KINDS[kind](ep); } catch (e) { stats.episodeErrors++; rejected.push({ episode: i, kind, reason: `episode error: ${e.message}` }); continue; }
  stats.episodes++;
  if (i % 100 === 0) process.stderr.write(`episode ${i}/${N} (${Math.round((Date.now() - t0) / 1000)} s)\n`);
  const userIdx = ep.msgs.map((m, k) => (m.role === 'user' ? k : -1)).filter((k) => k >= 0);
  const focusFrom = kind === 'design' || kind === 'experiment' ? userIdx[0] : userIdx[userIdx.length - 1];
  const assistantIdx = ep.msgs.map((m, k) => (m.role === 'assistant' ? k : -1)).filter((k) => k >= 0);
  expandSamples(ep).forEach((msgs, j) => {
    if (assistantIdx[j] < focusFrom && !ep.rng.bernoulli(SETUP_KEEP)) return; // down-sample repeated setup turns
    const last = msgs[msgs.length - 1]; const turnType = last.tool_calls ? 'tool_call' : 'answer';
    const sourceType = ['knowledge', 'responsible', 'clarify'].includes(kind) ? 'authored' : kind === 'official' ? 'official_source_rag' : 'synthetic_engine';
    const sample = { id: '', episode_id: `ep-${SEED}-${i}`, split, language: lang, category: kind, turn_type: turnType, source_type: sourceType, scenario: kind, model_version: '1.0', prompt_version: PROMPT_VERSION, messages: msgs };
    const errs = checkSample(sample);
    if (errs.length) { rejected.push({ episode: i, kind, lang, reason: errs.join('; ') }); return; }
    const key = createHash('sha1').update(JSON.stringify(msgs.filter((m) => m.role !== 'system'))).digest('hex');
    if (seen.has(key)) { rejected.push({ episode: i, kind, reason: 'duplicate' }); return; }
    seen.add(key); splits[split].push(sample);
    stats.byKind[kind] = (stats.byKind[kind] || 0) + 1; stats.byLang[lang] = (stats.byLang[lang] || 0) + 1; stats.turnTypes[turnType] = (stats.turnTypes[turnType] || 0) + 1;
  });
}

let n = 0;
for (const s of ['train', 'val', 'test']) splits[s].forEach((x) => { x.id = `miraya-${s}-${String(++n).padStart(6, '0')}`; });
for (const s of ['train', 'val', 'test']) writeFileSync(`${OUT}/${s}.jsonl`, splits[s].map((x) => JSON.stringify(x)).join('\n') + '\n');
const epSplit = new Map(); let leaks = 0;
for (const s of ['train', 'val', 'test']) for (const x of splits[s]) { if (epSplit.has(x.episode_id) && epSplit.get(x.episode_id) !== s) leaks++; epSplit.set(x.episode_id, s); }
writeFileSync(`${OUT}/system_prompt.txt`, SYS);
const report = { dataset: 'MTID-v1', builtAt: new Date().toISOString(), buildSeed: SEED, episodesRequested: N, prompt_version: PROMPT_VERSION, tools_version: TOOLS_VERSION, ...stats,
  samples: { train: splits.train.length, val: splits.val.length, test: splits.test.length }, rejectedCount: rejected.length,
  rejectedByReason: rejected.reduce((a, r) => { const k = r.reason.split(':')[0]; a[k] = (a[k] || 0) + 1; return a; }, {}), crossSplitEpisodeLeaks: leaks, seconds: Math.round((Date.now() - t0) / 1000) };
writeFileSync(`${OUT}/build_report.json`, JSON.stringify(report, null, 2));
writeFileSync(`${OUT}/rejected.jsonl`, rejected.map((x) => JSON.stringify(x)).join('\n') + '\n');
console.log(JSON.stringify(report, null, 2));
