// Small building blocks for the settings and the editor. Text always goes in as plain text.
import { t, loc } from './i18n.js';
export const h = (tag, o = {}, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(o)) { if (k === 'class') e.className = v; else if (k === 'text') e.textContent = v; else if (k.startsWith('on')) e[k] = v; else if (v === true) e.setAttribute(k, ''); else if (v !== false && v != null) e.setAttribute(k, v); } e.append(...kids.filter((x) => x != null && x !== false)); return e; };
export const btn = (text, onclick, cls = '', o = {}) => h('button', { type: 'button', class: cls, text, onclick, ...o });
export const sel = (opts, v, on, o = {}) => { const e = h('select', o, ...opts.map(([k, n]) => h('option', { value: k, text: n }))); e.value = v ?? ''; e.onchange = () => on(e.value, e); return e; };
export const row = (l, ...k) => h('div', { class: 'row' }, h('span', { class: 'l', text: l }), ...k);
export const hex = (n) => '#' + (n >>> 0).toString(16).padStart(6, '0'), unhex = (s) => parseInt(s.slice(1), 16);
export const colour = (v, on, tip = t('own')) => { const e = h('input', { type: 'color', value: hex(v), title: tip, 'aria-label': tip }); e.onchange = () => on(unhex(e.value)); return e; };
export const swatches = (pal, now, on, base, none) => { const own = colour(base, on), free = !none && !(now >= 0 && now < pal.length); own.className = 'rain' + (free ? ' on' : ''); if (free) own.style.setProperty('--c', hex(base)); return h('div', { class: 'sw' }, ...pal.map((c, i) => { const b = btn('', () => on(i), i === now ? 'on' : '', { 'aria-label': `${t('colour')} ${i + 1}`, 'aria-pressed': String(i === now) }); b.style.background = hex(c); return b; }), own); };
export const range = (v, lo, hi, on, step = 0.1, unit = '') => { const s = (x) => (+x).toFixed(step < 1 ? 1 : 0) + unit, e = h('input', { type: 'range', min: lo, max: hi, step, value: v }), n = h('span', { text: s(v) }); e.oninput = () => { n.textContent = s(e.value); on(+e.value, false); }; e.onchange = () => on(+e.value, true); return [e, n]; };
let tt = 0; export function toast(x, act) { document.getElementById('toast')?.remove(); const e = h('div', { id: 'toast', role: 'status', class: act ? 'undo' : '' }, h('span', { text: x }), act ? btn(act[0], () => { e.remove(); act[1](); }) : ''); (document.querySelector('dialog[open]') || document.body).append(e); clearTimeout(tt); tt = setTimeout(() => e.remove(), act ? 7000 : 2600); }
export const fail = (e) => { console.error(e); toast(t('saveErr', e.message)); };
export const sure = (title, text) => new Promise((ok) => { const d = h('dialog', { id: 'ask', class: 'ui' }, h('b', { text: title }), h('p', { text }), h('div', { class: 'row' }, btn(t('no'), () => d.close('')), btn(t('yes'), () => d.close('y'), 'pri'))); d.onclose = () => { d.remove(); ok(d.returnValue === 'y'); }; document.body.append(d); d.showModal(); });
// ---- tokens and cost, short. The cost is what OpenBot worked out from list prices, not a bill, so it is always called an estimate.
export const tok = (n) => { for (const [d, u] of [[1e9, 'B'], [1e6, 'M'], [1e3, 'K']]) if (n >= d * 0.9995) return (n / d).toFixed(n >= d * 99.95 ? 0 : 1) + u; return String(Math.round(n || 0)); };
export const usd = (x) => (x.cost == null ? t(x.n ? 'uNoPrice' : 'uZero') : x.cost > 0 && x.cost < 0.01 ? '< $0.01' : '$' + x.cost.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
export const noPrice = (x) => t('uFree', x.free.toLocaleString(loc()), x.n.toLocaleString(loc()));
export function spend(x) {                           // the two numbers of today in the bar at the top
  const e = document.getElementById('spend'); e.hidden = !x; if (!x) return; const s = `${t('today')} ${tok(x.tokens)} ${t('uTok')} · ${x.cost == null ? usd(x) : t('uEst', usd(x))}`; if (e.textContent !== s) e.textContent = s;
  const n = [t('uTip'), x.free ? noPrice(x) : ''].filter(Boolean).join(' · '); if (e.title !== n) e.title = n;
}
// The part of the window that no panel covers: pixels in use at the left and at the right.
export function edges() { const c = document.body.classList, busy = c.contains('placing'), open = c.contains('menu-open') && !busy, shut = document.getElementById('side').classList.contains('shut'); return [open ? 444 : document.getElementById('floors').hidden ? 94 : 320, busy || (open && innerWidth <= 1100) ? 12 : c.contains('walking') ? 246 : shut ? 108 : 450]; }
// The bar at the top drops its least needed parts (c1 to c9 in style.css) until the rest fits, in any language and window width.
export function fit() {
  const e = document.getElementById('top'), go = () => { for (let i = 1; i < 10; i++) e.classList.remove('c' + i); for (let i = 1; i < 10 && e.scrollWidth > e.clientWidth; i++) e.classList.add('c' + i); };
  const o = new MutationObserver(go); o.observe(e, { subtree: true, childList: true, characterData: true, attributeFilter: ['hidden'] }); o.observe(document.body, { attributeFilter: ['class'] }); addEventListener('resize', go); go();
}
