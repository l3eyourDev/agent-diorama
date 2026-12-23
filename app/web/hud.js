// Portrait bar and side panel: who works now, what they said, and the history. All text goes in as plain text, never as HTML.
import { t, loc } from './i18n.js';
import { lines, cfg, isDemo } from './cfg.js';
const $ = (id) => document.getElementById(id);
export const el = (t, k, x) => { const e = document.createElement(t); if (k) e.className = k; if (x !== undefined) e.textContent = x; return e; };
export const spark = () => { const s = el('i', 'spk'); s.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 3.5c.7 4.6 2.4 6.3 7 7-4.6.7-6.3 2.4-7 7-.7-4.6-2.4-6.3-7-7 4.6-.7 6.3-2.4 7-7z"/><path d="M18.5 14.5c.3 2 1 2.7 3 3-2 .3-2.7 1-3 3-.3-2-1-2.7-3-3 2-.3 2.7-1 3-3z"/></svg>'; return s; };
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
  const list = () => [...people.values()];
  const face = (id, k) => { const e = el('span', 'pic ' + (k || '')), a = byId.get(id); e.dataset.id = id; const u = pics.get(id); if (u) { const im = el('img'); im.src = u; im.alt = ''; e.append(im); } else e.textContent = a ? a.m.short.slice(0, 1) : '?'; return e; };

  // ---- portrait bar
  function bar() {
    const L = list().sort((a, b) => RANK[a.st] - RANK[b.st] || a.f - b.f || a.i - b.i), n = L.filter((a) => a.st === 'working').length, box = $('faces'), seen = new Set();
    for (const a of L) { const id = a.m.id; seen.add(id); let c = cells.get(id); if (!c) { c = el('button', 'face'); c.append(face(id), spark(), el('span', 'nm')); c.onclick = () => select(byId.get(id)); cells.set(id, c); } const on = sel() === a, k = `face ${a.st}${on ? ' on' : ''}`; if (c.className !== k) c.className = k; c.lastChild.textContent = a.m.short; c.title = `${a.m.short} · ${t(a.st)} · ${floorName(a.f)}`; c.setAttribute('aria-pressed', on); c.hidden = only && a.st !== 'working'; }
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
  function open(k0) {
    tab = k0; document.querySelectorAll('#tabs button').forEach((b) => { b.classList.toggle('on', b.dataset.t === k0); b.setAttribute('aria-selected', b.dataset.t === k0); }); for (const [k, id] of [['who', 'tWho'], ['team', 'tTeam'], ['hand', 'tHand']]) $(id).hidden = k !== k0; $('side').classList.remove('shut'); if (k0 === 'team') team ? team.refresh() : (team = new Feed($('teamFeed'), ''));
  }
  document.querySelectorAll('#tabs button').forEach((b) => { b.onclick = () => (b.dataset.t === 'x' ? $('side').classList.toggle('shut') : open(b.dataset.t)); });
  function who() {                                   // head of the panel for the selected person
    const a = sel(), T = document.querySelector('#tabs [data-t=who]'); T.hidden = !a; if (!a) return; T.textContent = a.m.short; const h = $('whoHead'), f = following(a), k = [a.m.id, a.st, a.m.title, a.m.model, f, pics.has(a.m.id), a.m.now?.id, a.m.now?.text].join('|'); if (h.dataset.k === k) return; h.dataset.k = k;
    const x = el('div', 't'), st = el('p', 'st ' + a.st), b = el('button', 'fol', f ? t('unfollow') : t('follow')); st.append(a.st === 'working' ? spark() : el('i', 'd ' + { idle: 'idle', paused: 'pause' }[a.st]), t(a.st)); x.append(el('h3', '', a.m.short), el('p', '', a.m.title || a.m.full), st); b.onclick = () => (f ? back() : watch(a)); h.replaceChildren(face(a.m.id, 'big'), x, b, el('p', 'meta', [floorName(a.f), a.m.model].filter(Boolean).join(' · ')));
    if (a.st === 'working') { const n = el('div', 'now'); n.append(el('b', '', a.m.now?.job ? `${t('doing')} · ${a.m.now.job}` : t('doing')), el('span', '', a.m.private ? t('oPriv') : a.m.now?.text || t('noLine'))); h.append(n); } else if (a.m.private) h.append(el('div', 'now', t('privNote')));
  }
  function pick() { const a = sel(); bar(); who(); if (one && one.agent !== a?.m.id) { one.dead = true; one = null; } if (a) { if (!one) one = new Feed($('whoFeed'), a.m.id); open('who'); cells.get(a.m.id)?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } else if (tab === 'who') open('team'); }
  return {
    pick, open, who, bar, face, pics,
    pic(id, url) { pics.set(id, url); document.querySelectorAll(`.pic[data-id="${CSS.escape(id)}"]`).forEach((e) => { const im = el('img'); im.src = url; im.alt = ''; e.replaceChildren(im); }); },
    live() { bar(); who(); if (tab === 'team') team?.refresh(); if (tab === 'who') one?.refresh(); },
  };
}
