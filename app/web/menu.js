// The menu at the left side: agents, chat, activity, usage, routines, skills and library. One panel is open at a time.
// Nothing is read and no timer runs while the panel is closed. All text goes in as plain text.
import { t, loc } from './i18n.js';
import { cfg, call, isDemo, menuData, chat } from './cfg.js';
import { h, btn, sel as pickOf, toast, tok, usd, noPrice } from './ui.js';
import { badge, orders, since, whyBad } from './hud.js';

const ICON = {
  agents: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20c0-3.6 2.8-6 6.5-6s6.5 2.4 6.5 6M16 4.4a3.5 3.5 0 0 1 0 6.3M18 14.5c2.2.8 3.5 2.8 3.5 5.5', chat: 'M4 5h16v11H10l-5 4v-4H4zM8 9.3h8M8 12.3h5',
  activity: 'M3 12h4l3-7 4 14 3-7h4', usage: 'M3 20h18M6 20v-8M12 20V5M18 20v-5', routines: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3.5 2',
  skills: 'M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6-5.3-3-5.3 3 1.2-6L3.4 9.3l6-.7z', library: 'M3 6h6l2 2.5h10V19H3z',
};
const icon = (k) => { const e = h('i', { class: 'ic' }); e.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON[k]}"/></svg>`; return e; };
const DOT = { working: 'work', idle: 'idle', paused: 'pause' }, FRESH = { activity: 0, usage: 55000, routines: 55000, skills: 55000, library: 55000 }, END = ['done', 'no', 'unsure', 'failed', 'cancelled', 'interrupted', 'late', 'lost'];
const size = (n) => (n == null ? '' : n < 1024 ? n + ' B' : n < 1048576 ? Math.round(n / 1024) + ' KB' : (n / 1048576).toFixed(1) + ' MB');

export function menu(X) {                            // X: what main.js lends (see the call there)
  const { byId, H } = X, bar = document.getElementById('menu'), pane = document.getElementById('pane'), title = h('h2'), body = h('div', { class: 'mb', tabindex: 0 });
  let open = '', seen = '', data = null, got = -1e9, run = 0, span = 'today', only = 'all', who = '';
  pane.append(h('div', { class: 'mh' }, title, btn('×', () => show(''), 'x', { 'aria-label': t('close'), title: t('close') })), body);
  for (const k of Object.keys(ICON)) { const b = btn('', () => show(open === k ? '' : k), '', { 'data-m': k, title: t('mT.' + k), 'aria-label': t('m.' + k), 'aria-pressed': 'false' }); b.append(icon(k), h('span', { text: t('m.' + k) })); bar.append(b); }
  bar.hidden = false; document.getElementById('spend').onclick = () => show(open === 'usage' ? '' : 'usage');

  const name = (id) => byId.get(id)?.m.short || t('mGone'), go = (id) => { const a = byId.get(id); if (a) X.select(a); };
  const face = (id) => { const b = btn('', () => go(id), 'who', { title: t('goTo', name(id)), 'aria-label': t('goTo', name(id)) }); b.append(H.face(id)); return b; };
  const chips = (list, now, on) => h('div', { class: 'chips' }, ...list.map(([k, n]) => btn(n, () => on(k), k === now ? 'on' : '', { 'aria-pressed': String(k === now) }))), note = (k, ...a) => h('p', { class: 'help', text: t(k, ...a) }), none = (k) => h('p', { class: 'end', text: t(k) });

  function show(k, id) {
    if (id) who = id; if (k !== open) X.move(() => { open = k; pane.hidden = !k; document.body.classList.toggle('menu-open', !!k); });
    bar.querySelectorAll('button').forEach((b) => { b.classList.toggle('on', b.dataset.m === k); b.setAttribute('aria-pressed', String(b.dataset.m === k)); }); run++; seen = ''; data = null; got = -1e9; view = null; if (!k) return X.touch();
    title.textContent = t('m.' + k); pane.setAttribute('aria-label', t('m.' + k)); body.scrollTop = 0; body.className = 'mb m-' + k; if (k === 'chat') talk(); else if (k === 'agents') draw(); else { body.replaceChildren(none('loading')); load(); } X.touch();
  }
  async function load() {
    const k = open, my = run; if (performance.now() - got < FRESH[k]) return; got = performance.now();
    try { const d = await menuData(k); if (my !== run) return; data = d; draw(); } catch (e) { if (my !== run) return; got = -1e9; if (!data) body.replaceChildren(none('mErr'), btn(t('retry'), () => load())); }
  }
  function draw() {                                  // only when something changed, and the place the user reads stays
    const s = open === 'agents' ? JSON.stringify([...byId.values()].map((a) => [a.m.id, a.m.short, a.st, a.m.wait?.at, a.m.trouble?.at, a.m === X.sel()?.m])) : JSON.stringify([data, span, only, new Date().getDate(), [...byId.values()].map((a) => a.m.short)]);
    if (s === seen) return; seen = s; const y = body.scrollTop; body.replaceChildren(...DRAW[open]().filter(Boolean)); body.scrollTop = y;
  }

  // ---------- agents, activity, usage, routines, skills, library
  const DRAW = {
    agents: () => X.data().groups.flatMap((g) => { const L = g.m.map((m) => byId.get(m.id)).filter(Boolean); return L.length ? [h('h3', {}, g.name, h('small', { text: L.length })), ...L.map((a) => { const m = a.m, b = btn('', () => go(m.id), 'it' + (X.sel() === a ? ' on' : ''), { 'data-p': m.id }); b.append(H.face(m.id), h('span', { class: 'tx' }, h('b', { text: m.short }), h('small', {}, h('i', { class: 'd ' + DOT[a.st] }), m.wait ? `${t(m.wait.kind === 'approve' ? 'askApprove' : 'askYou')} · ${t('answerIn')}` : m.trouble ? whyBad(m) : t(a.st))), m.wait ? badge(true) : m.trouble ? badge(false) : ''); if (m.wait) b.className += ' ask'; else if (m.trouble) b.className += ' bad'; return b; })] : []; }),
    activity: () => {
      const L = data.rows.filter((r) => only === 'all' || r.k === only); return [chips([['all', t('aAll')], ['hand', t('aHand')], ['done', t('aDone')], ['fail', t('aFail')]], only, (k) => { only = k; draw(); }),
        ...L.map((r) => h('div', { class: 'ev ' + r.k }, face(r.k === 'hand' ? r.from : r.agent), h('div', { class: 'tx' }, h('div', { class: 'h' }, r.k === 'hand' ? h('b', { text: `${name(r.from)} → ${name(r.to)}` }) : h('b', { text: name(r.agent) }), r.k === 'hand' ? '' : h('span', { class: 'tag2 ' + r.k, text: t(r.k === 'done' ? 'aDone1' : r.lost ? 'aLost1' : 'aFail1') }), h('time', { text: since(r.at) })), r.k === 'hand' ? orders(r, r.id) : r.job ? h('p', { text: r.job }) : ''))), !L.length && none('empty'), !data.text && note('textOff')];
    },
    usage: () => {
      const u = data[span], bars = (T, L, nm) => { const top = Math.max(1, ...L.map((x) => x.tokens)); return L.length ? [h('h3', { text: t(T) }), ...L.map((x) => h('div', { class: 'us' }, h('div', { class: 'h' }, h('b', { text: nm(x) }), h('span', { text: tok(x.tokens) }), h('span', { class: 'c' + (x.cost == null ? ' np' : ''), text: usd(x), title: x.free ? noPrice(x) : '' })), h('div', { class: 'br' }, Object.assign(h('i'), { style: `width:${Math.max(1, (x.tokens / top) * 100).toFixed(1)}%` }))))] : []; };
      return [chips([['today', t('today')], ['week', t('uWeek')], ['month', t('uMonth')]], span, (k) => { span = k; draw(); }), !u.n ? none('uNone') : h('div', { class: 'sum' }, h('div', {}, h('small', { text: t('uTok') }), h('b', { text: tok(u.tokens), title: u.tokens.toLocaleString(loc()) })), h('div', {}, h('small', { text: t('uCost') }), h('b', { text: usd(u) }))),
        u.free ? h('p', { class: 'warn', text: noPrice(u) }) : '', u.n ? h('p', { class: 'help', text: [['uIn', u.in], ['uCached', u.cached], ['uWrite', u.write], ['uOut', u.out]].map(([k, n]) => `${t(k)} ${tok(n)}`).join(' · ') }) : '', ...bars('uAgents', u.agents, (x) => (x.key ? name(x.key) : t('uGone'))), ...bars('uModels', u.models, (x) => x.key || '-'), note('uHelp')];
    },
    routines: () => {
      const st = (l) => { const k = String(l.status).toLowerCase(), ok = /succe|complete/.test(k), bad = /fail|error/.test(k); return h('span', { class: ok ? 'ok' : bad ? 'no' : '', text: `${t(ok ? 'rOk' : bad ? 'rBad' : /run|start|queue|pend/.test(k) ? 'rRun' : 'rOther')} · ${since(l.at)}` }); }, here = Intl.DateTimeFormat().resolvedOptions().timeZone;
      return [...data.rows.map((r) => h('div', { class: 'ev' + (r.on ? '' : ' dim') }, r.agent ? face(r.agent) : h('span', { class: 'pic', text: '#' }), h('div', { class: 'tx' }, h('div', { class: 'h' }, h('b', { class: 'w', text: r.name ?? t('oPriv') })), h('small', { text: `${r.agent ? name(r.agent) : t('rRoom', r.room || '-')} · ${r.plan.map(plan).filter(Boolean).join(', ') || t('rManual')}${r.zone && r.zone !== here ? ` (${r.zone})` : ''}` }), h('dl', {}, h('dt', { text: t('rNext') }), h('dd', { text: !r.on ? t('rOff') : r.next ? since(r.next) : '-' }), h('dt', { text: t('rLast') }), h('dd', {}, r.last ? st(r.last) : t('rNever')))))), !data.rows.length && none('rNone'), note('mLook')];
    },
    skills: () => [...data.rows.filter((r) => r.skills.length).map((r) => h('div', { class: 'ev' }, face(r.agent), h('div', { class: 'tx' }, h('div', { class: 'h' }, h('b', { text: name(r.agent) }), h('small', { text: t('kN', r.skills.length) })), h('div', { class: 'sk' }, ...r.skills.map((s) => h('span', { title: t('kTip', s.n, since(s.at)) }, s.name, h('small', { text: '×' + s.n }))))))), !data.rows.some((r) => r.skills.length) && none('kNone'), note('kHelp')],
    library: () => [...data.rows.map((r) => h('div', { class: 'ev' }, face(r.agent), h('div', { class: 'tx' }, h('b', { class: 'w', text: r.name }), h('small', { text: [name(r.agent), size(r.size), since(r.at)].filter(Boolean).join(' · ') })), btn(t('fOpen'), () => reveal(r.id), 'sm', { title: t('fTip') }))), !data.rows.length && none('fNone'), note('fHelp')],
  };
  function plan(p) {
    const day = (n) => new Date(Date.UTC(2024, 0, 7 + (n % 7))).toLocaleDateString(loc(), { weekday: 'long', timeZone: 'UTC' });      // 7 January 2024 was a Sunday
    if (p.kind === 'daily') return t('pDay', p.time || ''); if (p.kind === 'weekly') return t('pWeek', p.weekday == null ? '' : day(+p.weekday), p.time || ''); if (p.kind === 'interval') return t('pEvery', p.amount ?? '', t({ m: 'pMin', h: 'pHour', d: 'pDays' }[String(p.unit || '')[0]] || 'pMin')); if (p.kind === 'once') return t('pOnce', p.at ? since(p.at) : ''); return p.kind || '';
  }
  async function reveal(id) { if (isDemo()) return toast(t('fDemo')); try { await call('/api/reveal', { id }); } catch (e) { toast(t(e.message === 'gone' ? 'fGone' : 'mErr')); } }

  // ---------- chat: goes out only when the user presses Send or Enter. The talk of this session stays in memory only.
  const talks = new Map(), of = (id) => { let c = talks.get(id); if (!c) talks.set(id, (c = { log: [], draft: '', gate: '', why: '', old: null, sending: false })); return c; }; let view = null;
  const WHY = { switch: 'gSwitch', off: 'gOff', closed: 'gClosed', waits: 'gWaits', private: 'gPrivate', refused: 'gRefused', unsure: 'gUnsure', bad: 'gBad' };
  const says = (r) => { const s = t(WHY[r.state] || 'gBad'); return r.state === 'refused' && r.message ? `${s} (${r.message})` : s; };
  function talk() {
    if (!byId.has(who)) who = X.sel()?.m.id || [...byId.values()].find((a) => !a.m.wait && !a.m.private)?.m.id || [...byId.keys()][0] || ''; if (!who) return body.replaceChildren(none('empty'));
    const id = who, c = of(id), L = [...byId.values()].sort((a, b) => a.m.short.localeCompare(b.m.short)), log = h('div', { class: 'log', tabindex: 0, 'aria-live': 'polite' }), gate = h('div', { class: 'gate' }), box = h('textarea', { rows: 3, maxlength: 8000, placeholder: t('cType', name(id)), 'aria-label': t('cType', name(id)) }), send = btn(t('cSend'), () => push(id), 'pri');
    box.value = c.draft; box.oninput = () => { c.draft = box.value; keys(); }; box.onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); if (!send.disabled) push(id); } };
    view = { id, log, gate, box, send }; const f = face(id); body.replaceChildren(h('div', { class: 'to' }, f, pickOf(L.map((a) => [a.m.id, a.m.short]), id, (v) => { who = v; talk(); go(v); }, { 'aria-label': t('cTo') })), log, gate, h('div', { class: 'wr' }, box, send), h('p', { class: 'help', text: t(isDemo() ? 'cDemo' : 'cKeys') }));
    lines(true); keys(); ready(id); old(id); if (!box.disabled) box.focus({ preventScroll: true });
  }
  async function ready(id) {
    const c = of(id); if (byId.get(id)?.m.private) c.gate = 'private'; else if (!isDemo() && cfg.settings.chat !== true) c.gate = 'switch'; else { if (c.gate !== 'ready') c.gate = ''; keys(); let r; try { r = await chat({ do: 'ready', agent: id }); } catch { r = { state: 'bad' }; } c.gate = r.state; c.why = says(r); }
    if (c.gate === 'private' || c.gate === 'switch') c.why = says({ state: c.gate }); if (view?.id === id) { keys(); if (document.activeElement === document.body && c.gate === 'ready') view.box.focus({ preventScroll: true }); }
  }
  async function old(id) { const c = of(id); try { const d = await menuData('talk', id); c.old = d.rows; c.text = d.text; } catch { c.old = []; c.text = true; } if (view?.id === id) lines(true); }
  function keys() {
    if (!view) return; const c = of(view.id), g = c.gate; view.send.disabled = g !== 'ready' || c.sending || !c.draft.trim(); view.box.disabled = ['switch', 'private'].includes(g); const s = g + c.why; if (view.g === s) return; view.g = s; view.gate.hidden = g === 'ready';
    view.gate.className = 'gate ' + g; view.gate.replaceChildren(h('p', { text: g ? c.why : t('cLook1') }), g === 'closed' ? h('p', { class: 'help', text: t('gRisk') }) : '', g === 'switch' ? btn(t('gOpen'), () => X.settings('general')) : g && g !== 'private' && g !== 'ready' ? btn(t('retry'), () => { c.gate = ''; view.g = null; ready(view.id); }) : '');
  }
  function lines(down) {
    if (!view) return; const c = of(view.id), L = view.log, first = c.log[0]?.at, end = down || L.scrollTop + L.clientHeight > L.scrollHeight - 40, was = (c.old || []).filter((r) => !first || r.at < first), M = (r, st) => h('div', { class: 'msg ' + (r.me ? 'me' : 'an') }, h('p', { text: r.text }), h('small', {}, since(r.at), st ? ' · ' : '', st));
    L.replaceChildren(...(c.old && !c.text && !byId.get(view.id)?.m.private ? [note('cOldOff')] : []), ...was.map((r) => M(r)), ...(was.length && c.log.length ? [h('div', { class: 'cut', text: t('cNow') })] : []), ...c.log.map((r) => M(r, r.me ? h('span', { class: 's-' + r.st }, state(r), ['unsure', 'no'].includes(r.st) ? btn(t('cAgain'), () => push(view.id, r), 'sm') : '') : '')), !was.length && !c.log.length && c.old ? h('p', { class: 'end', text: t('cHello', name(view.id)) }) : '');
    if (end) L.scrollTop = L.scrollHeight;
  }
  const state = (r) => t('s.' + r.st) + (r.msg ? ' · ' + r.msg : ''), redo = (id) => { if (view?.id === id) { lines(); keys(); } };
  async function push(id, r) {                       // r: the same message again, with the same id, so OpenBot never gets it twice
    const c = of(id); if (c.sending || (!r && !c.draft.trim())) return; if (!r) { r = { me: true, text: c.draft.trim(), id: crypto.randomUUID(), at: new Date().toISOString() }; c.log.push(r); c.draft = ''; if (view?.id === id) view.box.value = ''; }
    c.sending = true; r.st = 'sending'; r.msg = ''; redo(id); if (view?.id === id) view.log.scrollTop = view.log.scrollHeight; let a; try { a = await chat({ do: 'send', agent: id, id: r.id, text: r.text }); } catch { a = { state: 'unsure' }; } c.sending = false; if (talks.get(id) !== c) return;
    if (a.state === 'sent') { r.st = 'sent'; r.d = a.delivery; r.miss = 0; c.gate = 'ready'; later(id, c, r); } else { r.st = a.state === 'unsure' ? 'unsure' : 'no'; r.msg = a.state === 'unsure' ? '' : says(a); if (['switch', 'off', 'closed', 'waits'].includes(a.state)) { c.gate = a.state; c.why = says(a); } } redo(id);
  }
  const later = (id, c, r) => { setTimeout(() => ask(id, c, r), document.hidden ? 10000 : r.st === 'waits' ? 5000 : 2000); };
  async function ask(id, c, r) {
    if (talks.get(id) !== c) return; let a; try { a = await chat({ do: 'check', agent: id, delivery: r.d }); } catch { a = { state: 'off' }; } if (talks.get(id) !== c) return; const was = r.st;
    if (a.state === 'completed') { r.st = 'done'; c.log.push({ me: false, text: a.answer || t('noText'), at: new Date().toISOString() }); if (view?.id !== id) toast(t('cGot', name(id)), [t('m.chat'), () => show('chat', id)]); }
    else if (['failed', 'cancelled', 'interrupted', 'late'].includes(a.state)) { r.st = a.state; r.msg = a.message || ''; } else if (['queued', 'running', 'waits'].includes(a.state)) { r.st = a.state; r.miss = 0; } else if (++r.miss > 5) r.st = 'lost';
    if (r.st !== was || a.state === 'completed') redo(id); if (!END.includes(r.st)) later(id, c, r);
  }

  return {
    show, get open() { return open; }, chat: (id) => show('chat', id), esc() { if (!open || document.body.classList.contains('placing')) return false; show(''); return true; },
    pick(a) { if (open === 'chat' && a && a.m.id !== who) { who = a.m.id; talk(); } else if (open === 'agents') draw(); },
    again() { if (open === 'chat' && view) { view.g = null; ready(view.id); } },
    live() {                                         // after each new state: hidden agents leave the chat too
      for (const id of [...talks.keys()]) if (!byId.has(id)) talks.delete(id); if (!open) return; if (open === 'chat') { if (!view || !byId.has(view.id)) talk(); return; } if (open === 'agents') return draw(); if (data) draw(); load();
    },
  };
}
