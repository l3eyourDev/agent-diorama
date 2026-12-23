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

const MAX = 500, WALLS = ['white_plaster_02', 'beige_wall_001', 'red_brick_03', 'oak_veneer_01', 'walnut_veneer', 'weathered_plank_siding', 'exterior_wall_cladding_02'], cut = (v, lo, hi) => Math.min(hi, Math.max(lo, v)), r2 = (v) => Math.round(v * 100) / 100, V = new THREE.Vector3(), O = new THREE.Vector3(), Dr = new THREE.Vector3();
const thumbs = new Map(); let open = null;

export async function editor(api, first) {
  if (open) return; const { el, ctl } = api; let fi = -1, fl, G, list = new Map(), sid = null, tab = 'items', cat = 'work', find = '', hist = [], ahead = [], last = '', drag = null, dirty = 0, busy = Promise.resolve(), rsel = null, dead = false;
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
  function changed() { const s = snap(); if (s === last) return; hist.push(last); if (hist.length > 80) hist.shift(); ahead = []; last = s; buttons(); clearTimeout(dirty); dirty = setTimeout(save, 600); }
  function save() { clearTimeout(dirty); dirty = 0; return (busy = busy.then(() => setMap(api.map, mapId())).catch(fail)); }
  async function jump(a, b) { if (!a.length) return; b.push(last); last = a.pop(); Object.assign(data(), JSON.parse(last)); if (sid && !itemOf(sid)) sid = null; ground(); await all(); panel(); inspect(); buttons(); clearTimeout(dirty); dirty = setTimeout(save, 600); }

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
    if (drag.room) { q.x = r2(cut(q.x, -W / 2 + 0.2 + q.w / 2, W / 2 - 0.2 - q.w / 2)); q.z = r2(cut(q.z, -D / 2 + 0.2 + q.d / 2, D / 2 - 0.2 - q.d / 2)); ground(); mark(); } else { if (CAT[q.t]?.wall) stick(q); else inside(q); putAll(); } el.style.cursor = 'grabbing';
  };
  const up = (e) => { const d = drag; drag = null; ctl.enabled = true; if (!d) return; if (d.moved) { if (d.i || d.room) { changed(); if (d.room) panel(); else inspect(); } } else if (tab !== 'rooms' && e.type === 'pointerup') { const i = under(e); choose(i ? i.id : null); } };
  const keys = (e) => {
    if (/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName) && e.target.type !== 'range' && e.target.type !== 'color' || document.querySelector('dialog[open]')) return; const k = e.code, c = e.ctrlKey || e.metaKey, s = e.altKey ? 0.01 : 0.1; let ok = true;
    if (c && k === 'KeyZ' && !e.shiftKey) jump(hist, ahead); else if (c && (k === 'KeyY' || k === 'KeyZ')) jump(ahead, hist); else if (k === 'Escape' && sid) choose(null); else if (!sid) ok = false; else if (c && k === 'KeyD') act.copy(); else if (c) ok = false; else if (k === 'Delete' || k === 'Backspace') act.del(); else if (k === 'KeyR') act.turn((e.shiftKey ? -1 : 1) * (e.altKey ? 5 : 45)); else if (k === 'ArrowLeft') act.nudge(-s, 0); else if (k === 'ArrowRight') act.nudge(s, 0); else if (k === 'ArrowUp') act.nudge(0, -s); else if (k === 'ArrowDown') act.nudge(0, s); else ok = false;
    if (ok) { e.preventDefault(); e.stopImmediatePropagation(); }
  };

  // ---------- panels
  const pane = h('div', { class: 'pane' }), tabs = h('div', { class: 'tabs' }), bUndo = btn(t('undo'), () => jump(hist, ahead)), bRedo = btn(t('redo'), () => jump(ahead, hist)), ed = h('div', { id: 'ed', class: 'glass ui' }, tabs, pane, h('div', { class: 'bar2' }, bUndo, bRedo, btn(t('done'), () => close(), 'pri'))), pk = h('div', { id: 'pick', class: 'glass ui' }); let want = [];
  const buttons = () => { bUndo.disabled = !hist.length; bRedo.disabled = !ahead.length; };
  function panel() {
    tabs.replaceChildren(...[['items', 'furniture'], ['surf', 'surfaces'], ['rooms', 'roomsT']].map(([k, n]) => btn(t(n), () => { tab = k; if (k !== 'items') choose(null); mark(); panel(); draw(); }, tab === k ? 'on' : ''))); const y = pane.scrollTop; pane.replaceChildren(...(tab === 'items' ? items() : tab === 'surf' ? surf() : rooms())); pane.scrollTop = y;
  }
  function items() {
    const box = h('div', { class: 'grid' }), fill = () => { const q = find.trim().toLowerCase(), L = Object.entries(CAT).filter(([k, c]) => (q ? [...c.n, k].some((n) => n.toLowerCase().includes(q)) : c.cat === cat)); want = []; box.replaceChildren(...L.map(([k, c]) => { const im = thumbs.has(k) ? h('img', { src: thumbs.get(k), alt: '' }) : h('i'); if (!thumbs.has(k)) want.push([k, im]); return btn('', () => add(k).catch(fail), '', { title: pick(c.n), 'data-t': k }); })); [...box.children].forEach((b, n) => { const [k, c] = L[n], w = want.find((x) => x[0] === k); b.append(w ? w[1] : h('img', { src: thumbs.get(k), alt: '' }), pick(c.n)); }); draw(); };
    const s = h('input', { type: 'search', placeholder: t('search'), 'aria-label': t('search'), style: 'width:100%' }); s.value = find; s.oninput = () => { find = s.value; fill(); }; const cats = h('div', { class: 'cats' }, ...Object.keys(CATS).filter((k) => k !== 'pack' || Object.values(CAT).some((c) => c.pack)).map((k) => btn(pick(CATS[k]), () => { cat = k; find = ''; panel(); }, cat === k && !find ? 'on' : ''))); fill();
    return [s, cats, box];
  }
  const surfRow = (title, keys, o, none) => h('div', { class: 'rm' }, h('b', { text: title }), h('div', { class: 'row' }, sel([...(none ? [['', t('noMat')]] : []), ...keys.map((k) => [k, t('m.' + k)])], o.mat, (v) => { o.mat = v; ground(); changed(); }, { 'aria-label': title }), colour(o.color, (v) => { o.color = v; ground(); changed(); }), btn(t('natural'), () => { o.color = 0xffffff; ground(); changed(); panel(); })));
  function surf() {
    const d = data(); return [surfRow(t('floorMat'), FLOORS, d.ground), surfRow(t('wallMat'), WALLS, d.wall), h('div', { class: 'rm' }, h('b', { text: t('cloth') }), swatches([0x39424e, 0x2f6f8f, 0x4a6b5d, 0xb5654a, 0x7a5a8c, 0xc9a24a], [0x39424e, 0x2f6f8f, 0x4a6b5d, 0xb5654a, 0x7a5a8c, 0xc9a24a].indexOf(d.cloth), (v) => { d.cloth = v < 6 ? [0x39424e, 0x2f6f8f, 0x4a6b5d, 0xb5654a, 0x7a5a8c, 0xc9a24a][v] : v; all(); changed(); panel(); }, d.cloth)),
      h('div', { class: 'row', style: 'margin-top:14px' }, btn(t('resetFloor'), async () => { if (!(await sure(t('sure'), t('sureFloor')))) return; const L = api.state.data.groups, o = makeMap(api.map.base, L, places()), f = o.floors.find((x) => x.id === d.id) || o.floors[Math.min(fi, o.floors.length - 1)]; const { wall, ground: g, cloth, rooms: rs, items: it } = structuredClone(f); Object.assign(d, { wall, ground: g, cloth, rooms: rs, items: it }); sid = rsel = null; ground(); await all(); changed(); panel(); inspect(); }, 'bad'))];
  }
  function rooms() {
    const d = data(), L = d.rooms.map((r) => { const live = () => { r.x = r2(cut(r.x, -W / 2 + 0.2 + r.w / 2, W / 2 - 0.2 - r.w / 2)); r.z = r2(cut(r.z, -D / 2 + 0.2 + r.d / 2, D / 2 - 0.2 - r.d / 2)); ground(); mark(); }, nm = h('input', { type: 'text', maxlength: 40, 'aria-label': t('roomName'), style: 'flex:1;min-width:0' }); nm.value = r.name; nm.onchange = () => { r.name = str(nm.value, 40); changed(); api.areas(); }; const sl = (k, hi) => h('div', { class: 'row' }, h('span', { text: t(k === 'w' ? 'width' : 'depth'), style: 'width:74px' }), ...range(r[k], 0.6, hi, (v, end) => { r[k] = r2(v); live(); if (end) changed(); }));
      const e = h('div', { class: 'rm' }, h('div', { class: 'row' }, nm, btn(t('del'), () => { d.rooms.splice(d.rooms.indexOf(r), 1); ground(); changed(); api.areas(); panel(); mark(); }, 'bad')), h('div', { class: 'row' }, sel([['', t('noMat')], ...FLOORS.map((k) => [k, t('m.' + k)])], r.mat, (v) => { r.mat = v; ground(); changed(); }, { 'aria-label': t('floorMat') }), colour(r.color, (v) => { r.color = v; ground(); changed(); }), btn(t('natural'), () => { r.color = 0xffffff; ground(); changed(); panel(); })), sl('w', W - 0.4), sl('d', D - 0.4)); const on = () => { if (rsel === r.id) return; rsel = r.id; pane.querySelectorAll('.rm').forEach((x) => { x.style.borderColor = x === e ? '#2b6fb3' : ''; }); mark(); draw(); }; e.onpointerdown = on; e.onfocusin = on; if (rsel === r.id) e.style.borderColor = '#2b6fb3'; return e; });
    return [...L, btn('+ ' + t('addRoom'), () => { if (d.rooms.length >= 30) return; const r = { id: newId('r'), name: t('r.new'), x: 0, z: 0, w: 4, d: 3, mat: 'large_grey_tiles', color: 0xffffff }; d.rooms.push(r); rsel = r.id; ground(); changed(); api.areas(); panel(); mark(); })];
  }
  function inspect() {
    const i = sid && itemOf(sid); pk.hidden = !i; if (!i) return; const c = CAT[i.t], s = c?.s || [1, 1, 1], line = (n, ...x) => h('div', { class: 'row' }, h('span', { text: n, style: 'width:74px' }), ...x), size = (k, n, lim) => lim && line(t(n), ...range(i[k] || s[k === 'w' ? 0 : 2], lim[0], lim[1], (v, end) => { i[k] = r2(v); if (!c.wall) inside(i); mark(); clearTimeout(size.t); size.t = setTimeout(() => remake(i, end), end ? 0 : 90); }));
    pk.replaceChildren(h('h4', { text: c ? pick(c.n) : i.t }), ...[c ? null : h('p', { text: t('gone') }), c?.pal && h('div', {}, h('span', { text: t('colour') }), swatches(c.pal, i.c ?? 0, (v) => { i.c = v < c.pal.length ? v : Math.max(61, v); remake(i, true); inspect(); }, i.c > 60 ? i.c : c.pal[i.c ?? 0] ?? c.pal[0])),
      !c?.wall && line(t('turnL'), ...range(i.r || 0, 0, 355, (v, end) => { i.r = v; inside(i); putAll(); if (end) changed(); }, 5)), size('w', 'width', c?.w), size('d', 'depth', c?.h), (c?.wall || c?.y) && line(t('height'), ...range(i.y ?? c.y, 0, Math.max(0.1, 3 - s[1]), (v, end) => { i.y = r2(v); putAll(); if (end) changed(); })),
      h('div', { class: 'row', style: 'margin-top:8px' }, btn('⟲ 45°', () => act.turn(45)), btn(t('copy'), () => act.copy()), btn(t('del'), () => act.del(), 'bad'))].filter(Boolean));
  }

  // ---------- small pictures for the catalogue, made here from the models, one at a time
  let ts = null; async function thumb() {
    const k = want.findIndex(([, im]) => { const a = im.getBoundingClientRect(), b = pane.getBoundingClientRect(); return im.isConnected && a.width && a.bottom > b.top - 60 && a.top < b.bottom + 60; }); if (k < 0) return; const [[ty, im]] = want.splice(k, 1), g = new THREE.Group(); await sizeOf(ty); await compose([{ id: 'x', t: ty, x: 0, z: 0, r: 0, y: 0 }], [], g, g, data().cloth); if (dead) return free(g);
    if (CAT[ty].spot) { const m = new THREE.Mesh(spotG, spotM); m.userData.keep = 1; m.scale.setScalar(1.4); g.add(m); } if (!ts) { ts = { sc: new THREE.Scene(), cam: new THREE.PerspectiveCamera(24, 156 / 124, 0.05, 80) }; const a = new THREE.DirectionalLight(0xffffff, 2.4); a.position.set(1.5, 3, 2); ts.sc.add(a, new THREE.HemisphereLight(0xffffff, 0xc9c2b8, 1.2)); ts.sc.background = new THREE.Color(0xeaf0f5); } thumbWait = { ty, im, g };
  }
  let thumbWait = null, making = false; function shoot() {
    const { ty, im, g } = thumbWait; thumbWait = null; const { ren } = api, S = ts, B = new THREE.Box3().setFromObject(g), c = B.getCenter(new THREE.Vector3()), r = Math.max(0.12, B.getSize(new THREE.Vector3()).length() / 2), n = r / Math.sin(12 * RAD) * 0.92; S.sc.add(g); S.sc.environment = api.scene.environment; S.sc.environmentIntensity = 0.7; S.cam.position.set(c.x + n * 0.5, c.y + n * 0.46, c.z + n * 0.73); S.cam.lookAt(c); S.cam.updateMatrixWorld();
    const pr = ren.getPixelRatio(), w = 312, hh = 248, sh = ren.shadowMap.needsUpdate, ex = ren.toneMappingExposure; ren.toneMappingExposure = 1; ren.shadowMap.needsUpdate = false; ren.setRenderTarget(null); ren.setViewport(0, 0, w / pr, hh / pr); ren.setScissor(0, 0, w / pr, hh / pr); ren.setScissorTest(true); ren.render(S.sc, S.cam);
    const cv = document.createElement('canvas'); cv.width = 156; cv.height = 124; const x = cv.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(ren.domElement, 0, ren.domElement.height - hh, w, hh, 0, 0, 156, 124); ren.setScissorTest(false); ren.setViewport(0, 0, innerWidth, innerHeight); ren.toneMappingExposure = ex; ren.shadowMap.needsUpdate = sh; free(g); const url = cv.toDataURL('image/jpeg', 0.85); thumbs.set(ty, url); im.replaceWith(h('img', { src: url, alt: '' }));
  }
  const tick = () => { if (thumbWait) { try { shoot(); } catch (e) { console.error('thumb', e); } } if (want.length && !making && !thumbWait) { making = true; thumb().catch(() => {}).finally(() => { making = false; api.wake(); }); } if (want.length || thumbWait) api.touch(); };

  // ---------- open, change floor, close
  async function start(i) {
    fi = i; fl = api.B[i].fl; await Promise.all(data().items.map((q) => sizeOf(q.t))); G = new THREE.Group(); G.position.copy(fl.st.position); fl.g.add(G); G.add(frame, rframe); last = snap(); hist = []; ahead = []; sid = rsel = null; dead = false; await all(); fl.st.visible = fl.fine.visible = false; fl.edit = true; buttons(); panel(); inspect(); draw();
  }
  async function finish() { dead = true; if (dirty) await save(); await busy; frame.removeFromParent(); rframe.removeFromParent(); for (const g of list.values()) free(g); list = new Map(); G.removeFromParent(); fl.edit = null; fl.st.visible = true; fl.fine.visible = true; await fl.build(); }
  async function go(i) { if (i < 0 || i === fi) return; await finish(); api.enter(i); await start(i); }
  async function close() { if (!open) return; open = null; ctl.enabled = true; for (const [n, f] of [['pointerdown', down], ['pointermove', move], ['pointerup', up], ['pointercancel', up]]) el.removeEventListener(n, f, true); removeEventListener('keydown', keys, true); ed.remove(); pk.remove(); await finish(); spotG.dispose(); arrow.dispose(); frame.geometry.dispose(); api.dress(null); api.apply(true); draw(); }
  api.stop(); open = { close }; api.dress({ tick, close, go: (i) => go(i).catch(fail) }); api.enter(first); document.body.append(ed, pk); for (const [n, f] of [['pointerdown', down], ['pointermove', move], ['pointerup', up], ['pointercancel', up]]) el.addEventListener(n, f, true); addEventListener('keydown', keys, true); await start(first); return { act, choose, add, under, get sid() { return sid; } };
}
