// One floor made from its data: floor surfaces, rooms, furniture, moving chairs, seats and the ways to walk.
import * as THREE from 'three';
import { M, Batch, box, mtx, parts, scatter, C } from './kit.js';
import { CAT, CHAIRS, sizeOf } from './cat.js';
import { W, D, LIFT } from './building.js';
import { Nav } from './nav.js';

export const FY = 0.02, RAD = Math.PI / 180;
const TILE = { wood_floor: 2.4, laminate_floor_02: 2.4, herringbone_parquet: 1.8, large_grey_tiles: 1.6, marble_01: 1.8, granite_tile: 1.4, dirty_carpet: 1.4, wool_boucle: 0.7, concrete_pavers: 2.4, patio_tiles: 2.4, weathered_plank_siding: 2.0, red_brick_03: 1.6 };
export const FLOORS = Object.keys(TILE);
export const NATURAL = 0xffffff;                      // white = the photo colour of the material itself
export const floorMat = (f) => M(TILE[f.mat] ? f.mat : 'wood_floor', TILE[f.mat] || 2.4, f.color === undefined || f.color === NATURAL ? { ...(f.mat === 'marble_01' ? { roughness: 0.5 } : {}) } : { color: f.color, ...(f.mat === 'marble_01' ? { roughness: 0.5 } : {}) });
const hash = (s) => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
export const vary = (i) => i.v ?? hash(i.id) % 60;
const chairT = new Map();                            // ready chair shapes, shared by all floors
function chairParts(type, col) { const k = type + col; if (!chairT.has(k)) { const g = new THREE.Group(), b = new Batch(); (CHAIRS[type] || CHAIRS.office)(b, col); b.build(g); chairT.set(k, g.children.map((m) => ({ geometry: m.geometry, material: m.material }))); } return chairT.get(k); }
const colour = (c, i) => (c.pal ? c.pal[i.c] ?? (i.c > 60 ? i.c : c.pal[0]) : 0xffffff);
export const place = (i, x, z) => { const a = (i.r || 0) * RAD, s = Math.sin(a), k = Math.cos(a); return [i.x + x * k + z * s, i.z - x * s + z * k]; };
export const rectOf = (i) => { const c = CAT[i.t], s = c?.s || [0.6, 0.6, 0.6], w = i.w || s[0], d = i.d || (c?.circle && i.w) || s[2]; return { x: i.x, z: i.z, hw: w / 2, hd: d / 2, ry: (i.r || 0) * RAD, round: c?.circle && !i.w, h: s[1] }; };
export function inRect(r, x, z, e = 0) { const dx = x - r.x, dz = z - r.z, s = Math.sin(r.ry), k = Math.cos(r.ry); return Math.abs(dx * k - dz * s) <= r.hw + e && Math.abs(dx * s + dz * k) <= r.hd + e; }
// height of a piece: on the wall, on a table under it, or on the floor
export function baseY(i, items) {
  const c = CAT[i.t]; if (typeof i.y === 'number') return i.y; if (c?.y) return c.y; if (!c?.on) return 0; let y = 0;
  for (const o of items) { const q = CAT[o.t]; if (o !== i && q?.top && q.top > y && inRect(rectOf(o), i.x, i.z)) y = q.top; } return y;
}
const seatsOf = (i) => CAT[i.t]?.seats || [];

// puts pieces into two groups: g (always) and fine (small things, only drawn when the floor is open). Returns the moving chairs.
export async function compose(items, all, g, fine, cloth) {
  const B = [new Batch(), new Batch()], models = new Map(), sets = new Map(), chairs = [], roam = [], add = (key, q) => { if (!models.has(key)) models.set(key, { ...q, l: [] }); return models.get(key).l; };
  for (const i of items) {
    const c = CAT[i.t], y = FY + baseY(i, all), a = (i.r || 0) * RAD, b = c?.roam && !window.office?.light ? new Batch() : B[c?.fine ? 1 : 0];      // a roaming piece is its own mesh, so it can move
    if (!c) { b.at(i.x, FY, i.z, a, () => b.add(box(0.6, 0.6, 0.6), C(0xd58cc0, 0.7, 0, { transparent: true, opacity: 0.45 }), 0, 0.3, 0)); continue; }   // a pack that is not installed
    if (c.build) b.at(i.x, y, i.z, a, () => c.build(b, colour(c, i), vary(i), i.w || c.s[0], i.d || c.s[2]));
    if (b !== B[0] && b !== B[1]) { const o = new THREE.Group(); b.build(o); g.add(o); roam.push({ o, x: i.x, z: i.z, t: vary(i) }); continue; }
    if (c.dress) { let s = vary(i) + 1; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; b.at(i.x, y, i.z, a, () => c.dress(b, r)); }
    if (c.m) { const [id, f, t = 0, k = 1, up = 0] = c.m, l = add(id + (c.fine ? '!' : ''), { id, f, fine: c.fine }), T = mtx(i.x, y, i.z, a); if (c.row) { const w = (i.w || c.s[0]) - 0.3, n = Math.max(1, Math.round(w / c.row)); for (let q = 0; q < n; q++) l.push(T.clone().multiply(mtx(n > 1 ? -w / 2 + (w * q) / (n - 1) : 0, up, 0, t * RAD + q * 2.1, 0, 0, k * (0.9 + (q % 3) * 0.1)))); } else l.push(T.multiply(mtx(0, up, 0, t * RAD, 0, 0, k))); }
    seatsOf(i).forEach((s, q) => { if (!s.chair) return; const [x, z] = place(i, s.x, s.z), col = i.t.startsWith('chair') ? colour(c, i) : s.chair === 'wooden' ? (c.pal ? colour(c, i) : 0xc79a6b) : cloth, key = s.chair + col, o = { x, z, ry: a + s.ry * RAD, key: `${i.id}:${q}` }; if (!sets.has(key)) sets.set(key, { type: s.chair, col, l: [] }); o.set = sets.get(key); o.n = o.set.l.push(o) - 1; chairs.push(o); });
  }
  B[0].build(g); B[1].build(fine);
  for (const s of sets.values()) s.im = chairParts(s.type, s.col).map((p) => { const im = new THREE.InstancedMesh(p.geometry, p.material, s.l.length); im.castShadow = im.receiveShadow = true; s.l.forEach((c, k) => im.setMatrixAt(k, mtx(c.x, FY, c.z, c.ry))); im.computeBoundingSphere(); im.boundingSphere.radius += 0.6; g.add(im); return im; });
  await Promise.all([...models.values()].map(async (m) => { try { scatter(await parts(m.id, m.f), m.l, m.fine ? fine : g); } catch (e) { console.warn('model', m.id, e.message); } }));
  chairs.roam = roam; return chairs;
}
export function surfaces(fl, g) {                    // the floor itself and the room areas on it
  const b = new Batch(); b.add(box(W - 0.38, 0.02, D - 0.38), floorMat(fl.ground), 0, FY - 0.01, 0);
  fl.rooms.forEach((r, k) => { if (r.mat) b.add(box(r.w, 0.012, r.d), floorMat(r), r.x, FY - 0.002 + k * 0.0006, r.z); }); return b.build(g, { cast: false });
}
export const free = (o) => { o.traverse((q) => { if (q.isInstancedMesh) q.dispose(); else if (q.isMesh && !q.userData.keep) q.geometry.dispose(); }); o.removeFromParent(); };

export class Floor {
  constructor(data) { this.data = data; this.g = new THREE.Group(); this.st = new THREE.Group(); this.fine = new THREE.Group(); this.sf = new THREE.Group(); this.g.add(this.sf, this.st, this.fine); this.chairs = { set: () => {} }; this.edit = null; }
  async build() {                                    // everything in few big meshes: this is the normal state
    const d = this.data; await Promise.all(d.items.map((i) => CAT[i.t] && sizeOf(i.t))); const st = new THREE.Group(), fine = new THREE.Group(), list = await compose(d.items, d.items, st, fine, d.cloth);
    fine.visible = this.fine.visible; free(this.st); free(this.fine); free(this.sf); this.st = st; this.fine = fine; this.sf = new THREE.Group(); surfaces(d, this.sf); this.g.add(this.sf, st, fine);
    this.roam = list.roam; const by = new Map(list.map((c) => [c.key, c])); this.chairs = { set: (k, roll = 0, turn = 0) => { const c = by.get(k); if (!c) return; const m = mtx(c.x - Math.sin(c.ry) * roll, FY, c.z - Math.cos(c.ry) * roll, c.ry + turn); for (const im of c.set.im) { im.setMatrixAt(c.n, m); im.instanceMatrix.needsUpdate = true; } } };
    this.plan();
  }
  plan() {                                           // seats and ways
    const d = this.data, solid = d.items.filter((i) => { const c = CAT[i.t]; return c && !c.flat && !c.wall && !c.on && !i.t.startsWith('chair'); });
    this.nav = new Nav(W, D, solid.map((i) => { const r = rectOf(i), f = CAT[i.t].foot; if (f && !i.w) { r.hw = f[0] / 2; r.hd = f[1] / 2; } return r; }));
    this.seats = []; for (const i of d.items) seatsOf(i).forEach((s, q) => { const [x, z] = place(i, s.x, s.z), st = s.stand && place(i, ...s.stand); if (Math.abs(x) > W / 2 - 0.2 || Math.abs(z) > D / 2 - 0.2) return; this.seats.push({ key: `${i.id}:${q}`, kind: s.kind, x, z, ry: (i.r || 0) * RAD + s.ry * RAD, chair: s.chair ? `${i.id}:${q}` : undefined, clips: s.clips, cup: s.cup, lead: s.lead, sit: s.kind !== 'stand', desk: s.kind === 'work', lift: s.y || 0, stand: st }); });
    if (LIFT && this.nav.path([W / 2 - 0.75, 0], [0, 0]) === null) console.warn('the lift is blocked on', d.id);
  }
  // who sits where: [{id, seat, keep}] in order, the first is the lead. Returns id -> {own, rest}
  // keep: the seat was fixed by the app, not by the user. was: id -> key of the rest place before
  allot(list, was = new Map()) {
    const used = new Set(), out = new Map(), by = new Map(this.seats.map((s) => [s.key, s])), take = (s) => { used.add(s.key); return s; }, next = (f) => { const s = f(); return s && take(s); };
    const work = this.seats.filter((s) => s.desk).sort((a, b) => (b.lead || 0) - (a.lead || 0)), rest = this.seats.filter((s) => !s.desk);
    for (const m of list) { const s = by.get(m.seat); if (s && !used.has(s.key)) out.set(m.id, { own: take(s) }); }
    const left = []; for (const m of list) { if (out.has(m.id)) continue; const s = next(() => work.find((q) => !used.has(q.key))); if (s) out.set(m.id, { own: s }); else left.push(m); }
    for (const m of left) { const s = next(() => rest.findLast((q) => !used.has(q.key) && q.kind === 'sit')); if (s) out.set(m.id, { own: s }); }
    const none = left.filter((m) => !out.has(m.id)); if (none.length) { const sp = this.nav.spots(none.length, this.seats); none.forEach((m, k) => { const p = sp[k] || { x: (k % 7) * 0.8 - 2.4, z: 0.6 * (k % 3) }; out.set(m.id, { own: { key: 'free:' + k, kind: 'stand', sit: false, desk: false, x: p.x, z: p.z, ry: k * 1.7, clips: ['idle_neutral_01', 'idle_look_around_01', 'idle_neutral_03'] } }); }); }
    const go = list.filter((m, k) => { const o = out.get(m.id); o.rest = null; return k && o.own.desk && (m.keep || !by.get(m.seat)); });
    for (const m of go) { const s = by.get(was.get(m.id)); if (s && !s.desk && !used.has(s.key)) out.get(m.id).rest = take(s); }
    for (const m of go) { const o = out.get(m.id); if (!o.rest) o.rest = next(() => rest.find((q) => !used.has(q.key))) || null; } return out;
  }
}
