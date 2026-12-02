// MTID-v1 sample validators (also used by validate_dataset). A sample failing any check is rejected.
import { TOOL_INDEX } from '../../../src/tools/registry.js';
import { validate as validateSchema } from '../../../src/tools/schema.js';
import { HOLD_AR, HOLD_EN } from '../../../src/i18n/domain.js';

const ALLOWED_CONST = new Set(['13', '400', '1000', '60', '-60', '100', '2026', '12', '02', '-12', '-02', '85', '40', '95', '11']);
export const numbersIn = (s) => (String(s).replace(/(\d),(\d{3})/g, '$1$2').match(/-?\d+(?:\.\d+)?/g) || []);

export function checkSample(sample) {
  const errs = [];
  const msgs = sample.messages;
  const last = msgs[msgs.length - 1];
  if (last.role !== 'assistant') errs.push('last message is not assistant');
  if (msgs[0].role !== 'system') errs.push('missing system prompt');
  for (const m of msgs) {
    if (m.role !== 'assistant' || !m.tool_calls) continue;
    for (const tc of m.tool_calls) {
      const t = TOOL_INDEX[tc.function.name];
      if (!t) { errs.push(`unknown tool ${tc.function.name}`); continue; }
      const e = validateSchema(t.parameters, tc.function.arguments);
      if (e.length) errs.push(`invalid args ${tc.function.name}: ${e[0]}`);
    }
  }
  if (last.role === 'assistant' && !last.tool_calls) {
    const ctx = msgs.slice(0, -1).filter((m) => m.role !== 'system').map((m) => m.content || JSON.stringify(m.tool_calls || '')).join(' \n ');
    const ctxNums = new Set(numbersIn(ctx));
    const text = last.content.replace(/^\s*\d+\.\s/gm, '');
    const ungrounded = numbersIn(text).filter((n) => !ctxNums.has(n) && !ctxNums.has(n.replace(/^-/, '')) && !ALLOWED_CONST.has(n)
      && !(Number.isInteger(Number(n)) && Number(n) >= 0 && Number(n) <= 10));
    if (ungrounded.length) errs.push(`ungrounded numbers: ${[...new Set(ungrounded)].slice(0, 5).join(', ')}`);
    if (sample.language === 'ar') {
      const ar = (last.content.match(/[؀-ۿ]/g) || []).length, lat = (last.content.match(/[A-Za-z]/g) || []).length;
      if (ar / Math.max(1, ar + lat) < 0.45) errs.push(`Arabic ratio too low ${(ar / Math.max(1, ar + lat)).toFixed(2)}`);
    }
    const lastToolIdx = msgs.map((m) => m.role).lastIndexOf('tool');
    const evidenceJustNow = lastToolIdx === msgs.length - 2 && /"decision_status"/.test(msgs[lastToolIdx].content);
    if (evidenceJustNow && !last.content.includes(HOLD_EN) && !last.content.includes(HOLD_AR)) errs.push('evidence answer without hold label');
    if (!last.content.trim()) errs.push('empty answer');
  }
  return errs;
}
