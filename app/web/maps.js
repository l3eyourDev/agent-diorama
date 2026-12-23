// Maps as data: make one from a template, check one that comes from a file, and decide who is on which floor.
import { BASES } from './templates.js';
import { t, pick, same } from './i18n.js';
export const FORMAT = 'agent-diorama-map', MAXF = 8;
const num = (v, lo, hi, d) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d), r2 = (v) => Math.round(v * 100) / 100, col = (v, d) => (Number.isInteger(v) && v >= 0 && v <= 0xffffff ? v : d);
export const str = (v, n, d = '') => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, ' ').trim().slice(0, n) : d);
const id = (v, d) => (typeof v === 'string' && /^[a-zA-Z0-9_-]{1,48}$/.test(v) ? v : d), mat = (v, d) => (typeof v === 'string' && /^[a-z0-9_]{1,40}$/.test(v) ? v : d), oneOf = (v, l) => (l.includes(v) ? v : l[0]), list = (v, n) => (Array.isArray(v) ? v.slice(0, n) : []);
const surf = (s, m, c) => ({ mat: mat(s?.mat, m), color: col(s?.color, c) });
// Only known fields with sane values pass. Everything else in a shared file is dropped.
export function cleanMap(m, keepId) {
  if (!m || typeof m !== 'object' || m.format !== FORMAT || !Array.isArray(m.floors) || !m.floors.length) return null; const s = m.shell || {}, base = oneOf(m.base, Object.keys(BASES)), w = r2(num(s.w, 8, 32, 20)), d = r2(num(s.d, 7, 20, 14)), seen = new Set();
  const uid = (v, p, k) => { let i = id(v, p + k); while (seen.has(i)) i = p + k + '-' + seen.size; seen.add(i); return i; };
  const out = { format: FORMAT, version: 1, id: id(keepId || m.id, base), base, name: str(m.name, 60), scene: oneOf(m.scene, ['park', 'lawn', 'plain']), shell: { w, d, style: oneOf(s.style, ['office', 'brick', 'cafe', 'home']), wall: surf(s.wall, 'white_plaster_02', 0xe4e0d8), trim: col(s.trim, 0x9a7350), sign: str(s.sign, 40), roof: oneOf(s.roof, ['garden', 'flat', 'none']) }, floors: [] };
  out.floors = list(m.floors, MAXF).map((f, k) => {
    f = f && typeof f === 'object' ? f : {}; seen.clear(); const items = list(f.items, 500).map((i, q) => {
      if (!i || typeof i.t !== 'string' || !/^[a-z0-9-]{1,40}(\/[a-z0-9_-]{1,40})?$/.test(i.t)) return null; const o = { id: uid(i.id, 'i', q), t: i.t, x: r2(num(i.x, -w / 2, w / 2, 0)), z: r2(num(i.z, -d / 2, d / 2, 0)), r: Math.round(num(i.r, -3600, 3600, 0)) % 360 };
      if (Number.isInteger(i.c)) o.c = Math.min(0xffffff, Math.max(0, i.c)); if (Number.isInteger(i.v)) o.v = Math.min(99, Math.max(0, i.v)); for (const [n, hi] of [['w', 20], ['d', 20], ['y', 3]]) if (typeof i[n] === 'number') o[n] = r2(num(i[n], n === 'y' ? 0 : 0.2, hi, 1)); return o;
    }).filter(Boolean); seen.clear();
    return { id: 'f' + (k + 1), name: str(f.name, 40), wall: surf(f.wall, 'white_plaster_02', 0xf3efe7), ground: surf(f.ground, 'wood_floor', 0xffffff), cloth: col(f.cloth, 0x39424e), rooms: list(f.rooms, 30).map((r, q) => (r && typeof r === 'object' ? { id: uid(r.id, 'r', q), name: same('r.', str(r.name, 40)), x: r2(num(r.x, -w / 2, w / 2, 0)), z: r2(num(r.z, -d / 2, d / 2, 0)), w: r2(num(r.w, 0.5, w, 3)), d: r2(num(r.d, 0.5, d, 3)), mat: r.mat ? mat(r.mat, 'wood_floor') : '', color: col(r.color, 0xffffff) } : null)).filter(Boolean), items };
  });
  // floor ids of the saved file stay, so places keep pointing at them
  const ids = list(m.floors, MAXF).map((f, k) => id(f?.id, 'f' + (k + 1))); if (new Set(ids).size === ids.length) out.floors.forEach((f, k) => { f.id = ids[k]; }); return out;
}
// the first section sits at the top, like the boss floor of an office
export const floorOf = (floors, k, secId, places) => { const p = places?.sections?.[secId], i = floors.findIndex((f) => f.id === p); if (i >= 0) return i;
  const on = floors.map((f, n) => (f.items && !f.items.length ? -1 : n)).filter((n) => n >= 0), l = on.length ? on : floors.map((f, n) => n); return l[l.length - 1 - (k % l.length)]; };   // an empty floor gets nobody by itself
export function makeMap(base, groups, places) {      // groups: [{id, n}]
  const B = BASES[base] || BASES.tower, n = B.floors ? B.floors(groups.length) : 1, ids = Array.from({ length: n }, (_, k) => ({ id: 'f' + (k + 1) })), cnt = ids.map(() => 0); groups.forEach((g, k) => { cnt[floorOf(ids, k, g.id, places)] += g.n; });
  return { format: FORMAT, version: 1, id: base, base: BASES[base] ? base : 'tower', name: '', ...B.make(cnt) };
}
export const mapName = (m) => m.name || pick(BASES[m.base].n);
export function floorNames(map, groups, places) {    // '' = the names of the teams that sit there
  const on = map.floors.map(() => []); groups.forEach((g, k) => { if (g.n) on[floorOf(map.floors, k, g.id, places)].push(g.name); });
  return map.floors.map((f, k) => f.name || (on[k].length ? on[k].slice(0, 2).join(' + ') + (on[k].length > 2 ? ' …' : '') : t('floor', k + 1)));
}
// "Desk 3", "Chair 12": the same names in the picture and in the settings list. Returns seat key -> name
export function seatNames(items, seats, nameOf) { const ty = new Map(items.map((i) => [i.id, i.t])), cnt = {}, out = new Map(); for (const s of seats) { const n = nameOf(ty.get(s.key.split(':')[0])); cnt[n] = (cnt[n] || 0) + 1; out.set(s.key, `${n} ${cnt[n]}`); } return out; }
export const newId = (p = 'm') => p + '-' + Array.from(crypto.getRandomValues(new Uint8Array(5)), (b) => b.toString(16).padStart(2, '0')).join('');
