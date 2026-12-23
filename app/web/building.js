// The building shell, made from the map: slabs, facade in four styles, roof, and the lift tower when there is more than one floor.
// Floors count from the ground: index 0 is the ground floor.
import * as THREE from 'three';
import { M, C, box, rbox, cyl, Batch, mtx, parts, scatter } from './kit.js';

export const H = 3.2, FH = 3.7, LOW = 0.32;                   // metres, FH = floor to floor
export let W = 20, D = 14, LIFT = null;                       // size of this map, LIFT stays null in a one-floor map
export const AT = new THREE.Vector3(0, 0, -22);               // where the building stands: the front is always at z = -15
export function setShell(map) {
  W = map.shell.w; D = map.shell.d; AT.z = -15 - D / 2; const e = W / 2;
  LIFT = map.floors.length > 1 ? { x: e + 1.35, door: e - 0.1, button: [e - 0.23, 1.16, 0.97] } : null;
}
const T = 0.2;
const white = () => C(0xf4f2ec, 0.55), dark = () => C(0x24282d, 0.45, 0.4), steel = () => C(0xc9cdd2, 0.26, 0.95), stone = () => M('granite_tile', 1.2, { color: 0xb4aea3 });

// ops: [{x, w, y0, y1, kind}] along local x, outside is +z
function wall(b, L, h, ops, clip, mOut, IN) {
  const seg = (x0, x1, y0, y1) => { y1 = Math.min(y1, clip); if (x1 - x0 < 0.01 || y1 - y0 < 0.01) return; b.add(new THREE.BoxGeometry(x1 - x0, y1 - y0, T * 0.6), mOut, (x0 + x1) / 2, (y0 + y1) / 2, T * 0.2); b.add(new THREE.BoxGeometry(x1 - x0, y1 - y0, T * 0.4), IN, (x0 + x1) / 2, (y0 + y1) / 2, -T * 0.3); };
  let x = -L / 2; for (const o of [...ops].sort((p, q) => p.x - q.x)) { seg(x, o.x - o.w / 2, 0, h); seg(o.x - o.w / 2, o.x + o.w / 2, 0, o.y0); seg(o.x - o.w / 2, o.x + o.w / 2, o.y1, h); x = o.x + o.w / 2; } seg(x, L / 2, 0, h);
}
function win(b, o, F, glass) {
  const w = o.w, h = o.y1 - o.y0, y = o.y0, f = 0.06, bar = (bw, bh, bx, by, bd = 0.15) => b.add(box(bw, bh, bd), F, o.x + bx, y + by, 0.02);
  bar(w, f, 0, f / 2); bar(w, f, 0, h - f / 2); bar(f, h, -w / 2 + f / 2, h / 2); bar(f, h, w / 2 - f / 2, h / 2); const n = Math.max(1, Math.round(w / 1.3)); for (let i = 1; i < n; i++) bar(0.045, h, -w / 2 + (w * i) / n, h / 2, 0.1);
  if (o.kind === 'door') { for (const s of [-1, 1]) b.add(cyl(0.018, 0.018, 1.1, 8), steel(), o.x + s * 0.12, y + 1.15, 0.13); bar(w, 0.05, 0, 2.25, 0.1); } else { bar(w, 0.05, 0, 0.55, 0.08); b.add(box(w + 0.1, 0.05, 0.3), white(), o.x, y - 0.02, 0.06); }
  b.add(box(w - 0.06, h - 0.06, 0.02), glass, o.x, y + h / 2, 0);
}
const sides = () => [{ n: [0, 0, 1], ry: 0, L: W, at: [0, D / 2 - T / 2] }, { n: [1, 0, 0], ry: Math.PI / 2, L: D, at: [W / 2 - T / 2, 0] }, { n: [0, 0, -1], ry: Math.PI, L: W, at: [0, -D / 2 + T / 2] }, { n: [-1, 0, 0], ry: -Math.PI / 2, L: D, at: [-W / 2 + T / 2, 0] }];
// windows of a style: w = widest pane, gap between panes, y0..y1, fins = wooden slats between the panes
export const STYLES = {
  office: { w: 4.5, gap: 0.44, y0: 0.3, y1: 2.85, frame: 0x24282d, fins: 1, wall: { mat: 'white_plaster_02', color: 0xe4e0d8 }, trim: 0x9a7350 },
  brick: { w: 2.5, gap: 0.75, y0: 0.85, y1: 2.8, frame: 0x1f2326, wall: { mat: 'red_brick_03', color: 0xa86a52 }, trim: 0x3a3f45 },
  cafe: { w: 3.0, gap: 0.3, y0: 0.5, y1: 2.75, frame: 0x2f4a43, awning: 1, wall: { mat: 'oak_veneer_01', color: 0x6d5140 }, trim: 0x2f4a43 },
  home: { w: 1.9, gap: 1.0, y0: 0.9, y1: 2.55, frame: 0xf4f2ec, wall: { mat: 'weathered_plank_siding', color: 0xcfd6d8 }, trim: 0xf4f2ec },
};
const TILE = { white_plaster_02: 2.2, beige_wall_001: 2.4, red_brick_03: 1.6, oak_veneer_01: 1.6, walnut_veneer: 1.6, weathered_plank_siding: 2.2, exterior_wall_cladding_02: 2.2 };
export const WALLS = Object.keys(TILE);
export const wallMat = (w, inside) => M(TILE[w.mat] ? w.mat : 'white_plaster_02', TILE[w.mat] || 2.2, w.mat === 'white_plaster_02' || !TILE[w.mat] ? { color: w.color, ns: inside ? 0.3 : 0.45, flat: 1 } : w.color === 0xffffff ? { ns: 0.7 } : { color: w.color, ns: 0.7 });
function openings(k, L, st, lobby, lift) {                    // where the windows and doors of a side go
  const out = [], fill = (x0, x1) => { const len = x1 - x0; if (len < 0.9) return; const n = Math.max(1, Math.ceil((len + st.gap) / (st.w + st.gap))), w = (len - st.gap * (n - 1)) / n; for (let i = 0; i < n; i++) out.push({ x: x0 + w / 2 + i * (w + st.gap), w, y0: st.y0, y1: st.y1 }); };
  const e = L / 2 - 0.38;
  if (k === 2) { const n = Math.max(1, Math.floor(L / 5)); for (let i = 0; i < n; i++) out.push({ x: -L / 2 + (L / n) * (i + 0.5), w: 1.7, y0: 1.0, y1: 2.75 }); return out; }  // the back is mostly wall, for shelves and pictures
  if (k === 0 && lobby) { out.push({ x: 0, w: 2.4, y0: 0.02, y1: 2.7, kind: 'door' }); fill(-e, -1.55); fill(1.55, e); return out; }
  if (k === 1 && lift) { out.push({ x: 0, w: 1.4, y0: 0, y1: 2.36, kind: 'lift' }); fill(-e, -1.75); fill(1.75, e); return out; }
  fill(-e, e); return out;
}
export function signTexture(text, fg = '#ffffff', bg = '#26323f', w = 1536, h = 192, px = 104) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); if (bg) { g.fillStyle = bg; g.fillRect(0, 0, w, h); } g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
  let s = px; do { g.font = `700 ${s}px "Leelawadee UI","Segoe UI",sans-serif`; s -= 3; } while (g.measureText(text).width > w * 0.93 && s > 30); g.fillText(text, w / 2, h * 0.52); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; return t;
}
const smooth = (k) => k * k * (3 - 2 * k);

export async function building(scene, map, names) {
  const n = map.floors.length, floors = [], sh = map.shell, st = STYLES[sh.style] || STYLES.office, SIDES = sides(), hasLift = !!LIFT;
  const glow = { walls: [] };                       // materials that get brighter at night
  const root = new THREE.Group(); root.position.copy(AT); scene.add(root); const glassMat = (c, o) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.05, metalness: 0.6, envMapIntensity: 1.3, transparent: true, opacity: o, depthWrite: false });
  const G0 = glassMat(0x6f8896, 0.5), mOut = wallMat(sh.wall), IN = new THREE.MeshStandardMaterial(), fin = M('oak_veneer_01', 1.6, { color: sh.trim, rot: Math.PI / 2 }), frame = C(st.frame, 0.45, 0.3);
  IN.map = IN.normalMap = mOut.normalMap;           // stands for the inner wall; every floor puts its own material here
  const lift = {};
  // ---- facade pieces, built once and shared by the floors
  const make = (k, low, lobby) => {
    const s = SIDES[k], g = new THREE.Group(), b = new Batch(), ops = openings(k, s.L, st, lobby, hasLift);
    b.at(s.at[0], 0, s.at[1], s.ry, () => {
      if (low) { wall(b, s.L, H, ops.map((o) => ({ ...o, y0: o.kind ? 0 : LOW })), LOW, mOut, IN); const cap = C(0x3a4149, 0.7), dr = ops.find((o) => o.kind), cut = (x0, x1) => b.add(box(x1 - x0, 0.03, T + 0.02), cap, (x0 + x1) / 2, LOW + 0.015, 0); if (dr) { cut(-s.L / 2, dr.x - dr.w / 2); cut(dr.x + dr.w / 2, s.L / 2); } else cut(-s.L / 2, s.L / 2); return; }
      wall(b, s.L, H, ops, 99, mOut, IN); ops.forEach((o) => o.kind !== 'lift' && win(b, o, frame, G0));
      if (st.awning && k === 0) for (const o of ops) { const w = o.w + 0.1, c = Math.round(w / 0.3); for (let q = 0; q < c; q++) b.add(box(w / c, 0.03, 1.05), C(q % 2 ? 0xf6f1e6 : sh.trim, 0.85), o.x - w / 2 + (w / c) * (q + 0.5), 2.86, 0.58, 0, 0.32); }
      if (!st.fins) return;
      const e = s.L / 2; let x = -e; for (const o of [...ops].sort((p, q) => p.x - q.x)) { const x1 = o.x - o.w / 2; if (x1 - x > 0.7 && !(k === 1 && Math.abs(x + x1) < 4)) for (let q = x + 0.12; q < x1 - 0.06; q += 0.16) b.add(box(0.07, H, 0.09), fin, q, H / 2, T * 0.72); x = o.x + o.w / 2; } if (e - x > 0.7) for (let q = x + 0.12; q < e - 0.06; q += 0.16) b.add(box(0.07, H, 0.09), fin, q, H / 2, T * 0.72);
    }); b.build(g); return g;
  };
  const lib = {}, piece = (k, low, lobby, glass, mi) => { const key = [k, low, k === 0 && lobby].join(), g = (lib[key] = lib[key] || make(k, low, lobby)).clone(); g.traverse((o) => { if (o.material === G0) o.material = glass; else if (o.material === IN) o.material = mi; }); return g; };

  // ---- slab with ceiling and lights (each floor carries the ceiling of the floor below)
  const slabT = new THREE.Group(), ceilT = new THREE.Group(); { const b = new Batch(), lamp = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff1dc, emissiveIntensity: 1.5 }), ceil = new THREE.MeshStandardMaterial({ color: 0xf2f0ea, roughness: 0.9, emissive: 0xfff3e2, emissiveIntensity: 0.34 }); Object.assign(glow, { lamp, ceil });
    b.add(box(W + 0.44, 0.44, D + 0.44), white(), 0, -0.23, 0); b.add(box(W + 0.5, 0.05, D + 0.5), C(0x9a8f80, 0.4, 0.7), 0, -0.035, 0); b.add(box(W + 0.5, 0.04, D + 0.5), C(0x9a8f80, 0.4, 0.7), 0, -0.43, 0); b.build(slabT);
    b.add(box(W - 0.3, 0.03, D - 0.3), ceil, 0, -0.47, 0); for (let z = -D / 2 + 1.7; z < D / 2 - 1; z += 2.65) for (let x = -W / 2 + 2.2; x < W / 2 - 1; x += 2.6) b.add(box(1.35, 0.03, 0.2), lamp, x, -0.485, z); for (let x = -W / 2 + 1; x < W / 2 - 0.7; x += 1.3) b.add(box(0.012, 0.006, D - 0.4), C(0xb9b6ae, 0.9), x + 0.65, -0.487, 0); b.build(ceilT, { cast: false }); }
  const colT = new THREE.Group(); { const b = new Batch(); for (const x of [-W / 2 + 0.25, W / 2 - 0.25]) b.add(rbox(0.26, H, 0.26, 0.03), white(), x, H / 2, D / 2 - 0.14); b.build(colT); }

  // ---- lift tower, one glass section per floor
  const X0 = W / 2 + 0.02, X1 = W / 2 + 2.72, ZW = 1.5, E = W / 2, towT = new THREE.Group(); if (hasLift) { const b = new Batch(), gl = glassMat(0xbcd6e2, 0.16), fr = C(0x3a4047, 0.35, 0.75), xm = (X0 + X1) / 2;
    for (const x of [X0 + 0.07, X1]) for (const z of [-ZW, ZW]) b.add(box(0.14, FH, 0.14), fr, x, FH / 2 - 0.46, z); for (const z of [-ZW, ZW]) { b.add(box(X1 - X0, 0.12, 0.12), fr, xm, -0.23, z); b.add(box(X1 - X0, 0.06, 0.06), fr, xm, FH / 2 - 0.3, z); b.add(box(X1 - X0 - 0.1, FH - 0.1, 0.02), gl, xm, FH / 2 - 0.46, z); }
    b.add(box(0.12, 0.12, ZW * 2), fr, X1, -0.23, 0); b.add(box(0.06, 0.06, ZW * 2), fr, X1, FH / 2 - 0.3, 0); b.add(box(0.02, FH - 0.1, ZW * 2 - 0.1), gl, X1, FH / 2 - 0.46, 0); for (const z of [-1.2, 1.2]) b.add(box(0.06, FH, 0.05), steel(), X1 - 0.12, FH / 2 - 0.46, z);
    // portal on the corridor side
    b.add(box(0.36, 0.04, 1.44), steel(), E, 0.004, 0); for (const z of [-0.79, 0.79]) b.add(box(0.3, 2.5, 0.18), steel(), E - 0.07, 1.25, z); b.add(box(0.3, 0.2, 1.76), steel(), E - 0.07, 2.46, 0); b.add(box(0.06, 0.22, 0.13), C(0x2c3138, 0.4, 0.6), E - 0.21, 1.14, 0.98);
    b.build(towT); }
  const doorG = rbox(0.035, 2.34, 0.7, 0.006), doorM = C(0xd2d6da, 0.22, 0.95);
  const dispC = document.createElement('canvas'); dispC.width = 256; dispC.height = 96; const disp = new THREE.CanvasTexture(dispC); disp.colorSpace = THREE.SRGBColorSpace; const dispM = new THREE.MeshBasicMaterial({ map: disp, toneMapped: false });
  const drawDisp = (t) => { const g = dispC.getContext('2d'); g.fillStyle = '#0a0f14'; g.fillRect(0, 0, 256, 96); g.fillStyle = '#ffb347'; g.font = '700 74px "Segoe UI",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, 128, 52); disp.needsUpdate = true; };

  for (let i = 0; i < n; i++) {
    const g = new THREE.Group(), y = i * FH; g.position.y = y; root.add(g); const lobby = i === 0, glass = G0.clone(), mi = wallMat(map.floors[i].wall, true).clone(); glow.walls.push(mi);
    const F = { g, y, glass, wall: mi, cols: colT.clone(), doors: [], no: i + 1, inside: new THREE.Group() };
    F.sides = SIDES.map((s, k) => { const full = piece(k, false, lobby, glass, mi), low = piece(k, true, lobby, glass, mi); low.visible = false; g.add(full, low); return { n: new THREE.Vector3(...s.n), full, low }; });
    g.add(slabT.clone(), F.cols, F.inside); if (!lobby) g.add(ceilT.clone());
    if (hasLift) {
      g.add(towT.clone()); F.doors = [-1, 1].map((s) => { const d = new THREE.Mesh(doorG, doorM); d.position.set(E + 0.03, 1.19, s * 0.352); d.castShadow = d.receiveShadow = true; g.add(d); return d; });
      F.btn = new THREE.MeshStandardMaterial({ color: 0xdfe3e6, roughness: 0.3, emissive: 0xffa02e, emissiveIntensity: 0 }); const bt = new THREE.Mesh(cyl(0.024, 0.024, 0.02, 20), F.btn); bt.rotation.z = Math.PI / 2; bt.position.set(...LIFT.button); g.add(bt);
      const ds = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.16), dispM); ds.position.set(E - 0.225, 2.46, 0); ds.rotation.y = -Math.PI / 2; g.add(ds);
      F.plate = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 0.4), new THREE.MeshStandardMaterial({ roughness: 0.55 })); F.plate.position.set(-W / 2 + 3.4, -0.23, D / 2 + 0.226); g.add(F.plate);
    }
    F.name = (t) => { if (!F.plate) return; F.plate.material.map?.dispose(); F.plate.material.map = signTexture(`${F.no}   ${t}`, '#3b3f46', '#f1efe9', 1536, 96, 74); F.plate.material.needsUpdate = true; };
    F.name(names[i]); floors.push(F);
  }

  // ---- ground: plinth, steps, glass canopy
  { const b = new Batch(); b.add(box(W + (hasLift ? 4.4 : 0.7), 0.16, D + 0.6), stone(), hasLift ? 1.8 : 0, -0.081, 0); b.add(box(7, 0.12, 2.4), stone(), 0, -0.06, D / 2 + 1.2); b.add(box(7.6, 0.06, 2.9), stone(), 0, -0.11, D / 2 + 1.45); b.add(rbox(2.2, 0.02, 1.0, 0.01), C(0x4a4038, 1), 0, 0.012, D / 2 + 0.85);
    if (n > 1 && !st.awning) { b.add(box(6.4, 0.05, 2.5), C(0xbcd6e2, 0.05, 0.3, { transparent: true, opacity: 0.35 }), 0, 3.32, D / 2 + 1.3); for (const x of [-3.1, 0, 3.1]) b.add(box(0.08, 0.12, 2.5), dark(), x, 3.26, D / 2 + 1.3); b.add(box(6.5, 0.14, 0.08), dark(), 0, 3.28, D / 2 + 2.55); }
    if (n === 1 && sh.sign) { const m = new THREE.MeshStandardMaterial({ map: signTexture(sh.sign, '#fff6e6', '#2a3642', 1024, 256, 120), roughness: 0.4, emissive: 0xffffff, emissiveIntensity: 0.25 }); m.emissiveMap = m.map; glow.sign = m; const s = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.6, 0.06), [0, 0, 0, 0, 1, 0].map((f) => (f ? m : dark()))); s.position.set(-3.1, 0.75, D / 2 + 1.5); s.castShadow = true; root.add(s); for (const x of [-4.1, -2.1]) b.add(box(0.06, 1.0, 0.05), dark(), x, 0.4, D / 2 + 1.46); }
    b.build(root); }

  // ---- roof: garden, flat or none (a one-floor map is always open from above)
  const roof = new THREE.Group(); roof.position.y = n * FH; root.add(roof);
  if (n > 1) { roof.add(slabT.clone(), ceilT.clone()); const b = new Batch(), deck = M('weathered_plank_siding', 2, { color: 0xb08a62 }), oak = M('oak_veneer_01', 1.4, { color: 0xa36f43 }), rail = C(0xbfd8e6, 0.05, 0.1, { transparent: true, opacity: 0.28 }), garden = sh.roof === 'garden', hw = W / 2, hd = D / 2;
    b.add(box(W, 0.06, D), M('concrete_pavers', 2, { color: 0xb4b1ab }), 0, 0.02, 0);
    for (const [w, d, x, z] of [[W, 0.05, 0, hd], [W, 0.05, 0, -hd], [0.05, D, -hw, 0], [0.05, D, hw, 0]]) { b.add(box(w, garden ? 0.95 : 0.5, d), garden ? rail : mOut, x, garden ? 0.52 : 0.27, z); b.add(box(w + 0.04, 0.05, d + 0.04), dark(), x, garden ? 1.02 : 0.54, z); }
    const px = Math.max(0, Math.floor((hw - 1.4) / 2)); for (let q = 0; q < px * 2; q++) { const x = 1.6 + (q % px) * 2, z = 1.2 - hd + 1 + (q >= px ? 2.6 : 0); if (z > hd - 4 && garden) continue; b.add(box(1.9, 0.05, 1.5), C(0x10233f, 0.15, 0.6), x, 0.62, z, 0, 0.42); for (let k = -2; k <= 2; k++) b.add(box(0.012, 0.055, 1.5), C(0xaab4c0, 0.3, 0.8), x + k * 0.36, 0.622, z, 0, 0.42); b.add(box(1.7, 0.4, 0.05), dark(), x, 0.3, z - 0.45); }
    for (const x of [1.8 - hw, 4.1 - hw]) { b.add(rbox(1.8, 1.1, 1.3, 0.04), C(0xd4d7d9, 0.5, 0.4), x, 0.6, 2 - hd); b.add(cyl(0.45, 0.45, 0.08, 28), dark(), x, 1.18, 2 - hd); for (let k = 0; k < 7; k++) b.add(box(1.5, 0.03, 0.02), C(0x8c9297, 0.5, 0.5), x, 0.3 + k * 0.11, 2.66 - hd); }
    if (hasLift) { b.add(box(X1 - X0 + 0.2, 1.3, ZW * 2 + 0.2), mOut, (X0 + X1) / 2 + 0.02, 0.45, 0); b.add(box(X1 - X0 + 0.5, 0.12, ZW * 2 + 0.5), dark(), (X0 + X1) / 2 + 0.02, 1.14, 0); }
    const bush = [], sets = [];
    if (garden) { const gw = Math.min(11, W - 5), gx = -hw + 0.9 + gw / 2, zc = hd - 3.6;
      b.add(box(gw, 0.06, 5.6), deck, gx, 0.07, zc); const pw = Math.min(7, gw - 1.5); for (let x = -pw / 2; x <= pw / 2; x += 0.45) b.add(box(0.07, 0.14, 4.4), oak, gx + x, 2.75, zc); for (const z of [-2, 2]) { b.add(box(pw + 0.6, 0.16, 0.12), oak, gx, 2.62, zc + z); for (const x of [-pw / 2 - 0.1, pw / 2 + 0.1]) b.add(box(0.15, 2.6, 0.15), oak, gx + x, 1.3, zc + z); }
      const bed = (x, z, w, d) => { b.add(rbox(w, 0.55, d, 0.03), C(0x4c5560, 0.7), x, 0.3, z); b.add(box(w - 0.1, 0.03, d - 0.1), C(0x33251a, 1), x, 0.57, z); for (let q = 0.4; q < Math.max(w, d) - 0.2; q += 0.55) bush.push(w > d ? mtx(x - w / 2 + q, 0.55, z, q * 3, 0, 0, 1.5) : mtx(x, 0.55, z - d / 2 + q, q * 3, 0, 0, 1.4)); };
      bed(hw - 3.4, hd - 1.3, 5.2, 0.7); bed(-hw + 0.6, zc, 0.6, 5.4); sets.push(mtx(gx - pw / 4, 0.1, zc, 0.4), mtx(gx + pw / 4, 0.1, zc + 0.1, 1.5)); }
    if (sh.sign) { const w = Math.min(9.4, W * 0.5), sm = new THREE.MeshStandardMaterial({ map: signTexture(sh.sign, '#fff6e6', '#2a3642', 2048, 220, 150), roughness: 0.4, emissive: 0xffffff, emissiveIntensity: 0.25 }); sm.emissiveMap = sm.map; glow.sign = sm; const s = new THREE.Mesh(new THREE.BoxGeometry(w, 1.0, 0.1), [0, 0, 0, 0, 1, 0].map((f) => (f ? sm : dark()))), sx = hw - 0.7 - w / 2; s.position.set(sx, 1.55, hd - 0.5); s.castShadow = true; roof.add(s); for (const x of [-0.42, 0, 0.42]) b.add(box(0.09, 1.1, 0.09), dark(), sx + x * w, 0.55, hd - 0.56); }
    b.build(roof);
    const put = async (id, list, f) => { if (list.length) try { scatter(await parts(id, f), list, roof); } catch (e) { console.warn('model', id, e.message); } };
    await Promise.all([put('calathea_orbifolia_01', bush, /_a\b|_a\|/), put('outdoor_table_chair_set_01', sets)]); }
  if (!hasLift) return { root, floors, roof, lift: null, car: null, glow };

  // ---- lift car
  const car = new THREE.Group(), carDoors = []; car.position.x = LIFT.x; root.add(car); { const b = new Batch(), gl = C(0xd3e6ee, 0.05, 0.1, { transparent: true, opacity: 0.14, depthWrite: false }), pan = M('walnut_veneer', 1.2, { color: 0x86624a });
    b.add(box(2.2, 0.14, 2.36), C(0x50565d, 0.5, 0.6), 0, -0.05, 0); b.add(box(2.12, 0.02, 2.26), M('marble_01', 1.4, { color: 0xd8d2c6, roughness: 0.4 }), 0, 0.022, 0); b.add(box(2.2, 0.14, 2.36), C(0x50565d, 0.5, 0.6), 0, 2.62, 0); for (const z of [-0.6, 0.6]) b.add(box(1.7, 0.03, 0.22), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff0d8, emissiveIntensity: 2.2 }), 0, 2.535, z);
    for (const x of [-1.07, 1.07]) for (const z of [-1.15, 1.15]) b.add(box(0.06, 2.6, 0.06), steel(), x, 1.3, z); b.add(box(2.1, 2.5, 0.015), gl, 0, 1.3, 1.16); b.add(box(0.015, 2.5, 2.3), gl, 1.09, 1.3, 0); b.add(box(2.1, 2.5, 0.03), pan, 0, 1.3, -1.16); for (const z of [-1.08, 1.08]) b.add(cyl(0.018, 0.018, 2.0, 12), steel(), 0, 0.95, z, 0, 0, Math.PI / 2); b.add(cyl(0.018, 0.018, 2.1, 12), steel(), 1.03, 0.95, 0, 0, Math.PI / 2);
    for (const z of [-0.92, 0.92]) b.add(box(0.05, 2.5, 0.42), steel(), -1.07, 1.28, z); b.add(box(0.05, 0.16, 1.5), steel(), -1.07, 2.46, 0); b.add(box(0.03, 0.42, 0.16), C(0x2c3138, 0.4, 0.6), -1.03, 1.2, 0.92); for (let k = 0; k < 6; k++) b.add(cyl(0.02, 0.02, 0.02, 14), C(0xf3f4f5, 0.4), -1.01, 1.05 + k * 0.06, 0.92, 0, 0, Math.PI / 2);
    for (const z of [-0.12, 0.12]) b.add(cyl(0.012, 0.012, 1.0, 8), C(0x33383d, 0.4, 0.8), 0, 3.15, z); b.build(car); }
  for (const s of [-1, 1]) { const d = new THREE.Mesh(doorG, doorM); d.position.set(-1.13, 1.19, s * 0.352); d.castShadow = true; car.add(d); carDoors.push(d); }

  // ---- lift control: at = floor index the car stands on, open = 0..1
  Object.assign(lift, { car, at: 0, open: 0, dir: 0, queue: [], idle: 0, y: 0,
    show() { const k = smooth(this.open) * 0.655; carDoors.forEach((d, q) => { d.position.z = (q ? 1 : -1) * (0.352 + k); }); floors.forEach((f, i) => f.doors.forEach((d, q) => { d.position.z = (q ? 1 : -1) * (0.352 + (i === this.at ? k : 0)); })); },
    label() { const f = 1 + Math.round(this.y / FH), t = (this.dir ? (this.dir > 0 ? '▲ ' : '▼ ') : '') + f; if (t !== this.txt) drawDisp(this.txt = t); },
    * doors(to) { while (this.open !== to) { const dt = yield; this.open = to ? Math.min(1, this.open + dt / 1.1) : Math.max(0, this.open - dt / 1.2); this.show(); } },
    * move(i) { if (i === this.at) return; yield* this.doors(0); const y0 = this.y, y1 = floors[i].y, d = Math.abs(y1 - y0), T = 1.6 + d / 2.4; this.dir = Math.sign(y1 - y0); let t = 0; while (t < T) { t = Math.min(T, t + (yield)); const k = t / T; this.y = y0 + (y1 - y0) * (k * k * k * (k * (k * 6 - 15) + 10)); car.position.y = this.y; this.label(); } this.at = i; this.y = y1; car.position.y = y1; this.dir = 0; this.label(); },
    update(dt) { if (!this.queue.length && this.open > 0) { this.idle += dt; if (this.idle > 0.8) { this.open = Math.max(0, this.open - dt / 1.2); this.show(); } } else this.idle = 0; } });
  lift.label(); lift.show();
  return { root, floors, roof, lift, car, glow };
}
