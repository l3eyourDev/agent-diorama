// Portrait bar and side panel: who works now, what they said, and the history. All text goes in as plain text, never as HTML.
import { t, loc } from './i18n.js';
import { lines, cfg, isDemo } from './cfg.js';
const $ = (id) => document.getElementById(id);
export const el = (t, k, x) => { const e = document.createElement(t); if (k) e.className = k; if (x !== undefined) e.textContent = x; return e; };
export const spark = () => { const s = el('i', 'spk'); s.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 3.5c.7 4.6 2.4 6.3 7 7-4.6.7-6.3 2.4-7 7-.7-4.6-2.4-6.3-7-7 4.6-.7 6.3-2.4 7-7z"/><path d="M18.5 14.5c.3 2 1 2.7 3 3-2 .3-2.7 1-3 3-.3-2-1-2.7-3-3 2-.3 2.7-1 3-3z"/></svg>'; return s; };
// a raised hand, or a warning sign
export const badge = (ask) => { const s = el('i', 'bdg'); s.innerHTML = ask ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 12V6.2a1.4 1.4 0 0 1 2.8 0V4.4a1.4 1.4 0 0 1 2.8 0v.9a1.4 1.4 0 0 1 2.8 0v2a1.4 1.4 0 0 1 2.8 0V15c0 4-2.6 6.6-6.2 6.6-3 0-4.600-1.500-5.900-3.900l-2.700-5c-.8-1.600 1.300-2.700 2.300-1.400z"/></svg>' : '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill-rule="evenodd" d="M12 2.800c.7 0 1.300.35 1.650.95l8.100 14.500c.7 1.250-.2 2.750-1.650 2.750H3.900c-1.450 0-2.350-1.500-1.650-2.750l8.100-14.500c.35-.6.95-.95 1.650-.95zM10.900 8.500l.3 6h1.600l.3-6zM12 16a1.150 1.150 0 1 0 0 2.300 1.150 1.150 0 0 0 0-2.300z"/></svg>'; return s; };
export const since = (at) => { const x = day(at); return (x === t('today') ? '' : x + ' ') + clock(at); }, whyBad = (m) => t({ limit: 'tLimit', error: 'tError' }[m.trouble.kind] || 'tFailed');
// ---- the two texts of a handoff: what was given, and the command that started it. Two lines each, a click opens all.
const OPEN = new Set(), FROM = { routine: 'oRoutine', mate: 'oMate', gone: 'oGone', file: 'oFile', none: 'oNone' };
export function orders(h, id) {
  if (!h?.src || h.src === 'off') return ''; if (h.src === 'private') return el('div', 'ord none', t('oPriv'));
  const b = el('button', 'ord'), more = el('i', 'more'), row = (k, x, dim) => { const s = el('span', dim ? 'dim' : ''); s.append(el('b', '', k + ' '), x); return s; };
  const set = () => { const on = OPEN.has(id); b.classList.toggle('open', on); b.setAttribute('aria-expanded', on); more.textContent = on ? t('less') : t('more'); };
  b.append(row(t('oWork'), h.work || t('noText'), !h.work), row(h.src === 'user' ? (h.via ? t('oVia') : t('oAsk')) : t('oFrom'), h.src === 'user' && h.ask ? h.ask : t(h.src === 'user' ? 'noText' : FROM[h.src] || 'oNone'), h.src !== 'user' || !h.ask)); if ((h.work || '').length > 55 || (h.ask || '').length > 45) b.append(more);
  b.onclick = () => { OPEN.has(id) ? OPEN.delete(id) : OPEN.add(id); set(); }; set(); return b;
}
const RANK = { working: 0, paused: 1, idle: 2 };
const day = (d) => { const a = new Date(d); a.setHours(0, 0, 0, 0); const b = new Date(); b.setHours(0, 0, 0, 0); const n = Math.round((b - a) / 864e5); return n === 0 ? t('today') : n === 1 ? t('yest') : a.toLocaleDateString(loc(), { day: 'numeric', month: 'short', year: 'numeric' }); };
const clock = (d) => new Date(d).toLocaleTimeString(loc(), { hour: '2-digit', minute: '2-digit' });

export function hud({ people, byId, select, watch, sel, following, floorName, back }) {
  const pics = new Map(), cells = new Map(); let tab = 'team', only = false, order = '';
  const list = () => [...people.values()], first = (a) => (a.m.wait ? -2 : a.m.trouble ? -1 : RANK[a.st]);
  // ---- how many wait for the user or have a problem: a click goes to the next one, the oldest first
  const NEED = [['cWait', 'wait', 'nAsk'], ['cBad', 'trouble', 'nBad']], who4 = (k) => list().filter((a) => a.m[k]).sort((a, b) => (a.m[k].at < b.m[k].at ? -1 : 1));
  for (const [id, k] of NEED) $(id).firstElementChild.replaceWith(badge(k === 'wait'));
  for (const [id, k] of NEED) $(id).onclick = () => { const L = who4(k); if (L.length) select(L[(L.indexOf(sel()) + 1) % L.length]); };
  function need() { for (const [id, k, x] of NEED) { const L = who4(k), b = $(id); b.hidden = !L.length; b.querySelector('b').textContent = L.length; const s = `${t(x)}: ${L.map((a) => a.m.short).join(', ')} · ${t('needTip')}`; if (b.title !== s) { b.title = s; b.setAttribute('aria-label', `${L.length} ${s}`); } } }
  const face = (id, k) => { const e = el('span', 'pic ' + (k || '')), a = byId.get(id); e.dataset.id = id; const u = pics.get(id); if (u) { const im = el('img'); im.src = u; im.alt = ''; e.append(im); } else e.textContent = a ? a.m.short.slice(0, 1) : '?'; return e; };

  // ---- portrait bar
  function bar() {
    need(); const L = list().sort((a, b) => first(a) - first(b) || a.f - b.f || a.i - b.i), n = L.filter((a) => a.st === 'working').length, box = $('faces'), seen = new Set();
    for (const a of L) { const id = a.m.id; seen.add(id); let c = cells.get(id); if (!c) { c = el('button', 'face'); c.append(face(id), spark(), badge(true), badge(false), el('span', 'nm')); c.onclick = () => select(byId.get(id)); cells.set(id, c); } const on = sel() === a, k = `face ${a.st}${on ? ' on' : ''}${a.m.wait ? ' ask' : a.m.trouble ? ' bad' : ''}`; if (c.className !== k) c.className = k; c.lastChild.textContent = a.m.short; c.title = [a.m.short, a.m.wait && t(a.m.wait.kind === 'approve' ? 'askApprove' : 'askYou'), a.m.trouble && whyBad(a.m), t(a.st), floorName(a.f)].filter(Boolean).join(' · '); c.setAttribute('aria-pressed', on); c.hidden = only && a.st !== 'working'; }
    for (const [id, c] of cells) if (!seen.has(id)) { c.remove(); cells.delete(id); }
    const o = L.map((a) => a.m.id).join(); if (o !== order) { order = o; box.append(...L.map((a) => cells.get(a.m.id))); box.scrollLeft = 0; }
    $('nWork').textContent = n; $('nAll').textContent = t('nAll', L.length); $('none').hidden = !(only && !n);
  }
  $('only').onclick = () => { only = !only; $('only').setAttribute('aria-pressed', only); $('only').classList.toggle('on', only); bar(); $('faces').scrollLeft = 0; };
  $('faces').addEventListener('wheel', (e) => { if (!e.deltaX) { $('faces').scrollLeft += e.deltaY; e.preventDefault(); } }, { passive: false });

  // ---- history lists
  const item = (r) => {
    const li = el('li', r.k), who = byId.get(r.k === 'hand' ? r.from : r.agent), b = el('button', 'who'), h = el('div', 'h'), T = el('div', 't'); b.append(face(who?.m.id)); b.title = t('goTo', who?.m.short || ''); b.onclick = () => who && select(who);
    if (r.k === 'hand') { const to = byId.get(r.to); h.append(el('b', '', who?.m.short || '-'), el('span', 'arr', t('gave')), el('b', '', to?.m.short || '-')); } else h.append(el('b', '', who?.m.short || '-'), el('span', 'job', r.job || '')); const tm = el('time', '', clock(r.at)); tm.dateTime = r.at; h.append(tm); T.append(h);
    if (r.k === 'line') { const p = el('p'); p.append(spark(), el('span', '', r.text)); T.append(p); } else T.append(orders(r, r.id)); li.append(b, T); return li;
  };
  class Feed {
    constructor(ul, agent) { this.ul = ul; this.agent = agent; this.rows = []; this.next = null; this.busy = false; ul.replaceChildren(el('li', 'end', t('loading'))); ul.scrollTop = 0; ul.onscroll = () => { if (ul.scrollTop + ul.clientHeight > ul.scrollHeight - 240) this.more(); }; this.refresh(); }
    page(before) { return lines(this.agent, before); }
    put(rows) { let last = this.last; for (const r of rows) { const d = day(r.at); if (d !== last) this.ul.append(el('li', 'day', last = d)); this.ul.append(item(r)); } this.last = last; }
    foot() { this.end?.remove(); this.end = el('li', 'end', this.next ? t('older') : !cfg.settings.showText && !isDemo() ? t('textOff') : this.rows.length ? t('first') : t('empty')); this.ul.append(this.end); }
    draw() { this.ul.replaceChildren(); this.last = null; this.put(this.rows); this.foot(); }
    async refresh() {                                // newest page again: add only what is new, keep the place the user reads
      try { const d = await this.page(); if (this.dead) return; const have = new Set(this.rows.map((r) => r.id)), add = d.rows.filter((r) => !have.has(r.id)); if (!this.rows.length || add.length === d.rows.length) { this.rows = d.rows; this.next = d.next; this.draw(); return; } if (!add.length) return; const u = this.ul, top = u.scrollTop, h = u.scrollHeight; this.rows = [...add, ...this.rows].sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : a.id < b.id ? 1 : -1)); this.draw(); u.scrollTop = top > 4 ? top + u.scrollHeight - h : 0; } catch (e) { if (!this.rows.length) this.ul.replaceChildren(el('li', 'end', t('feedErr'))); }
    }
    async more() { if (this.busy || !this.next) return; this.busy = true; try { const d = await this.page(this.next); if (this.dead) return; this.next = d.next; const have = new Set(this.rows.map((r) => r.id)), add = d.rows.filter((r) => !have.has(r.id)); this.rows.push(...add); this.end?.remove(); this.put(add); this.foot(); } catch { /* the next scroll tries again */ } finally { this.busy = false; } }
  }
  let team = null, one = null;
  const foldLab = () => { const s = document.querySelector('#tabs [data-t=x] span'); if (s) s.textContent = t($('side').classList.contains('shut') ? 'foldOpen' : 'foldS'); };
  function open(k0) {
    tab = k0; document.querySelectorAll('#tabs button').forEach((b) => { b.classList.toggle('on', b.dataset.t === k0); b.setAttribute('aria-selected', String(b.dataset.t === k0)); }); for (const [k, id] of [['who', 'tWho'], ['team', 'tTeam'], ['hand', 'tHand']]) $(id).hidden = k !== k0; $('side').classList.remove('shut'); foldLab(); if (k0 === 'team') team ? team.refresh() : (team = new Feed($('teamFeed'), ''));
  }
  document.querySelectorAll('#tabs button').forEach((b) => { b.onclick = () => { if (b.dataset.t !== 'x') return open(b.dataset.t); $('side').classList.toggle('shut'); foldLab(); }; });
  function who() {                                   // head of the panel for the selected person
    const a = sel(), T = document.querySelector('#tabs [data-t=who]'); T.hidden = !a; if (!a) return; const nm = T.querySelector('span'); if (nm) nm.textContent = a.m.short; else T.textContent = a.m.short; T.title = a.m.short; const h = $('whoHead'), f = following(a), k = [a.m.id, a.st, a.m.title, a.m.model, f, pics.has(a.m.id), a.m.now?.id, a.m.now?.text, a.m.wait?.kind, a.m.wait?.at, a.m.wait?.n, a.m.trouble?.kind, a.m.trouble?.at].join('|'); if (h.dataset.k === k) return; h.dataset.k = k;
    const x = el('div', 't'), st = el('p', 'st ' + a.st), b = el('button', 'fol', f ? t('unfollow') : t('follow')); st.append(a.st === 'working' ? spark() : el('i', 'd ' + { idle: 'idle', paused: 'pause' }[a.st]), t(a.st)); x.append(el('h3', '', a.m.short), el('p', '', a.m.title || a.m.full), st); b.onclick = () => (f ? back() : watch(a)); h.replaceChildren(face(a.m.id, 'big'), x, b, el('p', 'meta', [floorName(a.f), a.m.model].filter(Boolean).join(' · ')));
    const note = (ask, x, at, more) => { const n = el('div', 'care ' + (ask ? 'ask' : 'bad')), s = el('span', '', x); s.append(el('small', '', [t('since', since(at)), more].filter(Boolean).join(' · '))); n.append(badge(ask), s); h.append(n); };
    if (a.m.wait) note(true, t(a.m.wait.kind === 'approve' ? 'askApprove' : 'askYou') + (a.m.wait.n > 1 ? ` (${a.m.wait.n})` : ''), a.m.wait.at, t('answerIn')); if (a.m.trouble) note(false, whyBad(a.m), a.m.trouble.at);
    if (a.st === 'working') { const n = el('div', 'now'); n.append(el('b', '', a.m.now?.job ? `${t('doing')} · ${a.m.now.job}` : t('doing')), el('span', '', a.m.private ? t('oPriv') : a.m.now?.text || t('noLine'))); h.append(n); } else if (a.m.private) h.append(el('div', 'now', t('privNote')));
  }
  function pick() { const a = sel(); bar(); who(); if (one && one.agent !== a?.m.id) { one.dead = true; one = null; } if (a) { if (!one) one = new Feed($('whoFeed'), a.m.id); open('who'); cells.get(a.m.id)?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } else if (tab === 'who') open('team'); }
  return {
    pick, open, who, bar, face, pics,
    pic(id, url) { pics.set(id, url); document.querySelectorAll(`.pic[data-id="${CSS.escape(id)}"]`).forEach((e) => { const im = el('img'); im.src = url; im.alt = ''; e.replaceChildren(im); }); },
    live() { bar(); who(); if (tab === 'team') team?.refresh(); if (tab === 'who') one?.refresh(); },
  };
}
