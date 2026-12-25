// Direct choice in the picture: a card next to a person, a card next to a spot, "pick a spot" for a person, and undo.
import * as THREE from 'three';
import { cfg, places, setPeople, setPlaces, setMap, mapId, LOOKS, looks, lookName, woman } from './cfg.js';
import { t, pick } from './i18n.js';
import { h, btn, toast, fail, edges } from './ui.js';
import { floorOf, seatNames, str } from './maps.js';
import { CAT } from './cat.js';
import { rectOf } from './floor.js';
import { warm, trim } from './people.js';
import { ownerOf, ownerKey, stateOf, stateName } from './owners.js';

const ICON = {
  focus: 'M4 9V5a1 1 0 0 1 1-1h4M15 4h4a1 1 0 0 1 1 1v4M20 15v4a1 1 0 0 1-1 1h-4M9 20H5a1 1 0 0 1-1-1v-4M12 9.2a2.8 2.8 0 1 0 0 5.6 2.8 2.8 0 0 0 0-5.6',
  look: 'M12 3a4 4 0 0 0-4 4v1a4 4 0 0 0 8 0V7a4 4 0 0 0-4-4zM4 21c0-4.5 3.4-7 8-7s8 2.5 8 7', seat: 'M7 3v9h10V3M5 12h14v4H5zM7 16v5M17 16v5', floor: 'M4 20h16M4 15h16M4 10h16M8 5l4-3 4 3',
  chat: 'M4 5h16v11H10l-5 4v-4H4zM8 9.3h8M8 12.3h5', name: 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4', hide: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z', undo: 'M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3',
};
const icon = (k) => { const e = h('i', { class: 'ic' }); e.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON[k]}"/></svg>`; return e; };
const GREEN = new THREE.Color(0x1fbf5c), AMBER = new THREE.Color(0xf0a020), BLUE = new THREE.Color(0x2b87d8), V = new THREE.Vector3(), MAXU = 50;

export function cards(X) {                           // X: what main.js lends (see the call there)
  const { B, byId, people, H, cam, labels, crew } = X, box = h('div', { id: 'card', class: 'glass ui', role: 'dialog', hidden: true }), bar = h('div', { id: 'place', class: 'glass ui', role: 'status', hidden: true }), tip = h('div', { class: 'spot', hidden: true });
  document.body.append(box, bar); labels.append(tip); let cur = null, seen = '', soon = '', part = '', filter = 'all', whole = false, placing = '', over = null, pos = [0, 0], late = 0, chain = Promise.resolve(); const undo = [];
  const nameOf = (ty) => (CAT[ty] ? pick(CAT[ty].n) : t('cStand')), title = (f) => seatNames(map().floors[f].items, seats(f), nameOf);
  const map = () => X.map(), many = () => map().floors.length > 1, stop = (e) => e.stopPropagation(); box.addEventListener('wheel', stop, { passive: true });

  // ---------- change, save, undo
  const snap = () => JSON.stringify({ people: cfg.people, places: places() });
  const load = (s) => { const o = JSON.parse(s); cfg.people = o.people; cfg.places[mapId()] = o.places; };
  const save = (a, b) => { const p = JSON.parse(a), q = JSON.parse(b), l = []; if (JSON.stringify(p.people) !== JSON.stringify(q.people)) l.push(setPeople); if (JSON.stringify(p.places) !== JSON.stringify(q.places)) l.push(() => setPlaces()); return (chain = chain.catch(() => {}).then(async () => { for (const f of l) await f(); })); };
  const names = (s) => JSON.stringify(Object.entries(JSON.parse(s).people).map(([k, p]) => [k, p.name, p.vis]));
  // draws the new state; hidden people and names come with the next answer of the data part
  async function show(a, b, was) { await X.refresh(was, names(a) !== names(b)); clearTimeout(late); late = setTimeout(() => trim(new Set([...people.values()].map((p) => p.look)).add(soon).add(cfg.settings.me?.look)), 1500); redraw(); }
  async function change(text, fn, was) {
    const a = snap(); fn(); const b = snap(); if (a === b) return redraw(); undo.push(a); if (undo.length > MAXU) undo.shift(); const quick = names(a) === names(b); if (quick) await show(a, b, was);
    try { await save(a, b); } catch (e) { undo.splice(undo.lastIndexOf(a), 1); load(a); await show(b, a); return fail(e); }
    if (!quick) await show(a, b, was); toast(text, [t('cUndo'), back]);
  }
  async function back() { const s = undo.pop(); if (!s) return; const b = snap(); const all = JSON.parse(s).people; await Promise.all(LOOKS.filter((l) => Object.values(all).some((p) => p?.look === l)).map((l) => warm(l).catch(() => {}))); load(s); try { await save(b, s); } catch (e) { load(b); undo.push(s); return fail(e); } await show(b, s); toast(t('dBack')); }
  const tidy = (o, id) => { for (const k of Object.keys(o[id] || {})) if (!o[id][k]) delete o[id][k]; if (!Object.keys(o[id] || {}).length) delete o[id]; };
  const person = (id, q) => { cfg.people[id] = { ...cfg.people[id], ...q }; tidy(cfg.people, id); };

  // ---------- who belongs where
  const group = (id) => { const gs = X.data().groups, k = gs.findIndex((g) => g.m.some((m) => m.id === id)); return k < 0 ? null : { ...gs[k], k }; };
  const teamFloor = (id) => { const g = group(id); return g ? floorOf(map().floors, g.k, g.id, places()) : 0; };
  const manual = (id, f) => { const e = places().agents[id]; return !!e?.seat && !e.keep && (!e.floor || e.floor === map().floors[f].id); };
  function put(id, f, seat, keep) { const A = places().agents, fid = map().floors[f].id; A[id] = { floor: !keep || teamFloor(id) !== f ? fid : '', seat, keep: keep && seat ? fid : '' }; tidy(A, id); }
  // everybody else on this floor stays where they are
  function pin(f) { for (const a of people.values()) if (a.f === f && !manual(a.m.id, f) && !a.spot.own.key.startsWith('free:')) put(a.m.id, f, a.spot.own.key, true); }
  // a template can give its pieces other numbers later, so the first choice of a seat keeps a copy of this map
  function fix() { if (!cfg.maps[mapId()]) setMap(map()).catch(fail); }
  const holder = (f, key) => [...people.values()].find((a) => a.f === f && a.spot.own.key === key), rests = (f, key) => [...people.values()].find((a) => a.f === f && a.spot.rest?.key === key);
  function assign(id, f, key) {
    const a = byId.get(id); if (!a) return; const o = holder(f, key), r = rests(f, key), was = new Map(), f0 = a.f, own = a.spot.own.key, hand = manual(id, f0), nm = a.m.short; if (o === a && hand) return done(); fix();
    const text = o && o !== a ? t('dSwap', nm, o.m.short) : t('dSeat', nm);
    done(); return change(text, () => { pin(f0); if (f !== f0) pin(f); put(id, f, key); if (o && o !== a) { own.startsWith('free:') ? put(o.m.id, f0, '', true) : put(o.m.id, f0, own, !hand); if (a.spot.rest) was.set(o.m.id, a.spot.rest.key); } else if (r && r !== a && a.spot.rest) was.set(r.m.id, a.spot.rest.key); }, was);
  }
  function auto(id) { const a = byId.get(id); done(); if (a) return change(t('dSeat', a.m.short), () => { delete places().agents[id]; }); }
  function toFloor(id, f) {                          // f = -1: back to the team
    const a = byId.get(id), P = places(), g = group(id); if (!a || (!whole && (f === a.f || (f < 0 && a.f === teamFloor(id) && !P.agents[id]?.floor)))) return; if (!whole) { fix(); return change(t('dSeat', a.m.short), () => { pin(a.f); pin(f < 0 ? teamFloor(id) : f); if (f < 0 || f === teamFloor(id)) delete P.agents[id]; else P.agents[id] = { floor: map().floors[f].id }; }); }
    return change(t('dTeam', g.name), () => { for (const m of g.m) delete P.agents[m.id]; if (f >= 0) P.sections[g.id] = map().floors[f].id; });
  }
  let turn = 0; async function look(id, l) { const n = ++turn, a = byId.get(id), to = l || looks(X.data().agents, true).get(id); box.classList.add('busy'); soon = to; try { await warm(to); } catch (e) { return fail(e); } finally { if (n === turn) box.classList.remove('busy'); } if (n === turn && a) return change(t('dLook', a.m.short), () => person(id, { look: l })); }

  // ---------- pick a spot
  const ring = new THREE.InstancedMesh(new THREE.RingGeometry(0.27, 0.4, 36).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.95, depthTest: false, depthWrite: false, toneMapped: false }), 300), M = new THREE.Matrix4(); ring.count = 0; ring.visible = false; ring.frustumCulled = false; ring.renderOrder = 6; crew.add(ring); let rk = '';
  const seats = (f) => B[f]?.fl.seats || [], at = (s, f) => V.set(X.at.x + s.x, B[f].y, X.at.z + s.z);
  function rings() {
    const f = X.focus(), on = f >= 0 && !X.dress() && (placing || over || cur?.key), l = !on ? [] : placing ? seats(f) : seats(f).filter((s) => s.key === cur?.key || s.key === over?.key), k = on ? [f, placing, over?.key, cur?.key, B[f].key, l.length].join('|') : ''; if (k === rk) return; rk = k; ring.visible = !!l.length; ring.count = Math.min(300, l.length);
    l.slice(0, 300).forEach((s, i) => { const hot = s.key === over?.key || (!placing && s.key === cur?.key), z = hot ? 1.3 : 1; M.makeScale(z, 1, z).setPosition(s.x, B[f].y + 0.05, s.z); ring.setMatrixAt(i, M); ring.setColorAt(i, hot ? BLUE : holder(f, s.key) ? AMBER : GREEN); }); ring.instanceMatrix.needsUpdate = true; if (ring.instanceColor) ring.instanceColor.needsUpdate = true;
  }
  function place(id) { const a = byId.get(id); if (!a) return; close(); placing = id; bars(); X.overview(a.f); X.wake(); }
  function bars() {
    const a = byId.get(placing); bar.hidden = !a; document.body.classList.toggle('placing', !!a); if (!a) return; const f = X.focus(), low = f < 0 ? t('cPlaceF') : t('cPlaceH');
    bar.replaceChildren(H.face(placing), h('div', { class: 't' }, h('b', { text: t('cPlace', a.m.short) }), h('small', { text: low })), h('span', { class: 'key' }, h('i', { class: 'g' }), t('cFree'), h('i', { class: 'a' }), t('cTaken')), btn(t('cAutoSeat'), () => auto(placing)), btn(t('cStop'), done)); bar.dataset.f = f;
  }
  function done() { placing = ''; over = null; tip.hidden = true; bars(); X.wake(); }

  // ---------- the card
  const kind = () => (cur ? (cur.item ? 'station' : cur.key ? 'spot' : 'person') : '');
  function close() { if (!cur) return; cur = null; part = ''; held = false; box.hidden = true; box.replaceChildren(); X.wake(); }
  const head = (face, title, sub, dot) => h('div', { class: 'hd' }, face, h('div', { class: 't' }, h('h3', { text: title }), h('p', {}, dot && h('i', { class: 'd ' + dot }), sub)), undoB(), btn('×', close, 'x', { 'aria-label': t('close'), title: t('close') }));
  const undoB = () => { const b = btn('', back, 'x', { 'aria-label': t('cUndo'), title: t('cUndo') + ' (Ctrl+Z)', disabled: !undo.length }); b.append(icon('undo')); return b; };
  const act = (k, label, on, sel) => { const b = btn('', on, sel ? 'on' : '', { 'data-a': k, 'aria-expanded': String(!!sel) }); b.append(icon(k), h('span', { text: label })); return b; };
  const fname = (f) => (many() ? `${f + 1} · ${B[f].label}` : B[f].label), DOT = { working: 'work', idle: 'idle', paused: 'pause' };
  function redraw() { if (placing) bars(); if (!cur) return; const y = box.querySelector('.sc')?.scrollTop || 0; cur.item ? drawStation() : cur.key ? drawSpot() : drawPerson(); const s = box.querySelector('.sc'); if (s) s.scrollTop = y; X.wake(); }
  function drawPerson() {
    const a = byId.get(cur.id); if (!a) return close(); const go = (k) => () => { part = part === k ? '' : k; redraw(); if (part === 'name') box.querySelector('input')?.focus(); }, one = { look: looksP, floor: floorP, name: nameP, hide: hideP }[part];
    box.setAttribute('aria-label', a.m.short); box.className = 'glass ui ' + (part || 'small'); box.replaceChildren(head(H.face(cur.id, 'mid'), a.m.short, `${t(a.st)} · ${fname(a.f)}`, DOT[a.st]), h('div', { class: 'acts' }, act('focus', t('cFocus'), () => X.focusOn(cur.id)), act('chat', t('m.chat'), () => X.chat(cur.id)), act('look', t('cLook'), go('look'), part === 'look'), act('seat', t('cSeat'), () => place(cur.id)), many() && act('floor', t('cFloor'), go('floor'), part === 'floor'), act('name', t('cName'), go('name'), part === 'name'), act('hide', t('cHide'), go('hide'), part === 'hide')), one ? one(a) : ''); box.hidden = false;
  }
  function looksP(a) {
    const id = a.m.id, own = cfg.people[id]?.look || '', now = X.look(id), who = new Map(); for (const p of people.values()) if (p !== a) who.set(p.look, [...(who.get(p.look) || []), p.m]); const al = looks(X.data().agents, true).get(id);
    const tile = (l, on, name, go) => { const u = who.get(l), b = btn('', go, on ? 'on' : '', { title: u ? `${name} · ${t('cUsed', u.map((m) => m.short).join(', '))}` : name, 'aria-label': name, 'data-l': l }), im = h('img', { src: `/assets/people/${l}/thumb.webp`, alt: '', loading: 'lazy', width: 66, height: 88 }); b.append(im); if (u) b.append(H.face(u[0].id, 'mini')); return b; };
    const list = [...LOOKS].sort((p, q) => woman(q) - woman(p)).filter((l) => filter === 'all' || woman(l) === (filter === 'w')), f = (k, n) => btn(n, () => { filter = k; redraw(); }, filter === k ? 'on' : '', { 'aria-pressed': String(filter === k) });
    const first = tile(al, !own, t('cAutoLook', lookName(al)), () => look(id, '')); first.className += ' au'; first.append(h('span', { text: t('cAuto') }));
    return h('div', {}, h('div', { class: 'chips' }, f('all', t('cAll')), f('w', t('cWomen')), f('m', t('cMen'))), h('div', { class: 'sc looks' }, first, ...list.map((l) => tile(l, own === l, lookName(l), () => look(id, l)))), h('p', { class: 'help', text: lookName(now) }));
  }
  function floorP(a) {
    const id = a.m.id, g = group(id), P = places(), mine = P.agents[id]?.floor, fs = map().floors, auto = !whole && !mine, chip = (v, n) => btn(n, () => { whole = v; redraw(); }, whole === v ? 'on' : '', { 'aria-pressed': String(whole === v) });
    return h('div', {}, h('div', { class: 'chips' }, chip(false, t('cOnly', a.m.short)), g && chip(true, t('cTeam', g.name))), h('div', { class: 'sc list' }, !whole && btn(t('cWith'), () => toFloor(id, -1), auto ? 'on' : ''), ...fs.map((x, f) => btn(fname(f), () => toFloor(id, f), (whole ? teamFloor(id) === f : mine && a.f === f) ? 'on' : '', { 'data-f': f })).reverse()));
  }
  function nameP(a) {
    const id = a.m.id, e = h('input', { type: 'text', maxlength: 24, 'aria-label': t('cName'), placeholder: a.m.first || a.m.short }), first = a.m.first || a.m.short; e.value = a.m.short; const ok = (v) => { const n = str(v, 24); return change(t('dName', n || first), () => person(id, { name: n === first ? '' : n })); }; e.onkeydown = (k) => { if (k.key === 'Enter') ok(e.value); };
    return h('div', { class: 'nm' }, h('div', { class: 'rw' }, e, btn(t('cSave'), () => ok(e.value), 'pri')), cfg.people[id]?.name && btn(t('cOrig', first), () => ok('')));
  }
  function hideP(a) {
    const id = a.m.id, v = cfg.people[id]?.vis || '', b = (k, n) => btn(n, () => change(t(k === 'hidden' ? 'dHide' : 'dVis', a.m.short), () => person(id, { vis: k, label: k === 'hidden' ? a.m.full || a.m.short : '' })), v === k ? 'on' : '');
    return h('div', { class: 'list' }, b('', t('cVis')), b('private', t('cPriv')), b('hidden', t('cGone')));
  }
  function drawSpot() {
    const { f, key } = cur, s = seats(f).find((q) => q.key === key); if (!s) return close(); const o = holder(f, key), r = !o && rests(f, key), sel = X.sel(), n = title(f).get(key), L = [...people.values()].sort((a, b) => (b.f === f) - (a.f === f) || a.f - b.f || a.i - b.i), who = o || r;
    box.setAttribute('aria-label', n); box.className = 'glass ui spotc'; box.replaceChildren(head(who ? H.face(who.m.id, 'mid') : h('span', { class: 'pic mid', text: '+' }), n, who ? `${who.m.short} · ${t(o ? 'cOwn' : 'cRest')}` : t('cNobody')),
      sel && sel !== o ? h('div', { class: 'rw' }, btn(t('cHere', sel.m.short), () => { close(); assign(sel.m.id, f, key); }, 'pri')) : '', h('p', { class: 'help', text: o ? t('cWhoSwap') : t('cWho') }),
      h('div', { class: 'sc faces' }, ...L.map((a) => { const b = btn('', () => { if (a !== o || !manual(a.m.id, f)) { close(); assign(a.m.id, f, key); } }, a === o ? 'on' : '', { title: many() ? `${a.m.short} · ${fname(a.f)}` : a.m.short, 'data-p': a.m.id }); b.append(H.face(a.m.id, 'mid'), h('span', { text: a.m.short })); return b; })), o && manual(o.m.id, f) ? h('div', { class: 'rw' }, btn(t('cAutoSeat'), () => { close(); auto(o.m.id); })) : ''); box.hidden = false;
  }

  // ---------- a station: what it is for, who looks after it, what that agent does now
  const piece = () => map().floors[cur.f]?.items.find((i) => i.id === cur.item), okey = () => ownerKey(map().floors[cur.f].id, cur.item);
  const sigOf = (i) => { const o = ownerOf(i.t, okey(), X.data().agents), m = o.id && X.data().agents.find((a) => a.id === o.id); return { o, m, k: m ? [m.id, o.how, m.short, stateOf(m), m.now?.text].join() : 'none' }; };
  function setOwner(id, text) { const k = okey(); fix(); return change(text, () => { const P = places(); P.owners = { ...P.owners }; if (id === null) delete P.owners[k]; else P.owners[k] = id; }); }
  function drawStation() {
    const i = piece(); if (!i) return close(); const c = CAT[i.t], name = pick(c.n), { o, m, k } = sigOf(i); seen = k; box.setAttribute('aria-label', name); box.className = 'glass ui stationc';
    const work = m && stateOf(m) === 'work' ? (m.private ? t('secret') : m.now?.text || (X.data().text === false ? '' : t('started'))) : '', auto = ownerOf(i.t, okey(), X.data().agents, { owners: {} }).id;
    box.replaceChildren(head(m ? H.face(m.id, 'mid') : h('span', { class: 'pic mid', text: '+' }), name, m ? `${m.short} · ${stateName(m)}` : t('stNone'), m && (DOT[m.status] || 'idle')),
      h('p', { class: 'job', text: pick(c.job) }), o.how === 'auto' ? h('p', { class: 'help', text: t('stAuto') }) : '', work ? h('p', { class: 'now', text: work }) : '',
      m ? h('div', { class: 'acts' }, act('chat', t('m.chat'), () => X.chat(m.id))) : '', h('p', { class: 'help', text: t('stWho') }),
      h('div', { class: 'sc faces' }, ...X.data().agents.map((a) => { const b = btn('', () => { if (a.id !== o.id || o.how !== 'set') setOwner(a.id, t('dOwner', a.short, name)); }, a.id === o.id ? 'on' : '', { title: a.title ? `${a.short} · ${a.title}` : a.short, 'data-p': a.id }); b.append(H.face(a.id, 'mid'), h('span', { text: a.short })); return b; })),
      h('div', { class: 'rw' }, m && btn(t('stClear'), () => setOwner('', t('dOwnerOff', name)), '', { 'data-a': 'clear' }), o.how !== 'auto' && auto && places().owners?.[okey()] !== undefined && btn(t('stSuggest'), () => setOwner(null, t('dOwnerAuto', name)), '', { 'data-a': 'suggest' }))); box.hidden = false;
  }

  // ---------- place on the screen: next to the person or the spot, inside the free part of the picture
  function room() { const [x0, r] = edges(), x1 = innerWidth - (r > 12 ? r + 8 : r); return x1 - x0 < 352 ? [10, innerWidth - 10] : [x0, x1]; }
  // the card does not move while the mouse is really used on it
  let held = false, mx = 0, my = 0; box.addEventListener('pointermove', (e) => { if (mx && Math.hypot(e.screenX - mx, e.screenY - my) > 1) held = true; mx = e.screenX; my = e.screenY; }); box.addEventListener('pointerleave', () => { held = false; mx = 0; });
  // how far the picture moves to the left, so the person is not under the card
  const lean = () => { if (!cur || cur.key || cur.item) return 0; const [x0, x1] = room(); return Math.round(innerWidth / 2 - x0 - 130 - Math.max(0, (x1 - x0 - 652) / 2)); };
  const scr = (p) => { p.project(cam); return p.z < 1 ? [(p.x + 1) * innerWidth / 2, (1 - p.y) * innerHeight / 2] : null; };
  function tick() {
    if (X.dress()) { if (cur) close(); if (placing) done(); } if (placing && (!byId.has(placing) || +bar.dataset.f !== X.focus())) bars(); if (over && !seats(X.focus()).includes(over)) hover(null); rings();
    if (over && !tip.hidden) { const p = scr(at(over, X.focus()).setY(B[X.focus()].y + 1)); if (p) tip.style.transform = `translate(${p[0].toFixed(1)}px,${p[1].toFixed(1)}px) translate(-50%,-100%)`; }
    if (!cur) return; const [x0, x1] = room(); let q, gap = 60; if (cur.item) { const i = X.focus() === cur.f && piece(); if (!i) return close(); const r = rectOf(i); q = V.set(X.at.x + i.x, B[cur.f].y + r.h * 0.8, X.at.z + i.z); gap = 90; } else if (cur.key) { const s = X.focus() === cur.f && seats(cur.f).find((x) => x.key === cur.key); if (!s) return close(); q = at(s, cur.f); q.y += 0.6; } else { const a = byId.get(cur.id); if (!a || X.sel() !== a) return close(); q = a.p.root.getWorldPosition(V); q.y += a.seated ? 1.1 : 1.4; gap = Math.min(170, Math.max(46, 330 / Math.max(1, q.distanceTo(cam.position)))); if (a.ck && a.sz) gap = Math.max(gap, a.sz[2] / 2 + 14); }
    const p = scr(q); if (!p) return; const w = box.offsetWidth, hh = box.offsetHeight;
    const y0 = 122, y1 = innerHeight - 132, best = p[0] + gap + w <= x1 ? p[0] + gap : p[0] - gap - w >= x0 ? p[0] - gap - w : p[0] - x0 > x1 - p[0] ? x0 : x1 - w, x = Math.max(x0, Math.min(x1 - w, best)), y = Math.max(Math.min(y0, innerHeight - hh - 10), Math.min(y1 - Math.max(hh, cur.key || cur.item ? 420 : 530), p[1] - 60));
    if (Math.hypot(x - pos[0], y - pos[1]) > 2 && (!held || pos[1] + hh > innerHeight - 8 || pos[0] === 0)) { pos = [x, y]; box.style.transform = `translate(${Math.round(x)}px,${Math.round(y)}px)`; }
  }
  addEventListener('resize', () => { pos = [0, 0]; });

  // ---------- the spot under the mouse: the chair itself, or the desk it belongs to
  const bx = new THREE.Box3(), inv = new THREE.Matrix4(), rr = new THREE.Ray(), pl = new THREE.Plane(new THREE.Vector3(0, 1, 0)), P = new THREE.Vector3();
  function hit(ray) {
    const f = X.focus(); if (f < 0) return null; let best = null, bd = 1e9;
    if (placing) { pl.constant = -B[f].y - 0.05; if (ray.intersectPlane(pl, P)) for (const s of seats(f)) { const d = Math.hypot(X.at.x + s.x - P.x, X.at.z + s.z - P.z); if (d < 0.45 && d < bd) { bd = d; best = s; } } if (best) return best; }          // the rings are drawn over the furniture, so they win
    for (const s of seats(f)) { at(s, f); bx.min.set(V.x - 0.36, V.y, V.z - 0.36); bx.max.set(V.x + 0.36, V.y + (s.kind === 'stand' ? 0.12 : 0.95), V.z + 0.36); if (ray.intersectBox(bx, P) && P.distanceTo(cam.position) < bd) { bd = P.distanceTo(cam.position); best = s; } }
    for (const i of map().floors[f].items) { if (!CAT[i.t]?.seats) continue; const r = rectOf(i), mine = seats(f).filter((s) => s.key.startsWith(i.id + ':')); if (!mine.length) continue; inv.makeRotationY(r.ry).setPosition(X.at.x + r.x, B[f].y, X.at.z + r.z).invert(); rr.copy(ray).applyMatrix4(inv); bx.min.set(-r.hw, 0, -r.hd); bx.max.set(r.hw, r.h || 0.8, r.hd); if (!rr.intersectBox(bx, P)) continue; P.applyMatrix4(inv.invert()); const d = P.distanceTo(cam.position); if (d < bd) { bd = d; best = mine.sort((p, q) => Math.hypot(X.at.x + p.x - P.x, X.at.z + p.z - P.z) - Math.hypot(X.at.x + q.x - P.x, X.at.z + q.z - P.z))[0]; } }
    return best;
  }
  function hover(s) { if (over === s) return; over = s; if (s) { const f = X.focus(), o = holder(f, s.key), r = !o && rests(f, s.key), n = title(f).get(s.key); tip.replaceChildren(h('b', { text: n }), ' ' + (o ? o.m.short : r ? `${r.m.short} (${t('cRest')})` : t('cFree'))); } tip.hidden = !s || !!cur; }
  // true = this click is used up
  function click(ray, a) {
    const f = X.focus(); if (f < 0) return false; let s = a ? null : hit(ray);
    if (placing) { if (a) s = seats(f).find((q) => q.key === a.home?.key && a.f === f); if (s) assign(placing, f, s.key); return true; }
    if (a) return false; if (!s) { const q = X.O()?.hit(ray); if (q) { station(q.f, q.item.id); return true; } } if (s) { cur = { f, key: s.key }; part = ''; pos = [0, 0]; hover(null); drawSpot(); X.wake(); return true; } if (cur) { close(); return true; } return false;
  }
  function station(f, item) { if (placing) done(); cur = { f, item }; part = ''; pos = [0, 0]; hover(null); drawStation(); X.wake(); }
  addEventListener('keydown', (e) => { if (e.code !== 'KeyZ' || !(e.ctrlKey || e.metaKey) || e.shiftKey || X.dress() || document.querySelector('dialog[open]') || /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName) || !undo.length) return; e.preventDefault(); back(); });
  return {
    person(a) { if (placing) done(); const was = cur?.id; cur = { id: a.m.id }; if (was !== a.m.id) { part = part === 'look' ? part : ''; pos = [0, 0]; } drawPerson(); X.wake(); }, station, click, hover, hit, tick, lean, close, redraw, place, assign, back,
    esc() { if (placing) { done(); return true; } if (part) { part = ''; redraw(); return true; } if (cur) { close(); return true; } return false; },
    live() { if (cur?.item) { const i = piece(); if (!i) return close(); if (sigOf(i).k !== seen) redraw(); return; } const a = cur && !part && !cur.key && byId.get(cur.id), k = a && [a.st, a.m.short, a.f].join(); if (a && k !== seen) { seen = k; drawPerson(); } }, snap, keep(s) { if (s && s !== snap()) { undo.push(s); redraw(); } }, get placing() { return placing; }, get open() { return !!cur; }, get kind() { return kind(); }, get undo() { return undo.length; },
  };
}
