// Decorate one floor: add, move, turn, copy and delete pieces, floor and wall materials, and rooms.
// The floor is split into one group per piece while it is edited, and merged again when it is done.
import * as THREE from 'three';
import { CAT, CATS, sizeOf } from './cat.js';
import { W, D } from './building.js';
import { FY, FLOORS, RAD, compose, surfaces, baseY, rectOf, inRect, free } from './floor.js';
import { mapId, places, setMap } from './cfg.js';
import { makeMap, newId, str } from './maps.js';
import { t, pick } from './i18n.js';
import { h, btn, sel, colour, swatches, range, toast, fail, sure } from './ui.js';
import { icon, ibtn, xbtn } from './icons.js';

const MAX = 500, WALLS = ['white_plaster_02', 'beige_wall_001', 'red_brick_03', 'oak_veneer_01', 'walnut_veneer', 'weathered_plank_siding', 'exterior_wall_cladding_02'], cut = (v, lo, hi) => Math.min(hi, Math.max(lo, v)), r2 = (v) => Math.round(v * 100) / 100, V = new THREE.Vector3(), O = new THREE.Vector3(), Dr = new THREE.Vector3();
const thumbs = new Map(); let open = null, shut = false; try { shut = localStorage.getItem('shelf') === '1'; } catch { /* storage is off */ }

export async function editor(api, first) {
  if (open) return; const { el, ctl } = api; let fi = -1, fl, G, list = new Map(), sid = null, tab = 'items', cat = 'work', find = '', hist = [], ahead = [], last = '', drag = null, dirty = 0, busy = Promise.resolve(), rsel = null, dead = false, low = 0;
  const data = () => fl.data, itemOf = (id) => data().items.find((i) => i.id === id), draw = () => { api.shadow(); api.touch(); };
  const lineM = new THREE.LineBasicMaterial({ color: 0x1f7ae0, depthTest: false }), frame = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)), lineM), rframe = frame.clone(), spotM = new THREE.MeshBasicMaterial({ color: 0x1f7ae0, transparent: true, opacity: 0.7 }), spotG = new THREE.RingGeometry(0.17, 0.25, 24), arrow = new THREE.CircleGeometry(0.11, 3); spotG.rotateX(-Math.PI / 2); arrow.rotateX(-Math.PI / 2); arrow.rotateY(-Math.PI / 2); frame.renderOrder = rframe.renderOrder = 9; frame.visible = rframe.visible = false;

  // ---------- pieces in the picture
  async function piece(i) {
    const g = new THREE.Group(), old = list.get(i.id); g.userData.id = i.id; await sizeOf(i.t); await compose([{ ...i, x: 0, z: 0, r: 0, y: 0 }], [], g, g, data().cloth);
    if (CAT[i.t]?.spot) for (const s of CAT[i.t].seats) { const a = new THREE.Mesh(spotG, spotM), b = new THREE.Mesh(arrow, spotM); a.userData.keep = b.userData.keep = 1; a.position.set(s.x, FY + 0.02, s.z); b.position.set(s.x + Math.sin(s.ry * RAD) * 0.36, FY + 0.02, s.z + Math.cos(s.ry * RAD) * 0.36); b.rotation.y = s.ry * RAD; g.add(a, b); }
    if (dead || !itemOf(i.id) || list.get(i.id) !== old) { free(g); return; } if (old) free(old); list.set(i.id, g); G.add(g); put(i);
  }
  const put = (i) => { const g = list.get(i.id); if (g) { g.position.set(i.x, baseY(i, data().items), i.z); g.rotation.y = (i.r || 0) * RAD; } };
  const putAll = () => { data().items.forEach(put); mark(); draw(); };
  function mark() { const i = sid && itemOf(sid); frame.visible = !!i; if (i) { const r = rectOf(i); frame.scale.set(r.hw * 2 + 0.06, Math.max(0.06, r.h + 0.04), r.hd * 2 + 0.06); frame.position.set(i.x, FY + baseY(i, data().items) + r.h / 2, i.z); frame.rotation.y = r.ry; } const q = tab === 'rooms' && data().rooms.find((r) => r.id === rsel); rframe.visible = !!q; if (q) { rframe.scale.set(q.w, 0.02, q.d); rframe.position.set(q.x, FY + 0.03, q.z); } }
  const ground = () => { for (const c of [...fl.sf.children]) free(c); surfaces(data(), fl.sf); api.wall(fi, data().wall); draw(); };
  async function all() { for (const g of list.values()) free(g); list = new Map(); await Promise.all(data().items.map(piece)); mark(); draw(); }

  // ---------- history and saving
  const snap = () => { const { wall, ground: g, cloth, rooms, items } = data(); return JSON.stringify({ wall, ground: g, cloth, rooms, items }); };
  function changed() { const s = snap(); if (s === last) return; hist.push(last); if (hist.length > 80) hist.shift(); ahead = []; last = s; buttons(); mood('saving'); clearTimeout(dirty); dirty = setTimeout(save, 600); }
  function save() { clearTimeout(dirty); dirty = 0; return (busy = busy.then(() => setMap(api.map, mapId())).then(() => { if (!dirty) mood('saved'); }, (e) => { mood('noSave'); fail(e); })); }
  async function jump(a, b) { if (!a.length) return; b.push(last); last = a.pop(); Object.assign(data(), JSON.parse(last)); if (sid && !itemOf(sid)) sid = null; ground(); await all(); panel(); inspect(); buttons(); mood('saving'); clearTimeout(dirty); dirty = setTimeout(save, 600); }

  // ---------- places: walls for things that hang, free floor for the rest
  function stick(i) {                                // the nearest wall (the two cut-away walls count as farther), or the side of a partition
    const s = CAT[i.t].s || [1, 1, 0.1], hw = (i.w || s[0]) / 2, e = 0.205 + s[2] / 2, X = W / 2, Z = D / 2, c = [[Math.abs(i.z + Z), i.x, -Z + e, 0], [Math.abs(i.z - Z) + 1.5, i.x, Z - e, 180], [Math.abs(i.x + X) + 1.5, -X + e, i.z, 90], [Math.abs(i.x - X), X - e, i.z, 270]];
    for (const p of data().items) if (p.t === 'partition' || p.t === 'glass') { const r = rectOf(p), dx = i.x - r.x, dz = i.z - r.z, sn = Math.sin(r.ry), k = Math.cos(r.ry), a = dx * k - dz * sn, b = dx * sn + dz * k; if (Math.abs(a) < r.hw && Math.abs(b) < 0.7) { const q = (b < 0 ? -1 : 1) * (r.hd + s[2] / 2 + 0.005); c.push([Math.abs(b), r.x + a * k + q * sn, r.z - a * sn + q * k, (p.r || 0) + (b < 0 ? 180 : 0)]); } }
    const b = c.sort((p, q) => p[0] - q[0])[0]; i.x = r2(cut(b[1], -X + (b[3] % 180 ? e : hw + 0.2), X - (b[3] % 180 ? e : hw + 0.2))); i.z = r2(cut(b[2], -Z + (b[3] % 180 ? hw + 0.2 : e), Z - (b[3] % 180 ? hw + 0.2 : e))); i.r = ((b[3] % 360) + 360) % 360;
  }
  const inside = (i) => { const r = rectOf(i), c = Math.abs(Math.cos(r.ry)), s = Math.abs(Math.sin(r.ry)), x = Math.max(0.1, W / 2 - 0.2 - r.hw * c - r.hd * s), z = Math.max(0.1, D / 2 - 0.2 - r.hw * s - r.hd * c); i.x = r2(cut(i.x, -x, x)); i.z = r2(cut(i.z, -z, z)); };
  const bump = (i) => { const c = CAT[i.t], a = rectOf(i), pt = [[0, 0], [1, 1], [1, -1], [-1, 1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]]; return data().items.some((o) => { const q = CAT[o.t]; if (o === i || !q || !!q.wall !== !!c.wall || (!c.wall && (q.flat || q.on))) return false; const b = rectOf(o), hit = (r, s) => pt.some(([u, v]) => { const x = u * r.hw, z = v * r.hd, sn = Math.sin(r.ry), k = Math.cos(r.ry); return inRect(s, r.x + x * k + z * sn, r.z - x * sn + z * k, c.wall ? 0.02 : 0.25); }); return hit(a, b) || hit(b, a); }); };
  async function add(ty) {
    if (data().items.length >= MAX) return toast(t('full')); await sizeOf(ty); const c = CAT[ty], i = { id: newId('i'), t: ty, x: 0, z: 0, r: 0 }, p = sid && itemOf(sid), cx = cut(ctl.target.x - fl.g.getWorldPosition(V).x, -W / 2 + 1, W / 2 - 1), cz = cut(ctl.target.z - V.z, -D / 2 + 1, D / 2 - 1);
    if (c.on && p && CAT[p.t]?.top) { i.x = p.x; i.z = p.z; i.r = p.r || 0; } else for (let k = 0; k < 260; k++) { const a = k * 2.4, d = 0.32 * Math.sqrt(k), q = Math.ceil(k / 2) * 0.3 * (k % 2 ? 1 : -1); if (c.wall) { const n = Math.floor(W / 0.3); if (k < n) { i.x = cx + q; i.z = -D / 2; } else { i.x = W / 2; i.z = ((k - n) * 0.3) % D - D / 2 + 0.6; } i.x = cut(i.x, -W / 2, W / 2); stick(i); } else { i.x = r2(cx + Math.cos(a) * d); i.z = r2(cz + Math.sin(a) * d); inside(i); } if (c.flat || !bump(i)) break; }
    data().items.push(i); await piece(i); choose(i.id); changed(); draw();
  }
  function choose(id) { sid = id; mark(); inspect(); draw(); }
  const act = {
    turn(v) { const i = itemOf(sid); if (!i) return; i.r = (((i.r || 0) + v) % 360 + 360) % 360; if (!CAT[i.t]?.wall) inside(i); putAll(); inspect(); changed(); },
    nudge(x, z) { const i = itemOf(sid); if (!i) return; i.x = r2(i.x + x); i.z = r2(i.z + z); inside(i); putAll(); changed(); },
    async copy() { const i = itemOf(sid); if (!i) return; if (data().items.length >= MAX) return toast(t('full')); const n = { ...i, id: newId('i') }, s = rectOf(i).hw * 2 + 0.05, a = (i.r || 0) * RAD; n.x = r2(i.x + Math.cos(a) * s); n.z = r2(i.z - Math.sin(a) * s); if (CAT[i.t]?.wall) { const r = n.r; stick(n); if (n.r !== r) { n.x = i.x; n.z = i.z; n.r = r; } } else inside(n); data().items.push(n); await piece(n); choose(n.id); changed(); },
    del() { const k = data().items.findIndex((i) => i.id === sid); if (k < 0) return; data().items.splice(k, 1); free(list.get(sid) || new THREE.Group()); list.delete(sid); sid = null; putAll(); inspect(); changed(); },
  };
  async function remake(i, done) { await piece(i); putAll(); if (done) changed(); }

  // ---------- mouse
  const hitY = (e, y) => { api.aim(e); const R = api.ray.ray, k = (y - R.origin.y) / R.direction.y; return k > 0 && Number.isFinite(k) ? R.at(k, V).sub(fl.g.getWorldPosition(O)) && [V.x, V.z] : null; };
  function under(e) {                                // the piece below the mouse, glass and rugs only when nothing else is there
    api.aim(e); const R = api.ray.ray; let best = null; fl.g.getWorldPosition(O);
    for (const i of data().items) { const r = rectOf(i), y = O.y + FY + baseY(i, data().items), sn = Math.sin(r.ry), k = Math.cos(r.ry), f = (v, w) => { const x = v.x - w.x * 1, z = v.z - w.z * 1; return [x * k - z * sn, x * sn + z * k]; }, [ox, oz] = f(R.origin, { x: O.x + r.x, z: O.z + r.z }), [dx, dz] = f(R.direction, { x: 0, z: 0 }), c = CAT[i.t], e2 = c?.spot ? 0.1 : 0.04;
      const ray = new THREE.Ray(V.set(ox, R.origin.y - y, oz).clone(), Dr.set(dx, R.direction.y, dz).clone()), p = ray.intersectBox(new THREE.Box3(new THREE.Vector3(-r.hw - e2, -0.02, -r.hd - e2), new THREE.Vector3(r.hw + e2, Math.max(0.05, r.h), r.hd + e2)), new THREE.Vector3()); if (!p) continue; const d = p.distanceTo(ray.origin) + (i.t === 'glass' || i.t === 'door' ? 300 : c?.under ? 600 : 0) - (c?.on ? 0.3 : 0); if (!best || d < best.d) best = { i, d }; }
    return best?.i || null;
  }
  const down = (e) => {
    if (e.button !== 0) return; drag = { x: e.clientX, y: e.clientY, moved: false }; const i = tab !== 'rooms' && under(e);
    if (i && i.id === sid) { const y = fl.g.getWorldPosition(O).y + FY + baseY(i, data().items), p = hitY(e, y); if (p) Object.assign(drag, { i, y, dx: i.x - p[0], dz: i.z - p[1] }); }
    else if (tab === 'rooms') { const q = data().rooms.find((r) => r.id === rsel), y = fl.g.getWorldPosition(O).y + FY, p = hitY(e, y); if (q && p && Math.abs(p[0] - q.x) < q.w / 2 && Math.abs(p[1] - q.z) < q.d / 2) Object.assign(drag, { room: q, y, dx: q.x - p[0], dz: q.z - p[1] }); }
    if (drag.i || drag.room) { ctl.enabled = false; el.setPointerCapture(e.pointerId); }
  };
  const move = (e) => {
    if (!drag) { if (!e.buttons) el.style.cursor = tab !== 'rooms' && under(e) ? 'pointer' : 'grab'; return; } if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 4) drag.moved = true; if (!drag.moved || !(drag.i || drag.room)) return;
    const p = hitY(e, drag.y); if (!p) return; const g = e.altKey ? 0.01 : 0.1, q = drag.i || drag.room, x = Math.round((p[0] + drag.dx) / g) * g, z = Math.round((p[1] + drag.dz) / g) * g; q.x = r2(x); q.z = r2(z);
    if (drag.room) { keepIn(q); ground(); mark(); } else { if (CAT[q.t]?.wall) stick(q); else inside(q); putAll(); } el.style.cursor = 'grabbing';
  };
  const up = (e) => { const d = drag; drag = null; ctl.enabled = true; if (!d) return; if (d.moved) { if (d.i || d.room) { changed(); if (d.room) panel(); else inspect(); } } else if (tab !== 'rooms' && e.type === 'pointerup') { const i = under(e); choose(i ? i.id : null); } else if (tab === 'rooms' && e.type === 'pointerup') { const p = hitY(e, fl.g.getWorldPosition(O).y + FY), q = p && data().rooms.filter((r) => Math.abs(p[0] - r.x) < r.w / 2 && Math.abs(p[1] - r.z) < r.d / 2).sort((a, b) => a.w * a.d - b.w * b.d)[0]; if (q) { pickRoom(q.id); showRoom(); } } };
  const keys = (e) => {
    if (/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName) && e.target.type !== 'range' && e.target.type !== 'color' || document.querySelector('dialog[open]')) return; const k = e.code, c = e.ctrlKey || e.metaKey, s = e.altKey ? 0.01 : 0.1; let ok = true;
    if (c && k === 'KeyZ' && !e.shiftKey) jump(hist, ahead); else if (c && (k === 'KeyY' || k === 'KeyZ')) jump(ahead, hist); else if (k === 'Escape' && sid) choose(null); else if (!sid) ok = false; else if (c && k === 'KeyD') act.copy(); else if (c) ok = false; else if (k === 'Delete' || k === 'Backspace') act.del(); else if (k === 'KeyR') act.turn((e.shiftKey ? -1 : 1) * (e.altKey ? 5 : 45)); else if (k === 'ArrowLeft') act.nudge(-s, 0); else if (k === 'ArrowRight') act.nudge(s, 0); else if (k === 'ArrowUp') act.nudge(0, -s); else if (k === 'ArrowDown') act.nudge(0, s); else ok = false;
    if (ok) { e.preventDefault(); e.stopImmediatePropagation(); }
  };

  // ---------- panels: a bar at the top, a shelf along the bottom and a small card next to the chosen piece
  const CLOTH = [0x39424e, 0x2f6f8f, 0x4a6b5d, 0xb5654a, 0x7a5a8c, 0xc9a24a], TINT = { ground: [0xe8d5bd, 0xc9c4bc, 0xa58c74], wall: [0xf3efe7, 0xcfe0ea, 0xe9d8c4] };
  const bUndo = ibtn('undo', t('undo'), () => jump(hist, ahead), 'nar', { title: `${t('undo')} (Ctrl+Z)` }), bRedo = ibtn('redo', t('redo'), () => jump(ahead, hist), 'nar', { title: `${t('redo')} (Ctrl+Y)` }), state = h('span', { class: 'saved', role: 'status' }), nowF = h('div', { class: 'fl' }), floors = h('div', { class: 'utabs', role: 'tablist', 'aria-label': t('pickFl') });
  const bar = h('header', { id: 'edbar', class: 'glass ui' }, h('b', { class: 'brand', text: t('decorate') }), h('i', { class: 'sepv' }), nowF, floors, h('i', { class: 'sepv' }), bUndo, bRedo, state, h('i', { class: 'sepv' }), ibtn('check', t('done'), () => close(), 'pri'));
  const tabs = h('div', { class: 'utabs', role: 'tablist' }), tools = h('div', { class: 'tools' }), cats = h('div', { class: 'r2', role: 'tablist', 'aria-label': t('catsL') }), pane = h('div', { class: 'r3' }), ed = h('section', { id: 'ed', class: 'glass ui', 'aria-label': t('decorate') }, h('div', { class: 'r1' }, tabs, tools), cats, pane), pk = h('aside', { id: 'pick', class: 'glass ui' }); let want = [], held = false, at = [0, 0];
  pane.addEventListener('wheel', (e) => { if (pane.scrollWidth <= pane.clientWidth + 1 || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return; if (pane.scrollHeight > pane.clientHeight + 1) return; e.preventDefault(); pane.scrollLeft += e.deltaMode ? e.deltaY * 33 : e.deltaY; }, { passive: false });
  pane.addEventListener('scroll', () => api.touch(), { passive: true }); pk.addEventListener('pointerdown', () => { held = true; }); const letGo = () => { held = false; };
  const buttons = () => { bUndo.disabled = !hist.length; bRedo.disabled = !ahead.length; };
  function mood(k) { if (state.dataset.k === k) return; state.dataset.k = k; state.title = t(k); state.replaceChildren(icon(k === 'saved' ? 'check' : k === 'saving' ? 'wait' : 'warn', 15), h('span', { text: t(k) })); }
  function floorBar() { const one = api.B.length < 2; floors.hidden = nowF.hidden = one; nowF.replaceChildren(t('floor', fi + 1), h('small', { text: api.B[fi].label })); floors.replaceChildren(...api.B.map((b, i) => btn(String(i + 1), () => go(i).catch(fail), i === fi ? 'on' : '', { role: 'tab', 'aria-selected': String(i === fi), title: b.label, 'aria-label': `${t('floor', i + 1)} ${b.label}` }))); floors.querySelector('.on')?.scrollIntoView({ block: 'nearest', inline: 'center' }); }
  function room() { const q = Math.round(ed.getBoundingClientRect().height) + 14; if (q === low) return; low = q; document.body.style.setProperty('--low', q + 'px'); api.reframe(); }      // the shelf changed its height: the picture moves into the free part
  function fold(v) { shut = v; try { localStorage.setItem('shelf', v ? '1' : ''); } catch { /* storage is off */ } panel(); room(); }
  function panel() {
    ed.className = `glass ui t-${tab}${shut ? ' shut' : ''}`; const same = pane.dataset.k === tab + cat + find, x = pane.scrollLeft, y = pane.scrollTop; pane.dataset.k = tab + cat + find;
    tabs.replaceChildren(...[['items', 'furniture'], ['surf', 'surfaces'], ['rooms', 'roomsT']].map(([k, n]) => btn(t(n), () => { if (tab === k && !shut) return; tab = k; if (k !== 'items') choose(null); if (shut) fold(false); else panel(); mark(); draw(); }, tab === k ? 'on' : '', { role: 'tab', 'aria-selected': String(tab === k) })));
    const s = h('input', { type: 'search', placeholder: t('findAll'), 'aria-label': t('findAll') }); s.value = find; s.oninput = () => { find = s.value; if (shut) { shut = false; ed.classList.remove('shut'); room(); } fillCats(); fill(); };
    tools.replaceChildren(...[tab === 'items' && h('label', { class: 'sbox' }, icon('search', 16), s), ibtn('key', t('keysT'), keysBox, 'nar'), ibtn(shut ? 'up' : 'down', t(shut ? 'shelfOpen' : 'shelfShut'), () => fold(!shut), 'nar', { 'aria-expanded': String(!shut) })].filter(Boolean));
    cats.hidden = tab !== 'items'; want = []; if (tab === 'items') { fillCats(); fill(); } else pane.replaceChildren(...(tab === 'surf' ? surf() : rooms())); pane.scrollLeft = same ? x : 0; pane.scrollTop = same ? y : 0;
  }
  const fillCats = () => cats.replaceChildren(...Object.keys(CATS).filter((k) => k !== 'pack' || Object.values(CAT).some((c) => c.pack)).map((k) => { const on = cat === k && !find.trim(), b = ibtn(k, pick(CATS[k]), () => { cat = k; find = ''; panel(); }, on ? 'on' : '', { role: 'tab', 'aria-selected': String(on) }, 21); return b; }));
  function fill() {
    const q = find.trim().toLowerCase(), L = Object.entries(CAT).filter(([k, c]) => (q ? [...c.n, k].some((n) => n.toLowerCase().includes(q)) : c.cat === cat)); want = [];
    if (!L.length) { pane.replaceChildren(h('div', { class: 'nores' }, icon('search', 38), h('div', {}, h('b', { text: t('noFind', find.trim()) }), t('noFindH')), btn(t('clearFind'), () => { find = ''; panel(); tools.querySelector('input')?.focus(); }))); return draw(); }
    pane.replaceChildren(...L.map(([k, c]) => { const im = thumbs.has(k) ? h('img', { src: thumbs.get(k), alt: '' }) : h('i', { class: 'ph' }), b = btn('', () => add(k).catch(fail), 'th', { title: pick(c.n), 'data-t': k }); if (!thumbs.has(k)) want.push([k, im]); b.append(im, h('span', { text: pick(c.n) })); return b; })); draw();
  }
  const tile = (k, on, go) => { const b = btn('', go, 'mat' + (on ? ' on' : ''), { 'aria-pressed': String(on), title: t('m.' + k) }), i = h('i'); i.style.backgroundImage = `url(/assets-s/ph/textures/${k}/Diffuse.jpg)`; b.append(i, h('span', { text: t('m.' + k) })); return b; };
  const matGrid = (title, keys, o, cls) => h('div', { class: cls }, h('h5', {}, title, h('small', { text: t('m.' + o.mat) })), h('div', { class: 'mats' }, ...keys.map((k) => tile(k, o.mat === k, () => { o.mat = k; ground(); changed(); panel(); }))));
  const tint = (title, o, pal) => { const c = h('input', { type: 'checkbox' }), nat = o.color === undefined || o.color === 0xffffff; c.checked = nat; const set = (v) => { o.color = v; ground(); changed(); panel(); }; c.onchange = () => set(c.checked ? 0xffffff : pal[0]); return h('div', { class: 'tint' }, h('h5', { text: title }), h('label', { class: 'ck' }, c, h('span', { text: t('natural') })), swatches(pal, pal.indexOf(o.color), (v) => set(v < pal.length ? pal[v] : v), o.color ?? 0xffffff, nat)); };
  function surf() {
    const d = data(), reset = async () => { if (!(await sure(t('sure'), t('sureFloor')))) return; const L = api.state.data.groups, o = makeMap(api.map.base, L, places()), f = o.floors.find((x) => x.id === d.id) || o.floors[Math.min(fi, o.floors.length - 1)]; const { wall, ground: g, cloth, rooms: rs, items: it } = structuredClone(f); Object.assign(d, { wall, ground: g, cloth, rooms: rs, items: it }); sid = rsel = null; ground(); await all(); changed(); panel(); inspect(); };
    return [matGrid(t('floorMat'), FLOORS, d.ground, 'g6'), matGrid(t('wallMat'), WALLS, d.wall, 'g4'), h('div', { class: 'gc' }, tint(t('floorCol'), d.ground, TINT.ground), tint(t('wallCol'), d.wall, TINT.wall), h('div', { class: 'tint' }, h('h5', { text: t('cloth') }), swatches(CLOTH, CLOTH.indexOf(d.cloth), (v) => { d.cloth = v < CLOTH.length ? CLOTH[v] : v; all(); changed(); panel(); }, d.cloth ?? CLOTH[0])), ibtn('undo', t('resetFloor'), reset, 'bad sm'))];
  }
  const keepIn = (r) => { r.x = r2(cut(r.x, -W / 2 + 0.2 + r.w / 2, W / 2 - 0.2 - r.w / 2)); r.z = r2(cut(r.z, -D / 2 + 0.2 + r.d / 2, D / 2 - 0.2 - r.d / 2)); };
  const pickRoom = (id) => { if (rsel === id) return; rsel = id; pane.querySelectorAll('.rm').forEach((x) => x.classList.toggle('on', x.dataset.r === id)); mark(); draw(); };
  function rooms() {
    const d = data(), L = d.rooms.map((r) => {
      const live = () => { keepIn(r); ground(); mark(); }, nm = h('input', { type: 'text', maxlength: 40, 'aria-label': t('roomName'), placeholder: t('roomName') }), nat = h('input', { type: 'checkbox' }); nm.value = r.name; nm.onchange = () => { r.name = str(nm.value, 40); changed(); api.areas(); }; nat.checked = r.color === 0xffffff; nat.onchange = () => { r.color = nat.checked ? 0xffffff : TINT.ground[0]; ground(); changed(); panel(); };
      const sl = (k, hi) => h('div', { class: 'ln' }, h('span', { text: t(k === 'w' ? 'wS' : 'dS') }), ...range(r[k], 0.6, hi, (v, end) => { r[k] = r2(v); live(); if (end) changed(); }, 0.1, ' ' + t('mS')));
      const e = h('div', { class: 'rm' + (rsel === r.id ? ' on' : ''), 'data-r': r.id }, h('div', { class: 'ln' }, nm, xbtn('trash', t('del'), () => { d.rooms.splice(d.rooms.indexOf(r), 1); ground(); changed(); api.areas(); panel(); mark(); }, 'bad')), h('div', { class: 'ln' }, sel([['', t('noMat')], ...FLOORS.map((k) => [k, t('m.' + k)])], r.mat, (v) => { r.mat = v; ground(); changed(); }, { 'aria-label': t('floorMat') }), h('label', { class: 'ck' }, nat, h('span', { text: t('natS') })), colour(r.color, (v) => { r.color = v; ground(); changed(); panel(); })), sl('w', W - 0.4), sl('d', D - 0.4)); e.onpointerdown = e.onfocusin = () => pickRoom(r.id); return e; });
    const plus = ibtn('plus', t('addRoom'), () => { if (d.rooms.length >= 30) return; const r = { id: newId('r'), name: t('r.new'), x: 0, z: 0, w: 4, d: 3, mat: 'large_grey_tiles', color: 0xffffff }; d.rooms.push(r); rsel = r.id; ground(); changed(); api.areas(); panel(); mark(); showRoom(); }, 'newrm', {}, 26); return [plus, ...L];
  }
  const showRoom = () => pane.querySelector('.rm.on')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  function inspect() {
    const i = sid && itemOf(sid); pk.hidden = !i; if (!i) return; const c = CAT[i.t], s = c?.s || [1, 1, 1], line = (n, ...x) => h('div', { class: 'ln' }, h('span', { text: n }), ...x), m = ' ' + t('mS'), size = (k, n, lim) => lim && line(t(n), ...range(i[k] || s[k === 'w' ? 0 : 2], lim[0], lim[1], (v, end) => { i[k] = r2(v); if (!c.wall) inside(i); mark(); clearTimeout(size.t); size.t = setTimeout(() => remake(i, end), end ? 0 : 90); }, 0.1, m));
    pk.replaceChildren(...[h('div', { class: 'hd' }, h('h4', { text: c ? pick(c.n) : i.t }), xbtn('close', t('unpick'), () => choose(null), 'x', {}, 16)), c ? null : h('p', { text: t('gone') }), c?.pal && swatches(c.pal, i.c ?? 0, (v) => { i.c = v < c.pal.length ? v : Math.max(61, v); remake(i, true); inspect(); }, i.c > 60 ? i.c : c.pal[i.c ?? 0] ?? c.pal[0]),
      !c?.wall && line(t('turnL'), ...range(i.r || 0, 0, 355, (v, end) => { i.r = v; inside(i); putAll(); if (end) changed(); }, 5, '°')), size('w', 'wS', c?.w), size('d', 'dS', c?.h), (c?.wall || c?.y) && line(t('hS'), ...range(i.y ?? c.y, 0, Math.max(0.1, 3 - s[1]), (v, end) => { i.y = r2(v); putAll(); if (end) changed(); }, 0.1, m)),
      h('div', { class: 'acts' }, c?.wall ? null : ibtn('rotate', '45°', () => act.turn(45), '', { title: `${t('turnL')} 45° (R)` }), ibtn('copy', t('copyS'), () => act.copy(), '', { title: `${t('copy')} (Ctrl+D)` }), ibtn('trash', t('del'), () => act.del(), 'bad', { title: `${t('del')} (Delete)` }))].filter(Boolean)); at = [0, 0];
  }
  const P8 = Array.from({ length: 8 }, (_, n) => [n & 1 ? 0.5 : -0.5, n & 2 ? 0.5 : -0.5, n & 4 ? 0.5 : -0.5]);
  function follow() {                                 // the card stays next to its piece, inside the free part of the window
    if (pk.hidden || held) return; const grab = !!(drag?.moved && drag.i); if (pk.classList.contains('off') !== grab) pk.classList.toggle('off', grab); if (grab) return; frame.updateWorldMatrix(true, false); let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (const p of P8) { V.set(...p).applyMatrix4(frame.matrixWorld).project(api.cam); const x = (V.x + 1) * innerWidth / 2, y = (1 - V.y) * innerHeight / 2; a = Math.min(a, x); b = Math.max(b, x); c = Math.min(c, y); d = Math.max(d, y); }
    const w = pk.offsetWidth, hh = pk.offsetHeight, x1 = innerWidth - 18 - w, y1 = innerHeight - low - hh - 12, x = b + 34 <= x1 ? b + 34 : a - 34 - w >= 18 ? a - 34 - w : x1, y = Math.max(80, Math.min(y1, (c + d) / 2 - hh / 2)), q = [Math.round(cut(x, 18, x1)), Math.round(y)]; if (q[0] !== at[0] || q[1] !== at[1]) { at = q; pk.style.transform = `translate(${q[0]}px,${q[1]}px)`; }
  }
  function keysBox() { const k = (...x) => h('dt', {}, ...x.map((y) => (y === '+' || y === '/' ? ` ${y} ` : h('kbd', { text: y })))), L = [[k(t('k.drag')), 'k.move'], [k('Alt', '+', t('k.drag')), 'k.free'], [k(t('k.right')), 'k.pan'], [k(t('k.left')), 'k.look'], [k(t('k.wheel')), 'k.zoom'], [k('←', '↑', '↓', '→'), 'k.nudge'], [k('R', '/', 'Shift', '+', 'R'), 'k.turn'], [k('Ctrl', '+', 'D'), 'copy'], [k('Delete'), 'del'], [k('Ctrl', '+', 'Z'), 'undo'], [k('Ctrl', '+', 'Y'), 'redo'], [k('Esc'), 'k.esc']]; const d = h('dialog', { id: 'keys', class: 'ui', 'aria-label': t('keysT') }, h('div', { class: 'hd' }, h('h4', { text: t('keysT') }), xbtn('close', t('shut'), () => d.close(), 'x', {}, 16)), h('dl', {}, ...L.flatMap(([a, b]) => [a, h('dd', { text: t(b) })]))); d.onclick = (e) => { if (e.target === d) d.close(); }; d.onclose = () => d.remove(); document.body.append(d); d.showModal(); }

  // ---------- small pictures for the catalogue, made here from the models, one at a time
  let ts = null; async function thumb() {
    const k = want.findIndex(([, im]) => { const a = im.getBoundingClientRect(), b = pane.getBoundingClientRect(); return !shut && im.isConnected && a.width && a.right > b.left - 130 && a.left < b.right + 130; }); if (k < 0) return; const [[ty, im]] = want.splice(k, 1), g = new THREE.Group(); await sizeOf(ty); await compose([{ id: 'x', t: ty, x: 0, z: 0, r: 0, y: 0 }], [], g, g, data().cloth); if (dead) return free(g);
    if (CAT[ty].spot) { const m = new THREE.Mesh(spotG, spotM); m.userData.keep = 1; m.scale.setScalar(1.4); g.add(m); } if (!ts) { ts = { sc: new THREE.Scene(), cam: new THREE.PerspectiveCamera(24, 1, 0.05, 80) }; const a = new THREE.DirectionalLight(0xffffff, 2.4); a.position.set(1.5, 3, 2); ts.sc.add(a, new THREE.HemisphereLight(0xffffff, 0xc9c2b8, 1.2)); ts.sc.background = new THREE.Color(0xeaf0f5); } thumbWait = { ty, im, g };
  }
  let thumbWait = null, making = false; function shoot() {
    const { ty, im, g } = thumbWait; thumbWait = null; const { ren } = api, S = ts, B = new THREE.Box3().setFromObject(g), c = B.getCenter(new THREE.Vector3()), r = Math.max(0.12, B.getSize(new THREE.Vector3()).length() / 2), n = r / Math.sin(12 * RAD) * 0.92; S.sc.add(g); S.sc.environment = api.scene.environment; S.sc.environmentIntensity = 0.7; S.cam.position.set(c.x + n * 0.5, c.y + n * 0.46, c.z + n * 0.73); S.cam.lookAt(c); S.cam.updateMatrixWorld();
    const pr = ren.getPixelRatio(), w = 328, hh = 328, sh = ren.shadowMap.needsUpdate, ex = ren.toneMappingExposure; ren.toneMappingExposure = 1; ren.shadowMap.needsUpdate = false; ren.setRenderTarget(null); ren.setViewport(0, 0, w / pr, hh / pr); ren.setScissor(0, 0, w / pr, hh / pr); ren.setScissorTest(true); ren.render(S.sc, S.cam);
    const cv = document.createElement('canvas'); cv.width = cv.height = 164; const x = cv.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(ren.domElement, 0, ren.domElement.height - hh, w, hh, 0, 0, 164, 164); ren.setScissorTest(false); ren.setViewport(0, 0, innerWidth, innerHeight); ren.toneMappingExposure = ex; ren.shadowMap.needsUpdate = sh; free(g); const url = cv.toDataURL('image/jpeg', 0.85); thumbs.set(ty, url); im.replaceWith(h('img', { src: url, alt: '' }));
  }
  const tick = () => { follow(); if (thumbWait) { try { shoot(); } catch (e) { console.error('thumb', e); } } if (want.length && !making && !thumbWait) { making = true; thumb().catch(() => {}).finally(() => { making = false; api.wake(); }); } if (!shut && (thumbWait || making || want.length && want.some(([, im]) => im.isConnected && im.getBoundingClientRect().left < innerWidth + 130))) api.touch(); };

  // ---------- open, change floor, close
  async function start(i) {
    fi = i; fl = api.B[i].fl; await Promise.all(data().items.map((q) => sizeOf(q.t))); G = new THREE.Group(); G.position.copy(fl.st.position); fl.g.add(G); G.add(frame, rframe); last = snap(); hist = []; ahead = []; sid = rsel = null; dead = false; await all(); fl.st.visible = fl.fine.visible = false; fl.edit = true; buttons(); mood('saved'); floorBar(); panel(); inspect(); draw();
  }
  async function finish() { dead = true; if (dirty) await save(); await busy; frame.removeFromParent(); rframe.removeFromParent(); for (const g of list.values()) free(g); list = new Map(); G.removeFromParent(); fl.edit = null; fl.st.visible = true; fl.fine.visible = true; await fl.build(); }
  async function go(i) { if (i < 0 || i === fi) return; await finish(); api.enter(i); await start(i); }
  async function close() { if (!open) return; open = null; ctl.enabled = true; for (const [n, f] of [['pointerdown', down], ['pointermove', move], ['pointerup', up], ['pointercancel', up]]) el.removeEventListener(n, f, true); removeEventListener('keydown', keys, true); removeEventListener('resize', room); removeEventListener('pointerup', letGo, true); for (const x of [bar, ed, pk, document.getElementById('keys')]) x?.remove(); await finish(); document.body.style.removeProperty('--low'); spotG.dispose(); arrow.dispose(); frame.geometry.dispose(); api.dress(null); api.apply(true); draw(); }
  api.stop(); open = { close }; document.body.append(bar, ed, pk); pk.hidden = true; ed.className = `glass ui${shut ? ' shut' : ''}`; low = Math.round(ed.getBoundingClientRect().height) + 14; document.body.style.setProperty('--low', low + 'px'); api.dress({ tick, close, go: (i) => go(i).catch(fail), get low() { return low; } }); api.enter(first); addEventListener('resize', room); addEventListener('pointerup', letGo, true); for (const [n, f] of [['pointerdown', down], ['pointermove', move], ['pointerup', up], ['pointercancel', up]]) el.addEventListener(n, f, true); addEventListener('keydown', keys, true); await start(first); return { act, choose, add, under, get sid() { return sid; } };
}
