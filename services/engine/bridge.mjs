// MIRAYA engine bridge — JSON-lines RPC over stdin/stdout. The JavaScript MIRAYA Core stays authoritative;
// the Python backend never re-implements simulation logic. One line in = one request; one line out = one response.
// Request:  {"id": 1, "method": "call"|"list_tools"|"catalog"|"reset"|"run_experiment"|"replay"|"ping", "session": "s1", "tool": "...", "args": {...}}
import readline from 'node:readline';
import { ToolSession, callTool, toolSchemas, catalogText, ENUMS, TOOLS_VERSION, TOOL_INDEX } from '../../src/tools/registry.js';
import { validate } from '../../src/tools/schema.js';
import { systemPrompt, digest, forModel, PROMPT_VERSION } from '../../src/llm/prompt.js';
import { runExperiment, replayRecord } from '../../src/orchestrator.js';
import { CORE_VERSION } from '../../src/core/model.js';

const MAX_SESSIONS = 32;
const sessions = new Map();
function session(id) {
  const key = String(id || 'default').slice(0, 64);
  if (!sessions.has(key)) {
    if (sessions.size >= MAX_SESSIONS) sessions.delete(sessions.keys().next().value); // evict oldest workspace (results are persisted by the API)
    sessions.set(key, new ToolSession());
  }
  const s = sessions.get(key); sessions.delete(key); sessions.set(key, s); return s;
}
const out = (o) => process.stdout.write(JSON.stringify(o) + '\n');
const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on('line', (line) => {
  let req; try { req = JSON.parse(line); } catch { out({ id: null, ok: false, error: { code: 'BAD_JSON', message: 'Request is not valid JSON' } }); return; }
  const t0 = Date.now();
  try {
    let res;
    switch (req.method) {
      case 'ping': res = { ok: true, result: { core: CORE_VERSION, tools: TOOLS_VERSION } }; break;
      case 'list_tools': res = { ok: true, result: { tools: toolSchemas(), enums: ENUMS } }; break;
      case 'catalog': res = { ok: true, result: { text: catalogText(), enums: ENUMS } }; break;
      case 'validate_args': { const t = TOOL_INDEX[req.tool]; res = { ok: true, result: t ? { known: true, errors: validate(t.parameters, req.args ?? {}) } : { known: false, errors: ['unknown tool'] } }; break; }
      case 'system_prompt': res = { ok: true, result: { text: systemPrompt(), version: PROMPT_VERSION } }; break;
      case 'reset': sessions.delete(String(req.session)); res = { ok: true, result: { reset: true } }; break;
      case 'call': { const r = callTool(session(req.session), req.tool, req.args ?? {}); res = r.ok ? { ...r, model_view: forModel(r.result), digest: digest(req.tool, r.result) } : r; break; }
      case 'run_experiment': { const st = runExperiment(req.args || {}); res = st.status === 'completed' ? { ok: true, result: { record: st.record, boardroom: st.boardroom, timeline: st.timeline } } : { ok: false, error: { code: st.error?.code || 'FAILED', message: st.error?.message || st.status } }; break; }
      case 'replay': { const r = replayRecord(req.args.record); res = { ok: true, result: { identical: r.identical, original_hash: r.originalHash, replay_hash: r.replayHash } }; break; }
      default: res = { ok: false, error: { code: 'UNKNOWN_METHOD', message: `Unknown method ${String(req.method).slice(0, 40)}` } };
    }
    out({ id: req.id, ms: Date.now() - t0, ...res });
  } catch (e) { out({ id: req.id, ok: false, ms: Date.now() - t0, error: { code: e.code || 'ERROR', message: e.message } }); }
});
out({ id: 0, ok: true, ready: true, core: CORE_VERSION, tools: TOOLS_VERSION });
