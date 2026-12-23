// What lies over the close view when the user wants it: the card with the state and the last lines of the person,
// and the music list with YouTube's official player. The card only reads. All text goes in as plain text.
// The player is not in this page: `player.rs` puts it in the place that is kept free here, and nothing of this page can lie over it.
import { t } from './i18n.js';
import { cfg, call, set, lines, isDemo } from './cfg.js';
import { el, badge, spark, since, whyBad } from './hud.js';

const W = [480, 270], LOW = [356, 200], EDGE = 16, MAX = 100, ROWS = 4, svg = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const I = { list: 'M9 18V6l11-2v12M9 18a2.500 2.500 0 1 1-5 0 2.500 2.500 0 0 1 5 0zM20 16a2.500 2.500 0 1 1-5 0 2.500 2.500 0 0 1 5 0z', card: 'M4 5h16v14H4zM8 9.500h8M8 13h8M8 16h4', play: 'M8 5.500v13l10.500-6.500z', stop: 'M6.500 6.500h11v11h-11z', next: 'M6 5.500v13l9-6.500zM18 5.500v13', back: 'M18 5.500v13L9 12zM6 5.500v13', del: 'M7 7l10 10M17 7 7 17', move: 'M12 4v16M8 8l4-4 4 4M8 16l4 4 4-4' };
const WHY = { 2: 'yt.eLink', 5: 'yt.ePlay', 100: 'yt.eGone', 101: 'yt.eEmbed', 150: 'yt.eEmbed', 153: 'yt.eId', 1000: 'yt.eNet' };
const BAD = { 'not-link': 'yt.bLink', 'not-youtube': 'yt.bSite', 'no-video': 'yt.bVideo', 'private-list': 'yt.bOwn', 'tube-room': 'yt.bRoom', 'tube-hidden': 'yt.bRoom', 'tube-off': 'yt.off', 'tube-windows': 'yt.bWin' };
// may the texts of this person be on the screen? The program already leaves them out; this is the second lock, and the only one for the demo
export const texts = (m) => (m.private ? 'private' : cfg.settings.showText === true ? 'on' : 'off');

export function side({ ui, bar, v, keep, kept }) {
  let gone = false, m = null, stamp = '', rows = null, card = kept.card !== false, asked = 0;
  const ico = (d, k, f, c = '') => { const b = el('button', c); b.type = 'button'; b.innerHTML = svg(d); b.title = t(k); b.setAttribute('aria-label', t(k)); b.onclick = f; return b; };
  // ---- the card
  const box = el('aside', 'fxcard'); box.setAttribute('aria-label', t('fx.card')); ui.append(box);
  const bCard = ico(I.card, 'fx.card', () => flip()); bCard.title += ' (H)'; bar.insertBefore(bCard, bar.lastChild);
  function flip(on = !card) { card = on; keep({ card }); draw(); }
  const STATE = { ask: 'fx.sAsk', bad: 'fx.sBad', working: 'working', idle: 'idle' };
  function draw() {
    if (gone) return; box.hidden = !card || !m; bCard.setAttribute('aria-pressed', String(card)); if (!m || !card) return;
    const st = m.wait ? 'ask' : m.trouble ? 'bad' : m.status === 'working' ? 'working' : 'idle', how = texts(m), all = how === 'on' && rows ? rows : [], last = all.find((r) => r.k === 'hand' && r.to === m.id), now = how === 'on' && st === 'working' ? m.now?.job || m.now?.text || '' : '', job = now || last?.work || '', L = all.filter((r) => now || r !== last).slice(0, ROWS);
    const k = JSON.stringify([m.id, m.short, m.title, st, m.wait, m.trouble, how, job, rows ? L.map((r) => r.id) : 0, new Date().getDate()]); if (k === stamp) return; stamp = k;
    const head = el('div', 'st ' + st), more = st === 'ask' ? [t(m.wait.kind === 'approve' ? 'askApprove' : 'askYou'), t('since', since(m.wait.at))] : st === 'bad' ? [whyBad(m), t('since', since(m.trouble.at))] : [];
    head.append(st === 'ask' || st === 'bad' ? badge(st === 'ask') : st === 'working' ? spark() : el('i', 'dot'), el('span', '', t(STATE[st]))); const out = [el('h2', '', m.short), m.title && el('p', 'role', m.title), head]; if (more.length) out.push(el('p', 'why', more.join(' · ')));
    if (job) { const p = el('div', 'job'); p.append(el('b', '', t(st === 'working' ? 'fx.job' : 'fx.was')), el('p', '', job)); out.push(p); }
    if (how !== 'on') out.push(el('p', 'note', t(how === 'private' ? 'oPriv' : 'fx.noText'))); else if (!rows) out.push(el('p', 'note', t('loading'))); else if (!L.length && !job) out.push(el('p', 'note', t('fx.noLines')));
    else if (L.length) { const u = el('ul'); for (const r of L) { const li = el('li'); li.append(el('time', '', since(r.at)), el('p', '', r.k === 'line' ? r.text : `${t(r.to === m.id ? 'fx.got' : 'fx.gave')} ${r.work || t('noText')}`)); u.append(li); } out.push(u); }
    box.replaceChildren(...out.filter(Boolean));
  }
  async function info(x) {                              // from every look at the data: a new person object, then the newest lines
    m = x; if (texts(m) !== 'on') rows = null; draw(); if (texts(m) !== 'on' || !card) return; const me = ++asked;
    try { const d = await lines(m.id); if (gone || me !== asked || texts(m) !== 'on') return; rows = d.rows.filter((r) => (r.k === 'line' && r.agent === m.id) || (r.k === 'hand' && r.src !== 'private' && r.src !== 'off' && r.work && (r.to === m.id || r.from === m.id))); } catch { rows = rows || []; } draw();
  }

  // ---- the music list
  const list = () => (Array.isArray(cfg.settings.tube) ? cfg.settings.tube.filter((x) => x && typeof x === 'object' && (typeof x.v === 'string' || typeof x.l === 'string')).slice(0, MAX) : []), save = (tube) => set({ tube });
  const pan = el('section', 'fxlist'), hole = el('div', 'fxtube'); pan.hidden = hole.hidden = true; pan.setAttribute('aria-label', t('yt.t')); hole.append(el('span', '', t('yt.load'))); ui.append(hole, pan);
  const bList = ico(I.list, 'yt.t', () => open()); bar.insertBefore(bList, bar.children[2]); let on = false, at = 0, st = 0, said = '', wrong = false, low = kept.tube !== 'top', busy = false;
  const say = (x, bad = false) => { said = x; wrong = bad; paint(); }, name = (x) => (typeof x.n === 'string' && x.n) || t(x.l ? 'yt.list' : 'yt.one') + ' · ' + (x.v || x.l).slice(0, 13);
  function open(yes = pan.hidden) { pan.hidden = !yes; ui.classList.toggle('list', yes); bList.setAttribute('aria-pressed', String(yes)); v.pin = yes; v.show(); paint(); }
  function room() {                                     // where the player lies: 480 x 270 when the window has the room, never under 356 x 200
    const w = ui.clientWidth, h = ui.clientHeight, k = Math.max(LOW[0], Math.min(W[0], Math.round(w * 0.3))), H = Math.round((k * W[1]) / W[0]); hole.style.cssText = `width:${k}px;height:${H}px;left:${EDGE}px;top:${low ? h - H - EDGE : EDGE}px`; return { x: EDGE, y: low ? h - H - EDGE : EDGE, w: k, h: H };
  }
  const go = (o) => call('/api/tube', o), vol = () => ({ vol: v.vol, mute: !v.sound });
  async function play(i = at) {
    const L = list(); if (!L.length || busy) return; busy = true; at = Math.min(i, L.length - 1); on = true; st = 3; hole.hidden = false; (v.held = true, v.snd?.hold(true)); say(t('yt.load'));
    try { await go({ do: 'open', list: L, i: at, at: room(), ...vol() }); if (gone) go({ do: 'stop' }).catch(() => {}); } catch (e) { end(); say(t(BAD[e.message] || 'yt.ePlay'), true); } busy = false;
  }
  function end() { on = false; st = 0; hole.hidden = true; (v.held = false, v.snd?.hold(false)); }
  async function stop(x = '') { end(); say(x); await go({ do: 'stop' }).catch(() => {}); }
  async function skip(by) { const L = list(); if (!L.length) return; if (!on) return play((at + by + L.length) % L.length); await go({ do: by > 0 ? 'next' : 'back' }).then((r) => { if (!r.on) stop(); }).catch(() => {}); }
  function news(x) {                                    // four numbers from the player
    if (!on) return; const d = x.i !== at; st = x.s; at = Math.min(x.i, Math.max(0, list().length - 1)); const why = x.e ? t(WHY[x.e] || 'yt.ePlay') : '';
    if (x.s === 0) { stop(why); wrong = true; paint(); if (pan.hidden) open(true); return; } say(x.s === 1 ? '' : why || t(x.s === 2 ? 'yt.wait' : 'yt.load'), !!why && x.s !== 1); if (d) paint();
  }
  function away() { if (on) { end(); say(t('yt.away')); } }     // the window was minimised: the program has already thrown the player away
  async function add(raw, title) {
    const L = list(), parts = raw.split(/[\s,]+/).filter(Boolean); if (!parts.length) return false; if (L.length + parts.length > MAX) { say(t('yt.many', MAX), true); return false; } const bad = [];
    for (const p of parts) try { const r = await call('/api/link', { link: p }); if (!L.some((x) => (x.v || null) === r.v && (x.l || null) === r.l)) L.push({ v: r.v, l: r.l, ...(title && parts.length === 1 ? { n: title.slice(0, 80) } : {}) }); } catch (e) { bad.push(e.message); }
    try { await save(L); } catch { bad.push('save'); } say(bad.length ? t(BAD[bad[0]] || 'yt.bLink') + (parts.length > 1 ? ` (${bad.length}/${parts.length})` : '') : t(on ? 'yt.later' : 'yt.added'), bad.length > 0); return !bad.length;
  }
  async function drop(i) { const L = list(); L.splice(i, 1); await save(L).catch(() => {}); if (on) { if (!L.length || i === at) await stop(); else { if (i < at) at--; say(t('yt.later')); } } else { at = Math.min(at, Math.max(0, L.length - 1)); say(''); } }
  const link = (what, k) => { const b = el('button', 'lnk', t(k)); b.type = 'button'; b.onclick = () => call('/api/web', { what }).catch(() => {}); return b; };
  const form = el('form'), inp = el('input'), ttl = el('input'), addB = el('button', 'pri', t('yt.add')), ul = el('ol'), msg = el('p', 'msg'), ctl = el('div', 'ctl'), foot = el('p', 'foot'), gate = el('div', 'gate'); inp.placeholder = t('yt.paste'); ttl.placeholder = t('yt.name'); inp.setAttribute('aria-label', t('yt.paste')); ttl.setAttribute('aria-label', t('yt.name')); inp.maxLength = 8000; ttl.maxLength = 80; inp.spellcheck = ttl.spellcheck = false; form.append(inp, ttl, addB); msg.setAttribute('role', 'status');
  form.onsubmit = async (e) => { e.preventDefault(); if (await add(inp.value, ttl.value.trim())) inp.value = ttl.value = ''; inp.focus(); };
  const bPlay = ico(I.play, 'yt.play', () => play()), bStop = ico(I.stop, 'yt.stop', () => stop()), bBack = ico(I.back, 'yt.back', () => skip(-1)), bNext = ico(I.next, 'yt.next', () => skip(1)), bMove = ico(I.move, 'yt.move', () => { low = !low; keep({ tube: low ? 'low' : 'top' }); size(); }); ctl.append(bPlay, bStop, bBack, bNext, bMove);
  const yes = el('button', 'pri', t('yt.allow')); yes.type = 'button'; yes.onclick = () => set({ tubeOn: true }).then(() => { paint(); inp.focus(); }).catch(() => {}); gate.append(el('p', '', t('yt.off')), yes); foot.append(t('yt.foot') + ' ', link('terms', 'yt.terms'), ' · ', link('privacy', 'yt.privacy'));
  pan.append(el('h2', '', t('yt.t')), gate, form, ul, msg, ctl, foot);
  function paint() {
    if (gone) return; const L = list(), ok = cfg.settings.tubeOn === true; gate.hidden = ok; for (const e of [form, ul, ctl]) e.hidden = !ok; msg.textContent = said || (ok && !L.length ? t('yt.none') : ''); msg.hidden = !msg.textContent; msg.className = 'msg' + (wrong ? ' bad' : ''); bPlay.disabled = !L.length || on; bStop.disabled = !on; bBack.disabled = bNext.disabled = !L.length;
    ul.replaceChildren(...L.map((x, i) => { const li = el('li', on && i === at ? 'on' : ''), b = el('button', 'nm', name(x)); b.type = 'button'; b.title = name(x); b.onclick = () => play(i); li.append(b, ico(I.del, 'yt.del', () => drop(i), 'x')); return li; }));
  }
  function size() { const at = room(); if (on) go({ do: 'move', at }).then((r) => { if (!r.on) stop(t('yt.bRoom')); }).catch(() => {}); }
  addEventListener('resize', size); room(); paint(); draw();
  return { info, news, away, flip, get open() { return !pan.hidden; }, shut: () => open(false), vol: () => { if (on) go({ do: 'vol', ...vol() }).catch(() => {}); }, free() { if (gone) return; gone = true; removeEventListener('resize', size); (v.held = false, v.snd?.hold(false)); go({ do: 'stop' }).catch(() => {}); } };
}
