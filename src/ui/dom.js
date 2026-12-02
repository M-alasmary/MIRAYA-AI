// Safe rendering helpers. All dynamic values pass through esc() before entering markup.
export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const pct = (x, d = 1) => (x == null || Number.isNaN(x) ? '—' : `${(x * 100).toFixed(d)}%`);
export const pp = (x, d = 1) => (x == null ? '—' : `${x >= 0 ? '+' : ''}${(x * 100).toFixed(d)} pp`);
export const num = (x, d = 0) => (x == null || Number.isNaN(x) ? '—' : Number(x).toLocaleString('en-US', { maximumFractionDigits: d, minimumFractionDigits: d }));
export const sar = (x, d = 0) => (x == null ? '—' : `${num(x, d)} SAR`);
export const signed = (x, d = 0) => (x == null ? '—' : `${x >= 0 ? '+' : ''}${num(x, d)}`);
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export function table(headers, rows, opts = {}) {
  const th = headers.map((h) => `<th scope="col" class="${h.num ? 'num' : ''}">${esc(h.label ?? h)}</th>`).join('');
  const body = rows.map((r) => `<tr>${r.map((c, i) => `<td class="${headers[i]?.num ? 'num' : ''} ${c?.cls || ''}">${c?.html ?? esc(c?.text ?? c)}</td>`).join('')}</tr>`).join('');
  return `<div class="table-wrap"${opts.maxHeight ? ` style="max-height:${opts.maxHeight}px"` : ''}><table${opts.caption ? ` aria-label="${esc(opts.caption)}"` : ''}><thead><tr>${th}</tr></thead><tbody>${body || `<tr><td colspan="${headers.length}" class="muted">No rows.</td></tr>`}</tbody></table></div>`;
}
export const html = (s) => ({ html: s });
export function empty(title, text, action = '') { return `<div class="empty"><h3>${esc(title)}</h3><p>${esc(text)}</p>${action}</div>`; }
export function kpi(label, value, detail = '') { return `<div class="card kpi"><span class="l">${esc(label)}</span><span class="v">${esc(value)}</span>${detail ? `<span class="d">${esc(detail)}</span>` : ''}</div>`; }
export function hbars(items, { max, fmt = (v) => pct(v), color = 'var(--teal)' } = {}) {
  const m = max ?? Math.max(1e-9, ...items.map((i) => i.value));
  return items.map((i) => `<div class="hbar"><span class="lab" title="${esc(i.label)}">${esc(i.label)}</span><span class="track"><span class="fill" style="width:${Math.max(0, Math.min(100, (i.value / m) * 100)).toFixed(1)}%;background:${i.color || color}"></span></span><span class="val">${esc(fmt(i.value))}</span></div>`).join('');
}
export function toast(msg, ms = 3500) {
  const t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); t.textContent = msg; document.body.appendChild(t);
  setTimeout(() => t.remove(), ms);
}
export function download(filename, content, type = 'application/json') {
  const blob = new Blob([content], { type }); const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
export const label = (s) => String(s).replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
