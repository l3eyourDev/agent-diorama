// The furniture catalogue: what every piece looks like, how much floor it needs, and where people use it.
// Sizes are metres. A piece stands with its middle on 0,0 and its front towards +z.
import * as THREE from 'three';
import { M, C, box, rbox, cyl, ball, mtx, rnd, loadModel } from './kit.js';
import stations from './stations.js';

export const DESK_Y = 0.735;
const oak = (c = 0xc79a6b) => M('oak_veneer_01', 1.5, { color: c }), walnut = (c = 0x7d5338) => M('walnut_veneer', 1.5, { color: c });
const steel = () => C(0xc4c9cf, 0.28, 0.9), black = () => C(0x1b1e22, 0.5, 0.1), wht = () => C(0xf3f3f1, 0.45);
const glassM = () => C(0xcfe4ec, 0.04, 0.05, { transparent: true, opacity: 0.16, depthWrite: false, envMapIntensity: 1.3 });
const lampM = () => C(0xfff1d6, 0.5, 0, { emissive: 0xffd9a0, emissiveIntensity: 1.1 });
const MUGS = [0xffffff, 0xd9534f, 0x2f6fb3, 0xf2b84b, 0x3f8f6b], BOOKS = [0x7a2f2f, 0x27496b, 0xd8cdb4, 0x2e5b4a, 0xc08a3e, 0x3c3f46, 0xe8e4da, 0x8a5a78];

// ---- drawn pictures: screens show a pattern, never real data
function screenTex(kind, seed) {
  const c = document.createElement('canvas'), r = rnd(seed + 5), g = c.getContext('2d');
  c.width = 512; c.height = 288;
  const f = (col, x, y, w, h) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
  if (kind === 'code') {
    f('#10161f', 0, 0, 512, 288); f('#18212d', 0, 0, 84, 288); f('#1f2a38', 0, 0, 512, 16);
    const P = ['#7fd1ff', '#c7a6ff', '#9be08a', '#ffce7a', '#e6edf5'];
    for (let y = 0; y < 22; y++) {
      let x = 98 + (r() * 4 | 0) * 14;
      for (let k = 0; k < 1 + r() * 5; k++) { const w = 12 + r() * 62; if (x + w > 500) break; f(P[r() * 5 | 0], x, 24 + y * 12, w, 5); x += w + 7; }
      if (y < 18) f('#44566c', 10 + (y % 3) * 8, 26 + y * 13, 28 + r() * 26, 4);
    }
  } else {
    f('#0f1b2b', 0, 0, 512, 288); f('#17263a', 0, 0, 512, 30);
    for (let k = 0; k < 4; k++) { f('#1c2f47', 12 + k * 125, 42, 113, 54); f(['#3ecf8e', '#4aa8ff', '#ffc14d', '#ff7d6b'][k], 22 + k * 125, 54, 44, 12); f('#5d7592', 22 + k * 125, 76, 70, 6); }
    f('#1c2f47', 12, 108, 300, 168); g.strokeStyle = '#4aa8ff'; g.lineWidth = 3; g.beginPath();
    for (let x = 24, y = 220; x < 300; x += 12) { y = Math.max(126, Math.min(262, y + (r() - 0.55) * 26)); g.lineTo(x, y); }
    g.stroke(); f('#1c2f47', 324, 108, 176, 168);
    for (let k = 0; k < 9; k++) { const h = 20 + r() * 120; f('#3ecf8e', 336 + k * 18, 266 - h, 11, h); }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
export const SCR = {};
export const scr = (k, v) => {
  if (!SCR[k + v]) { const t = screenTex(k, v); SCR[k + v] = new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0.9, roughness: 0.25 }); }
  return SCR[k + v];
};

// ---- parts used by more than one piece
function shell(w, h, t, bendX, bendY, sx = 14, sy = 12) {   // one bent sheet: seat or back of the office chair
  const g = new THREE.BoxGeometry(w, h, t, sx, sy, 1), P = g.attributes.position;
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i), u = x / (w / 2), v = y / (h / 2);
    P.setXYZ(i, x * (1 - 0.13 * Math.abs(v) ** 6), y * (1 - 0.1 * Math.abs(u) ** 6), z + bendX * u * u + bendY * Math.sin((v + 0.25) * 2.4));
  }
  g.computeVertexNormals(); return g;
}
let sheets;
function office(b, col) {                                    // office chair, front = +z
  sheets ||= { back: shell(0.47, 0.6, 0.045, 0.05, 0.028), seat: shell(0.5, 0.48, 0.07, 0.018, 0.008) };
  const fab = M('bi_stretch', 0.35, { color: col }), fr = C(0x23272c, 0.45, 0.2);
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2 + 0.3;
    b.add(rbox(0.05, 0.035, 0.31, 0.015), steel(), Math.sin(a) * 0.155, 0.095, Math.cos(a) * 0.155, a, 0.1);
    b.add(cyl(0.029, 0.029, 0.045, 14), black(), Math.sin(a) * 0.29, 0.03, Math.cos(a) * 0.29, a + 0.6, 0, Math.PI / 2);
  }
  b.add(cyl(0.024, 0.024, 0.3, 14), steel(), 0, 0.25, 0).add(cyl(0.045, 0.05, 0.12, 14), fr, 0, 0.18, 0).add(rbox(0.24, 0.05, 0.28, 0.02), fr, 0, 0.395, 0);
  b.add(sheets.seat, fab, 0, 0.44, 0.02, 0, -Math.PI / 2).add(sheets.back, fab, 0, 0.83, -0.255, 0, -0.1);
  b.add(rbox(0.05, 0.5, 0.03, 0.012), fr, 0, 0.62, -0.305, 0, -0.1).add(rbox(0.05, 0.03, 0.2, 0.012), fr, 0, 0.4, -0.2);
  for (const s of [-1, 1]) b.add(rbox(0.03, 0.23, 0.045, 0.012), fr, s * 0.285, 0.525, -0.03).add(rbox(0.07, 0.026, 0.25, 0.012), fr, s * 0.285, 0.645, 0).add(rbox(0.12, 0.025, 0.045, 0.01), fr, s * 0.235, 0.41, -0.03);
}
function wooden(b, col) {                                    // plain wooden chair
  const m = oak(col);
  b.add(rbox(0.44, 0.035, 0.43, 0.015), m, 0, 0.45, 0);
  for (const s of [-1, 1]) {
    b.add(rbox(0.036, 0.45, 0.036, 0.008), m, s * 0.185, 0.225, 0.18, 0, 0.04).add(rbox(0.036, 0.88, 0.036, 0.008), m, s * 0.185, 0.44, -0.2, 0, -0.07);
    b.add(rbox(0.024, 0.024, 0.34, 0.006), m, s * 0.185, 0.2, 0);
  }
  for (const y of [0.62, 0.74, 0.86]) b.add(rbox(0.36, 0.07, 0.018, 0.008), m, 0, y, -0.2 - (y - 0.45) * 0.07, 0, -0.07);
}
export const CHAIRS = { office, wooden };

function monitor(b, x, y, z, ry, kind, v, w = 0.62) {
  b.at(x, y, z, ry, () => {
    const h = w * 0.5625;
    b.add(rbox(0.22, 0.012, 0.17, 0.006), black(), 0, 0.006, -0.03).add(rbox(0.04, 0.3, 0.018, 0.006), black(), 0, 0.15, -0.075);
    b.add(rbox(w + 0.016, h + 0.022, 0.026, 0.01), black(), 0, 0.13 + h / 2, -0.035, 0, -0.06);
    b.put(new THREE.PlaneGeometry(w, h), scr(kind, v), mtx(0, 0.134 + h / 2, -0.0205, 0, -0.06), true);
  });
}
function laptop(b, x, y, z, v) {
  b.add(rbox(0.33, 0.014, 0.23, 0.005), C(0xb9bec4, 0.35, 0.8), x, y + 0.007, z).add(box(0.27, 0.002, 0.1), black(), x, y + 0.0155, z - 0.03);
  b.add(rbox(0.33, 0.215, 0.009, 0.004), C(0xb9bec4, 0.35, 0.8), x, y + 0.115, z - 0.147, 0, -0.3);
  b.put(new THREE.PlaneGeometry(0.31, 0.19), scr(v % 3 ? 'code' : 'dash', v % 4), mtx(x, y + 0.1165, z - 0.1405, 0, -0.3), true);
}
function keys(b, y, x = 0) {
  b.add(rbox(0.44, 0.016, 0.135, 0.006), C(0xe7e8ea, 0.5), x, y + 0.012, 0.2);
  for (let q = 0; q < 4; q++) b.add(box(0.41, 0.006, 0.024), C(0x3a4048, 0.6), x, y + 0.021, 0.155 + q * 0.03);
  b.add(new THREE.SphereGeometry(0.034, 14, 10), wht(), x + 0.36, y + 0.006, 0.2, 0, 0, 0, [0.9, 0.55, 1.6]);
}
function mug(b, x, y, z, col, a = 0) {
  const c = C(col, 0.3);
  b.at(x, y, z, a, () => b.add(cyl(0.04, 0.035, 0.09, 20), c, 0, 0.045, 0).add(cyl(0.035, 0.035, 0.002, 16), C(0x3a2417, 0.25), 0, 0.0905, 0).add(new THREE.TorusGeometry(0.026, 0.0065, 8, 18), c, -0.047, 0.046, 0));
}
function books(b, x0, x1, y, z, h, r) {
  for (let x = x0; x < x1;) { const w = 0.02 + r() * 0.026, hh = h * (0.62 + r() * 0.3); b.add(rbox(w - 0.001, hh, 0.17, 0.003), C(BOOKS[r() * 8 | 0], 0.75), x + w / 2, y + hh / 2, z); x += w; }
}
const top4 = (b, w, d, y, mat, leg, r = 0.05) => {           // table top on four legs
  b.add(rbox(w, 0.035, d, 0.01), mat, 0, y - 0.018, 0);
  for (const x of [-1, 1]) for (const z of [-1, 1]) b.add(rbox(r, y - 0.03, r, 0.01), leg, x * (w / 2 - 0.09), (y - 0.03) / 2, z * (d / 2 - 0.09));
};
const round = (b, R, y, mat) => b.add(new THREE.CylinderGeometry(R, R * 0.98, 0.035, 56), mat, 0, y - 0.018, 0).add(cyl(0.045, 0.05, y - 0.04, 20), black(), 0, y / 2, 0).add(cyl(R * 0.5, R * 0.54, 0.025, 36), black(), 0, 0.03, 0);

function paper(b, w, h, r) { for (let q = 0; q < 7; q++) b.add(box(0.18 + r() * 0.42, 0.012, 0.002), C([0x2b6cb0, 0xc0392b, 0x2f855a][q % 3], 0.9), -w * 0.26 + (q % 2) * w * 0.44, h * 0.32 - Math.floor(q / 2) * 0.19, 0.018); }

// ---- seats: where people work, sit or stand. chair = a chair that moves when they get up
const work = (z = 0.58, x = 0, o = {}) => ({ kind: 'work', x, z, ry: 180, chair: 'office', ...o });
const sit = (x, z, ry = 0, o = {}) => ({ kind: 'sit', x, z, ry, ...o });
const ring = (n, R, o = {}) => Array.from({ length: n }, (_, k) => { const a = (k / n) * 360; return { kind: 'sit', x: Math.sin((a * Math.PI) / 180) * R, z: Math.cos((a * Math.PI) / 180) * R, ry: a + 180, chair: 'office', ...o }; });
const TALK = ['gestic_talk_neutral_01', 'gestic_talk_relaxed_01'], HEAR = ['gestic_listen_neutral_01', 'gestic_listen_relaxed_01'], REST = ['idle_neutral_01', 'idle_look_around_01', 'idle_neutral_03'];

const rugM = (c) => M('wool_boucle', 0.7, { color: c }), PAL = {
  wood: [0xc79a6b, 0x7d5338, 0xe2c9a4, 0x4d3527, 0xf1efe9], cloth: [0x39424e, 0x4b6d8c, 0x7a4f42, 0x4a6b5d, 0xb5654a, 0x8d80a6], soft: [0xe6dccb, 0xc9d4dc, 0xcfd8c8, 0xe3c4ae, 0x51667d, 0xb98468], pot: [0xe9e6df, 0x4c5560, 0xc77d57, 0x35506b],
  cab: [0x35506b, 0x2f4a43, 0x4a4f57, 0xf3f3f1, 0xb5654a], metal: [0xf3f3f1, 0xc4c9cf, 0x2a2d31, 0x4b6d8c, 0xb5654a],
};
const pot = (b, c, r = 0.24, h = 0.46) => b.add(cyl(r, r * 0.78, h, 28), C(c, 0.55), 0, h / 2, 0).add(cyl(r * 0.93, r * 0.93, 0.02, 20), C(0x3b2a1d, 1), 0, h - 0.02, 0);

// n: name [th, en], s: size [w, h, d], pal: colours (the first is the normal one), top: things can stand on it at this height,
// on: it stands on a table when there is one below, flat: people walk over it, wall: hangs on a wall at height y, w: [min, max] width to stretch, fine: small, drawn only when the floor is open
export const CAT = {
  desk: { cat: 'work', n: ['โต๊ะทำงาน', 'Desk'], s: [1.5, 1.2, 0.78], pal: PAL.wood, top: DESK_Y, cloth: 1, seats: [work()], build(b, c, v) {
    const wide = 1.5;
    b.add(rbox(wide - 0.02, 0.028, 0.78, 0.008), oak(c), 0, DESK_Y - 0.014, 0);
    for (const s of [-1, 1]) { const x = s * (wide / 2 - 0.09); for (const z of [-0.3, 0.3]) b.add(rbox(0.05, 0.7, 0.05, 0.01), wht(), x, 0.355, z); b.add(rbox(0.05, 0.04, 0.6, 0.01), wht(), x, 0.69, 0).add(rbox(0.05, 0.03, 0.66, 0.01), wht(), x, 0.02, 0); }
    monitor(b, v % 2 ? -0.03 : 0, DESK_Y, -0.17, 0, v % 3 ? 'code' : 'dash', v % 4); if (v % 2) monitor(b, 0.52, DESK_Y, -0.1, -0.5, v % 3 ? 'dash' : 'code', (v + 1) % 4, 0.46);
    keys(b, DESK_Y); mug(b, -0.5, DESK_Y, 0.12, MUGS[v % 5]);
    if (v % 2 === 0) for (let k = 0; k < 3; k++) b.add(rbox(0.15 - k * 0.01, 0.026, 0.21, 0.004), C([0x7a3b3b, 0x2f5d7c, 0xc9a24b][k], 0.8), 0.58, DESK_Y + 0.014 + k * 0.027, -0.12, 0.15 * k);
    b.add(rbox(0.4, 0.52, 0.5, 0.012), wht(), -wide / 2 + 0.36, 0.28, -0.05); for (let k = 0; k < 3; k++) b.add(rbox(0.12, 0.012, 0.015, 0.004), steel(), -wide / 2 + 0.36, 0.17 + k * 0.16, 0.205);
  } },
  'desk-lead': { cat: 'work', n: ['โต๊ะหัวหน้า', 'Lead desk'], s: [2.1, 1.2, 0.9], pal: [0x7d5338, 0xc79a6b, 0x4d3527, 0xf1efe9], top: DESK_Y, cloth: 1, seats: [work(0.58, 0, { lead: 1 })], build(b, c) {
    const m = walnut(c);
    b.add(rbox(2.1, 0.045, 0.9, 0.012), m, 0, DESK_Y - 0.022, 0).add(rbox(0.05, 0.7, 0.84, 0.01), m, -1.0, 0.35, 0).add(rbox(0.45, 0.68, 0.8, 0.01), m, 0.76, 0.35, 0).add(rbox(1.7, 0.45, 0.03, 0.01), m, -0.1, 0.46, -0.32);
    monitor(b, 0.42, DESK_Y, -0.12, -0.35, 'dash', 1, 0.66); keys(b, DESK_Y); mug(b, -0.45, DESK_Y, 0.05, 0xf1efe9, 0.6); b.add(rbox(0.3, 0.02, 0.22, 0.004), C(0x6b4630, 0.8), -0.7, DESK_Y + 0.012, 0.12, 0.2);
  } },
  'desk-home': { cat: 'work', n: ['โต๊ะแล็ปท็อป', 'Laptop desk'], s: [1.2, 1.0, 0.62], pal: PAL.wood, top: DESK_Y, seats: [work(0.55, 0, { chair: 'wooden' })], build(b, c, v) { top4(b, 1.2, 0.62, DESK_Y, oak(c), oak(c), 0.045); laptop(b, 0, DESK_Y, 0.12, v); mug(b, 0.4, DESK_Y, 0, MUGS[v % 5]); b.add(rbox(0.17, 0.02, 0.24, 0.004), C(BOOKS[v % 8], 0.8), -0.4, DESK_Y + 0.012, -0.05, 0.2); } },
  'desk-shared': { cat: 'work', n: ['โต๊ะยาวใช้ร่วมกัน', 'Shared long desk'], s: [3.0, 1.0, 1.4], pal: PAL.wood, top: DESK_Y, cloth: 1, seats: [work(0.88, -0.75), work(0.88, 0.75), work(-0.88, -0.75, { ry: 0 }), work(-0.88, 0.75, { ry: 0 })], build(b, c, v) {
    top4(b, 3.0, 1.4, DESK_Y, oak(c), wht(), 0.07); b.add(rbox(2.9, 0.34, 0.03, 0.01), M('bi_stretch', 0.4, { color: 0x4b6d8c }), 0, DESK_Y + 0.17, 0);
    [[-0.75, 0], [0.75, 0], [-0.75, Math.PI], [0.75, Math.PI]].forEach(([x, a], k) => b.at(x, 0, a ? -0.3 : 0.3, a, () => { monitor(b, 0, DESK_Y, -0.1, 0, (v + k) % 3 ? 'code' : 'dash', (v + k) % 4, 0.56); b.at(0, 0, -0.02, 0, () => keys(b, DESK_Y)); }));
  } },
  'desk-stand': { cat: 'work', n: ['โต๊ะยืนทำงาน', 'Standing desk'], s: [1.4, 1.5, 0.75], pal: PAL.wood, top: 1.06, seats: [{ kind: 'stand', x: 0, z: 0.62, ry: 180, clips: REST }], build(b, c, v) { b.add(rbox(1.4, 0.03, 0.75, 0.01), oak(c), 0, 1.045, 0); for (const s of [-1, 1]) b.add(rbox(0.07, 1.0, 0.09, 0.01), wht(), s * 0.55, 0.52, 0).add(rbox(0.08, 0.03, 0.68, 0.01), wht(), s * 0.55, 0.02, 0); monitor(b, 0, 1.06, -0.17, 0, 'dash', v % 4); keys(b, 1.06); } },
  chair: { cat: 'seat', n: ['เก้าอี้สำนักงาน', 'Office chair'], s: [0.6, 1.1, 0.6], pal: PAL.cloth, seats: [sit(0, 0, 0, { chair: 'office' })] },
  'chair-wood': { cat: 'seat', n: ['เก้าอี้ไม้', 'Wooden chair'], s: [0.46, 0.9, 0.46], pal: PAL.wood, seats: [sit(0, 0, 0, { chair: 'wooden' })] },
  sofa: { cat: 'seat', n: ['โซฟา', 'Sofa'], m: ['sofa_03'], seats: [sit(-0.9, 0.13, 0, { stand: [-0.9, 0.73] }), sit(0.9, 0.13, 0, { stand: [0.9, 0.73] })] },
  armchair: { cat: 'seat', n: ['อาร์มแชร์', 'Armchair'], m: ['modern_arm_chair_01'], seats: [sit(0, 0.05, 0, { stand: [0, 0.7] })] },
  lounge: { cat: 'seat', n: ['เก้าอี้พักผ่อน', 'Lounge chair'], m: ['mid_century_lounge_chair'], seats: [sit(0, 0.05, 0, { stand: [0, 0.75] })] },
  stool: { cat: 'seat', n: ['เก้าอี้บาร์', 'Bar stool'], m: ['bar_chair_round_01'] },
  bench: { cat: 'seat', n: ['ม้านั่ง', 'Bench'], m: ['painted_wooden_bench'], seats: [sit(-0.45, 0.02, 0, { stand: [-0.45, 0.6] }), sit(0.45, 0.02, 0, { stand: [0.45, 0.6] })] },
  bed: { cat: 'seat', n: ['เตียง', 'Bed'], s: [1.6, 0.95, 2.1], pal: PAL.soft, build(b, c) { b.add(rbox(1.6, 0.26, 2.1, 0.03), oak(), 0, 0.17, 0).add(rbox(1.6, 0.95, 0.07, 0.02), oak(), 0, 0.475, -1.02).add(rbox(1.52, 0.2, 1.98, 0.08, 4), C(0xf6f3ec, 0.9), 0, 0.38, 0.01).add(rbox(1.58, 0.1, 1.35, 0.045, 4), rugM(c), 0, 0.46, 0.33); for (const s of [-1, 1]) b.add(rbox(0.62, 0.14, 0.4, 0.065, 4), C(0xffffff, 0.9), s * 0.37, 0.54, -0.72, 0, 0.12); } },

  'table-meet': { cat: 'table', n: ['โต๊ะประชุมกลม', 'Round meeting table'], s: [2.5, 0.75, 2.5], pal: [0x7d5338, 0xc79a6b, 0xf1efe9], top: 0.755, cloth: 1, circle: 1, seats: ring(6, 1.42), build(b, c) { b.add(new THREE.CylinderGeometry(1.25, 1.22, 0.04, 64), walnut(c), 0, 0.735, 0).add(cyl(0.1, 0.12, 0.68, 24), black(), 0, 0.37, 0).add(cyl(0.5, 0.54, 0.03, 40), black(), 0, 0.035, 0).add(rbox(0.3, 0.02, 0.2, 0.004), C(0x9aa3ad, 0.3, 0.8), 0.5, 0.768, -0.5, 0.6); mug(b, -0.5, 0.755, 0.35, 0xf1efe9, 1); } },
  'table-long': { cat: 'table', n: ['โต๊ะประชุมยาว', 'Long meeting table'], s: [2.8, 0.75, 1.1], pal: [0xc79a6b, 0x7d5338, 0xf1efe9], top: 0.74, cloth: 1, seats: [-0.9, 0, 0.9].flatMap((x) => [sit(x, 0.72, 180, { chair: 'office' }), sit(x, -0.72, 0, { chair: 'office' })]), build(b, c) { top4(b, 2.8, 1.1, 0.74, oak(c), black(), 0.06); laptop(b, 0.4, 0.74, 0.2, 2); mug(b, -0.6, 0.74, -0.2, 0xd9534f); } },
  'table-cafe': { cat: 'table', n: ['โต๊ะคาเฟ่', 'Cafe table'], s: [0.8, 0.75, 0.8], pal: PAL.wood, top: 0.74, circle: 1, seats: [sit(0, 0.62, 180, { chair: 'wooden' }), sit(0, -0.62, 0, { chair: 'wooden' })], build(b, c, v) { round(b, 0.4, 0.74, oak(c)); mug(b, 0.12, 0.74, 0.16, MUGS[v % 5]); b.add(cyl(0.09, 0.07, 0.015, 24), wht(), -0.14, 0.75, -0.1).add(rbox(0.08, 0.04, 0.05, 0.018), C(0xc98a4a, 0.8), -0.14, 0.775, -0.1, 0.5); } },
  'table-work': { cat: 'work', n: ['โต๊ะคาเฟ่ + แล็ปท็อป', 'Cafe work table'], s: [1.1, 0.95, 0.7], pal: PAL.wood, top: 0.735, seats: [work(0.56, 0, { chair: 'wooden' })], build(b, c, v) { top4(b, 1.1, 0.7, DESK_Y, oak(c), black(), 0.04); laptop(b, 0, DESK_Y, 0.12, v); mug(b, 0.36, DESK_Y, 0.1, MUGS[(v + 2) % 5]); } },
  'table-high': { cat: 'table', n: ['โต๊ะสูง', 'High table'], s: [1.1, 1.04, 1.1], pal: PAL.wood, top: 1.038, circle: 1, seats: [{ kind: 'stand', x: -0.8, z: 0, ry: 90, clips: TALK }, { kind: 'stand', x: 0.8, z: 0, ry: -90, clips: HEAR }], build(b, c) { round(b, 0.55, 1.038, oak(c)); mug(b, 0.2, 1.038, 0.1, 0xf1efe9); } },
  'table-dine': { cat: 'table', n: ['โต๊ะกินข้าว', 'Dining table'], s: [1.5, 0.74, 0.85], pal: PAL.wood, top: 0.74, seats: [-0.4, 0.4].flatMap((x) => [sit(x, 0.6, 180, { chair: 'wooden' }), sit(x, -0.6, 0, { chair: 'wooden' })]), build(b, c) { top4(b, 1.5, 0.85, 0.74, oak(c), oak(c), 0.055); } },
  'table-coffee': { cat: 'table', n: ['โต๊ะกลาง', 'Coffee table'], m: ['modern_coffee_table_01'], top: 0.41 },
  'table-side': { cat: 'table', n: ['โต๊ะข้าง', 'Side table'], m: ['side_table_01'], top: 0.55 },
  'table-out': { cat: 'table', n: ['ชุดโต๊ะสนาม', 'Garden table set'], m: ['outdoor_table_chair_set_01'] },

  shelf: { cat: 'storage', n: ['ชั้นโชว์ไม้', 'Wooden shelf'], m: ['wooden_display_shelves_01', null, 90], dress(b, r) { for (const [y, h] of [[0.4, 0.34], [0.795, 0.33], [1.165, 0.33]]) for (const x of [-0.35, 0, 0.35]) { const t = r(); if (t < 0.7) books(b, x - 0.15, x + 0.05 + r() * 0.1, y, 0.02, h, r); else b.add(rbox(0.26, 0.2, 0.24, 0.012), C([0xb99a72, 0x6f7f8c, 0xded6c6][r() * 3 | 0], 0.85), x, y + 0.1, 0.02); } } },
  bookcase: { cat: 'storage', n: ['ตู้หนังสือ', 'Bookcase'], s: [1.2, 2.0, 0.34], pal: PAL.wood, build(b, c, v) { const m = oak(c), r = rnd(v + 3); for (const x of [-0.585, 0.585]) b.add(box(0.03, 2.0, 0.34), m, x, 1.0, 0); b.add(box(1.17, 2.0, 0.015), m, 0, 1.0, -0.16); for (let k = 0; k < 6; k++) { const y = 0.05 + k * 0.385; b.add(box(1.16, 0.025, 0.32), m, 0, y, 0); if (k < 5) books(b, -0.56, -0.1 + r() * 0.62, y + 0.013, 0, 0.32, r); } } },
  cabinet: { cat: 'storage', n: ['ตู้ไม้เตี้ย', 'Low cabinet'], m: ['modern_wooden_cabinet'], top: 0.68 },
  files: { cat: 'storage', n: ['ตู้เอกสาร', 'File cabinets'], s: [2.08, 1.18, 0.46], pal: PAL.metal, top: 1.18, build(b, c) { for (let k = 0; k < 4; k++) { const x = -0.78 + k * 0.52; b.add(rbox(0.5, 1.15, 0.45, 0.01), C(c, 0.45), x, 0.6, 0); for (let q = 0; q < 3; q++) b.add(box(0.46, 0.355, 0.006), C(c, 0.55), x, 0.22 + q * 0.375, 0.226).add(rbox(0.14, 0.015, 0.015, 0.004), steel(), x, 0.33 + q * 0.375, 0.236); } } },
  lockers: { cat: 'storage', n: ['ล็อกเกอร์', 'Lockers'], s: [1.6, 1.9, 0.45], pal: PAL.metal, build(b, c) { b.add(rbox(1.6, 1.86, 0.45, 0.01), C(c, 0.5, 0.2), 0, 0.96, 0); for (let k = 0; k < 4; k++) for (let q = 0; q < 2; q++) { const x = -0.6 + k * 0.4, y = 0.5 + q * 0.9; b.add(box(0.37, 0.86, 0.008), C(c, 0.42, 0.25), x, y, 0.227).add(box(0.02, 0.1, 0.02), black(), x + 0.13, y, 0.236); for (let i = 0; i < 3; i++) b.add(box(0.16, 0.008, 0.004), black(), x, y + 0.33 - i * 0.03, 0.233); } } },
  trash: { cat: 'storage', n: ['ถังขยะ', 'Trash can'], m: ['metal_trash_can'] },

  kitchen: { cat: 'food', n: ['เคาน์เตอร์ครัว', 'Kitchen counter'], s: [2.56, 2.2, 0.66], pal: PAL.cab, seats: [{ kind: 'stand', x: -0.2, z: 1.05, ry: 0, clips: ['drink_idle', 'drink_drinking'], cup: 1 }], build(b, c, v) {
    const r = rnd(v + 9), br = C(0xb48a4a, 0.35, 0.8);
    b.add(rbox(2.5, 0.86, 0.6, 0.01), C(c, 0.55), 0, 0.45, 0).add(rbox(2.56, 0.04, 0.66, 0.01), M('marble_01', 1.2, { color: 0xece8e0, roughness: 0.4 }), 0, 0.9, 0.01);
    for (let k = 0; k < 4; k++) b.add(box(0.006, 0.76, 0.01), black(), -0.935 + k * 0.625, 0.47, 0.302).add(rbox(0.16, 0.014, 0.02, 0.005), br, -0.93 + k * 0.62, 0.78, 0.31);
    b.at(-0.7, 0.92, 0, 0, () => espresso(b)); for (let k = 0; k < 4; k++) b.add(cyl(0.04, 0.035, 0.09, 18), C(MUGS[k], 0.35), k * 0.12, 0.966, -0.12);
    b.add(rbox(0.5, 0.02, 0.38, 0.01), steel(), 0.8, 0.925, 0.02).add(rbox(0.42, 0.02, 0.3, 0.02), C(0x6d747c, 0.3, 0.9), 0.8, 0.931, 0.02).add(cyl(0.012, 0.012, 0.3, 10), steel(), 0.8, 1.07, -0.16).add(cyl(0.01, 0.01, 0.16, 10), steel(), 0.8, 1.21, -0.09, 0, Math.PI / 2);
    for (const y of [1.6, 1.98]) { b.add(rbox(2.3, 0.035, 0.26, 0.008), oak(), 0, y, -0.18); for (let k = 0; k < 9; k++) { const t = r(); if (t < 0.55) b.add(cyl(0.035, 0.03, 0.08 + t * 0.12, 16), C(MUGS[k % 5], 0.4), -1 + k * 0.25, y + 0.06 + t * 0.05, -0.18); } }
  } },
  bar: { cat: 'food', n: ['เคาน์เตอร์บาริสตา', 'Barista counter'], s: [2.4, 1.1, 0.75], w: [1.2, 8], pal: [0x7d5338, 0x2f4a43, 0xc79a6b, 0x35506b], top: 1.09, build(b, c, v, w) { b.add(rbox(w, 1.04, 0.66, 0.01), M('oak_veneer_01', 1.2, { color: c, rot: Math.PI / 2 }), 0, 0.53, 0).add(rbox(w + 0.08, 0.045, 0.78, 0.01), M('marble_01', 1.2, { color: 0xece8e0, roughness: 0.4 }), 0, 1.07, 0).add(box(w, 0.1, 0.6), black(), 0, 0.06, 0); for (let x = -w / 2 + 0.05; x < w / 2; x += 0.1) b.add(box(0.045, 0.9, 0.02), M('oak_veneer_01', 1.2, { color: c, rot: Math.PI / 2 }), x, 0.58, 0.34); } },
  espresso: { cat: 'food', n: ['เครื่องชงกาแฟ', 'Espresso machine'], s: [0.7, 0.5, 0.5], on: 1, build(b) { b.add(rbox(0.7, 0.36, 0.42, 0.03), steel(), 0, 0.26, -0.03).add(rbox(0.72, 0.05, 0.5, 0.015), black(), 0, 0.04, 0).add(rbox(0.6, 0.09, 0.06, 0.02), C(0xb5654a, 0.4), 0, 0.36, 0.19); for (const x of [-0.18, 0.18]) b.add(cyl(0.035, 0.035, 0.06, 16), black(), x, 0.22, 0.2).add(cyl(0.012, 0.016, 0.16, 10), oak(0x4d3527), x, 0.21, 0.3, 0, Math.PI / 2 - 0.2).add(cyl(0.035, 0.03, 0.06, 16), wht(), x, 0.1, 0.2); for (let k = 0; k < 4; k++) b.add(cyl(0.034, 0.028, 0.06, 14), wht(), -0.2 + k * 0.13, 0.47, -0.05); } },
  bakery: { cat: 'food', n: ['ตู้ขนม', 'Bakery case'], s: [1.3, 1.3, 0.6], pal: PAL.cab, build(b, c, v) { const r = rnd(v + 2); b.add(rbox(1.3, 0.6, 0.6, 0.01), C(c, 0.55), 0, 0.31, 0).add(rbox(1.3, 0.03, 0.6, 0.008), steel(), 0, 1.29, 0); for (const x of [-0.63, 0.63]) for (const z of [-0.28, 0.28]) b.add(box(0.025, 0.68, 0.025), steel(), x, 0.95, z); for (const y of [0.66, 0.95]) { b.add(box(1.24, 0.015, 0.52), wht(), 0, y, 0); for (let k = 0; k < 10; k++) b.add(ball(0.055, 12), C([0xc98a4a, 0xe0b36c, 0x7a4a2c, 0xf0d9b0][r() * 4 | 0], 0.8), -0.52 + (k % 5) * 0.26, y + 0.045, k > 4 ? 0.13 : -0.1, 0, 0, 0, [1.3, 0.75, 1]); } b.add(box(1.26, 0.66, 0.008), glassM(), 0, 0.96, 0.29); } },
  fridge: { cat: 'food', n: ['ตู้เย็น', 'Fridge'], s: [0.75, 1.82, 0.7], pal: [0xd5d9dd, 0xf3f3f1, 0xb5654a, 0x4b6d8c], build(b, c) { b.add(rbox(0.75, 1.8, 0.66, 0.02), C(c, 0.3, c === 0xd5d9dd ? 0.75 : 0.1), 0, 0.91, 0).add(box(0.74, 0.008, 0.01), black(), 0, 1.15, 0.33); for (const y of [0.88, 1.38]) b.add(cyl(0.012, 0.012, y > 1 ? 0.3 : 0.45, 10), black(), -0.3, y, 0.36); } },
  water: { cat: 'food', n: ['ตู้น้ำดื่ม', 'Water cooler'], s: [0.34, 1.45, 0.36], build(b) { const w = C(0x9fd0ee, 0.08, 0, { transparent: true, opacity: 0.6 }); b.add(rbox(0.32, 1.0, 0.32, 0.02), wht(), 0, 0.52, 0).add(cyl(0.13, 0.13, 0.34, 24), w, 0, 1.22, 0).add(ball(0.13), w, 0, 1.38, 0, 0, 0, 0, [1, 0.5, 1]); for (const s of [-1, 1]) b.add(box(0.03, 0.05, 0.04), C(s < 0 ? 0x3182ce : 0xd64545, 0.4), s * 0.06, 0.85, 0.175); } },
  cart: { cat: 'food', n: ['รถเข็นกาแฟ', 'Coffee cart'], m: ['CoffeeCart_01'] },
  tea: { cat: 'food', n: ['ชุดน้ำชา', 'Tea set'], m: ['tea_set_01', /cup_small_01|saucer_circular_04|teapot/], on: 1, fine: 1 },
  mugs: { cat: 'food', n: ['แก้วกาแฟ', 'Mugs'], s: [0.4, 0.1, 0.15], on: 1, fine: 1, build(b, c, v) { for (let k = 0; k < 3; k++) mug(b, -0.13 + k * 0.13, 0, (k % 2) * 0.05, MUGS[(v + k) % 5], k); } },

  'plant-tree': { cat: 'plant', n: ['ต้นไม้สูง', 'Tall plant'], s: [0.7, 1.7, 0.7], foot: [0.5, 0.5], pal: PAL.pot, m: ['pachira_aquatica_01', /_c\b|_c\|/, 0, 0.85, 0.42], build: (b, c) => pot(b, c) },
  'plant-leaf': { cat: 'plant', n: ['ต้นใบกว้าง', 'Leafy plant'], s: [0.7, 1.1, 0.7], foot: [0.5, 0.5], pal: PAL.pot, m: ['calathea_orbifolia_01', /_a\b|_a\|/, 0, 1.35, 0.42], build: (b, c) => pot(b, c) },
  'plant-pot': { cat: 'plant', n: ['กระถางเล็ก', 'Small pot plant'], m: ['potted_plant_02', /pot|leaves/, 0, 0.6], on: 1, fine: 1 },
  'plant-desk': { cat: 'plant', n: ['ต้นไม้ตั้งโต๊ะ', 'Table plant'], m: ['potted_plant_04', null, 0, 0.85], on: 1 },
  hedge: { cat: 'plant', n: ['กระบะต้นไม้', 'Planter box'], s: [1.6, 0.95, 0.5], w: [0.8, 6], pal: [0x4c5560, 0x7d5338, 0xe9e6df], m: ['calathea_orbifolia_01', /_a\b|_a\|/, 0, 1.15, 0.5], row: 0.55, build(b, c, v, w) { b.add(rbox(w, 0.52, 0.5, 0.02), C(c, 0.7), 0, 0.27, 0).add(box(w - 0.08, 0.03, 0.42), C(0x33251a, 1), 0, 0.525, 0); } },

  'lamp-desk': { cat: 'light', n: ['โคมไฟตั้งโต๊ะ', 'Desk lamp'], m: ['desk_lamp_arm_01', null, 0, 0.75], on: 1, fine: 1 },
  'lamp-floor': { cat: 'light', n: ['โคมไฟตั้งพื้น', 'Floor lamp'], s: [0.45, 1.65, 0.45], pal: [0x1b1e22, 0xb48a4a, 0xf3f3f1], build(b, c) { b.add(cyl(0.15, 0.16, 0.025, 28), C(c, 0.4, 0.5), 0, 0.015, 0).add(cyl(0.013, 0.013, 1.4, 12), C(c, 0.4, 0.5), 0, 0.72, 0).add(cyl(0.15, 0.22, 0.28, 32), lampM(), 0, 1.5, 0); } },
  'lamp-hang': { cat: 'light', n: ['โคมไฟแขวน', 'Pendant lamp'], s: [0.45, 0.3, 0.45], y: 2.05, flat: 1, pal: [0x1b1e22, 0xb5654a, 0x2f4a43, 0xf3f3f1], build(b, c) { b.add(cyl(0.008, 0.008, 0.85, 8), black(), 0, 0.7, 0).add(cyl(0.05, 0.22, 0.2, 32), C(c, 0.4, 0.3), 0, 0.18, 0).add(ball(0.07, 14), lampM(), 0, 0.09, 0); } },

  screen: { cat: 'wall', n: ['จอผนัง', 'Wall screen'], s: [2.0, 1.16, 0.06], y: 1.27, wall: 1, build(b, c, v) { b.add(rbox(2.0, 1.16, 0.05, 0.012), black(), 0, 0.58, 0); b.put(new THREE.PlaneGeometry(1.94, 1.09), scr('dash', v % 4), mtx(0, 0.58, 0.028), true); } },
  'frame-1': { cat: 'wall', n: ['กรอบรูปใหญ่', 'Large picture'], m: ['fancy_picture_frame_01', null, 0, 1.7], y: 1.2, wall: 1 },
  'frame-2': { cat: 'wall', n: ['กรอบรูปแขวน', 'Hanging picture'], m: ['hanging_picture_frame_01'], y: 1.2, wall: 1 },
  'frame-3': { cat: 'wall', n: ['กรอบรูปกลาง', 'Medium picture'], m: ['hanging_picture_frame_02', null, 0, 1.15], y: 1.45, wall: 1 },
  clock: { cat: 'wall', n: ['นาฬิกาแขวน', 'Wall clock'], m: ['wall_clock'], y: 2.0, wall: 1, fine: 1 },
  menu: { cat: 'wall', n: ['กระดานเมนู', 'Menu board'], s: [1.8, 1.0, 0.05], y: 1.55, wall: 1, build(b, c, v) { const r = rnd(v + 4); b.add(rbox(1.8, 1.0, 0.04, 0.008), oak(0x7d5338), 0, 0.5, 0).add(box(1.7, 0.9, 0.01), C(0x23282c, 0.95), 0, 0.5, 0.02); for (let k = 0; k < 12; k++) b.add(box(0.2 + r() * 0.24, 0.016, 0.003), C(k % 4 ? 0xe8e4da : 0xf2b84b, 0.9), -0.55 + Math.floor(k / 6) * 0.86, 0.82 - (k % 6) * 0.13, 0.027).add(box(0.09, 0.016, 0.003), C(0xe8e4da, 0.9), -0.13 + Math.floor(k / 6) * 0.86, 0.82 - (k % 6) * 0.13, 0.027); } },
  'shelf-wall': { cat: 'wall', n: ['ชั้นติดผนัง', 'Wall shelf'], s: [1.2, 0.4, 0.26], y: 1.5, wall: 1, pal: PAL.wood, build(b, c, v) { const r = rnd(v + 6); b.add(rbox(1.2, 0.035, 0.25, 0.008), oak(c), 0, 0.02, 0); books(b, -0.5, -0.05, 0.038, 0, 0.27, r); for (let k = 0; k < 3; k++) b.add(cyl(0.035, 0.03, 0.1, 16), C(MUGS[(v + k) % 5], 0.4), 0.15 + k * 0.14, 0.09, 0); } },

  board: { cat: 'decor', n: ['ไวต์บอร์ด', 'Whiteboard'], s: [1.8, 2.0, 0.6], foot: [1.8, 0.35], build(b, c, v) { b.add(rbox(1.7, 1.05, 0.03, 0.01), C(0xfcfcfc, 0.2), 0, 1.45, 0); for (const y of [0.92, 1.98]) b.add(box(1.74, 0.03, 0.045), steel(), 0, y, 0); for (const s of [-1, 1]) b.add(box(0.03, 1.9, 0.045), steel(), s * 0.86, 1.02, 0).add(box(0.04, 0.03, 0.6), steel(), s * 0.86, 0.05, 0); b.at(0, 1.45, 0, 0, () => paper(b, 1.7, 1.05, rnd(v))); } },
  tv: { cat: 'decor', n: ['ทีวีพร้อมชั้น', 'TV stand'], s: [1.6, 1.3, 0.42], pal: PAL.wood, build(b, c, v) { b.add(rbox(1.6, 0.4, 0.42, 0.012), oak(c), 0, 0.28, 0); for (const x of [-0.7, 0.7]) b.add(cyl(0.02, 0.015, 0.08, 10), black(), x, 0.04, 0.12); b.add(rbox(1.3, 0.76, 0.045, 0.01), black(), 0, 0.91, -0.05).add(rbox(0.4, 0.04, 0.2, 0.01), black(), 0, 0.5, -0.05); b.put(new THREE.PlaneGeometry(1.26, 0.71), scr('dash', (v + 1) % 4), mtx(0, 0.91, -0.026), true); } },
  pillows: { cat: 'decor', n: ['หมอนอิง', 'Cushions'], m: ['throw_pillows_01', null, 0, 0.8], y: 0.44, flat: 1, fine: 1 },
  trophy: { cat: 'decor', n: ['ถ้วยรางวัล', 'Trophies'], s: [0.7, 0.35, 0.15], on: 1, fine: 1, build(b) { const go = C(0xe0b04a, 0.22, 1, { side: THREE.DoubleSide }); for (const [x, s] of [[-0.25, 1], [0.03, 0.8], [0.28, 0.9]]) b.add(box(0.12 * s, 0.05, 0.12 * s), black(), x, 0.025, 0).add(cyl(0.014, 0.03, 0.09, 12), go, x, 0.09, 0).add(new THREE.LatheGeometry([[0.012, 0], [0.05, 0.03], [0.065, 0.08], [0.07, 0.15]].map((p) => new THREE.Vector2(p[0] * s, p[1] * s)), 20), go, x, 0.13, 0); } },
  encyclopedia: { cat: 'decor', n: ['ชุดหนังสือ', 'Book set'], m: ['book_encyclopedia_set_01'], on: 1, fine: 1 },
  rug: { cat: 'decor', n: ['พรมสี่เหลี่ยม', 'Rug'], s: [3.0, 0.04, 2.0], w: [0.8, 9], h: [0.8, 9], pal: PAL.soft, flat: 1, under: 1, build(b, c, v, w, d) { b.add(rbox(w, 0.018, d, 0.008), rugM(c), 0, 0.012, 0); } },
  'rug-round': { cat: 'decor', n: ['พรมกลม', 'Round rug'], s: [2.2, 0.04, 2.2], w: [0.8, 6], pal: PAL.soft, flat: 1, under: 1, circle: 1, build(b, c, v, w) { b.add(new THREE.CylinderGeometry(w / 2, w / 2, 0.018, 64), rugM(c), 0, 0.012, 0); } },
  slats: { cat: 'decor', n: ['ระแนงไม้ตกแต่งผนัง', 'Wood wall slats'], s: [2.0, 2.95, 0.05], w: [0.5, 10], pal: [0x7d5338, 0xc79a6b, 0x4d3527], wall: 1, build(b, c, v, w) { for (let x = -w / 2 + 0.03; x < w / 2; x += 0.11) b.add(box(0.055, 2.95, 0.035), walnut(c), x, 1.48, 0); } },

  glass: { cat: 'part', n: ['ผนังกระจก', 'Glass wall'], s: [3.0, 2.5, 0.08], w: [0.4, 20], pal: [0x1b1e22, 0xf3f3f1, 0x7d5338], build(b, c, v, w) { const m = C(c, 0.5, 0.1), n = Math.max(1, Math.round(w / 1.2)); b.add(box(w, 2.5, 0.012), glassM(), 0, 1.25, 0); for (const y of [0.03, 2.5]) b.add(box(w, 0.06, 0.05), m, 0, y, 0); for (let k = 0; k <= n; k++) b.add(box(0.045, 2.5, 0.05), m, -w / 2 + (w * k) / n, 1.25, 0); } },
  door: { cat: 'part', n: ['ช่องประตู', 'Doorway'], s: [1.1, 2.5, 0.08], w: [0.8, 2.4], pal: [0x1b1e22, 0xf3f3f1, 0x7d5338], flat: 1, build(b, c, v, w) { const m = C(c, 0.5, 0.1); b.add(box(w, 0.06, 0.05), m, 0, 2.5, 0); for (const s of [-1, 1]) b.add(box(0.045, 2.5, 0.05), m, (s * w) / 2, 1.25, 0); } },
  partition: { cat: 'part', n: ['ผนังทึบ', 'Solid wall'], s: [3.0, 2.6, 0.14], w: [0.4, 20], pal: [0xe9e3d8, 0x51667d, 0x4a6b5d, 0xb5654a, 0xf3f3f1], build(b, c, v, w) { b.add(box(w, 2.6, 0.14), M('white_plaster_02', 2.5, { color: c, ns: 0.3, flat: 1 }), 0, 1.3, 0).add(box(w + 0.01, 0.1, 0.17), wht(), 0, 0.05, 0); } },
  divider: { cat: 'part', n: ['ฉากกั้นเตี้ย', 'Low divider'], s: [2.0, 1.2, 0.06], w: [0.6, 8], pal: PAL.cloth, build(b, c, v, w) { b.add(rbox(w, 1.1, 0.045, 0.012), M('bi_stretch', 0.4, { color: c }), 0, 0.62, 0).add(box(w, 0.02, 0.06), wht(), 0, 1.18, 0); for (const s of [-1, 1]) b.add(box(0.05, 0.05, 0.36), steel(), s * (w / 2 - 0.12), 0.03, 0); } },
  column: { cat: 'part', n: ['เสา', 'Column'], s: [0.34, 3.15, 0.34], pal: [0xf3f3f1, 0x4a4f57, 0xb5654a], build(b, c) { b.add(rbox(0.34, 3.15, 0.34, 0.02), C(c, 0.6), 0, 1.575, 0); } },

  'spot-look': { cat: 'spot', n: ['จุดยืนพัก', 'Standing spot'], s: [0.6, 0.02, 0.6], flat: 1, spot: 1, seats: [{ kind: 'stand', x: 0, z: 0, ry: 0, clips: REST }] },
  'spot-phone': { cat: 'spot', n: ['จุดเล่นมือถือ', 'Phone spot'], s: [0.6, 0.02, 0.6], flat: 1, spot: 1, seats: [{ kind: 'stand', x: 0, z: 0, ry: 0, clips: ['cell_phone_textmessage'] }] },
  'spot-drink': { cat: 'spot', n: ['จุดดื่มกาแฟ', 'Coffee break spot'], s: [0.6, 0.02, 0.6], flat: 1, spot: 1, seats: [{ kind: 'stand', x: 0, z: 0, ry: 0, clips: ['drink_idle', 'drink_drinking'], cup: 1 }] },
  'spot-talk': { cat: 'spot', n: ['จุดยืนคุย 2 คน', 'Chat spot for two'], s: [1.8, 0.02, 0.6], flat: 1, spot: 1, seats: [{ kind: 'stand', x: -0.6, z: 0, ry: 80, clips: TALK }, { kind: 'stand', x: 0.6, z: 0, ry: -84, clips: HEAR }] },
  'spot-show': { cat: 'spot', n: ['จุดนำเสนองาน', 'Presenting spot'], s: [0.6, 0.02, 0.6], flat: 1, spot: 1, seats: [{ kind: 'stand', x: 0, z: 0, ry: 0, clips: ['gestic_presentation_left_01', 'gestic_talk_relaxed_01'] }] },
};
function espresso(b) { b.add(rbox(0.32, 0.4, 0.36, 0.02), C(0x2a2d31, 0.3, 0.6), 0, 0.2, -0.04).add(rbox(0.3, 0.12, 0.16, 0.02), steel(), 0, 0.33, 0.17).add(rbox(0.3, 0.03, 0.2, 0.01), steel(), 0, 0.02, 0.16).add(cyl(0.02, 0.02, 0.06, 10), black(), 0, 0.24, 0.18).add(cyl(0.035, 0.03, 0.07, 16), wht(), 0, 0.07, 0.18); }

// work stations for AI jobs and more office and home things
Object.assign(CAT, stations({ THREE, M, C, box, rbox, cyl, ball, rnd, DESK_Y, MUGS, BOOKS, CHAIRS, oak, steel, black, wht, glassM, lampM, keys, mug, books, top4, laptop }));

export const CATS = { work: ['ทำงาน', 'Work'], 'ai-it': ['AI: ระบบและโค้ด', 'AI: systems and code'], 'ai-media': ['AI: วิดีโอและเสียง', 'AI: video and sound'], 'ai-design': ['AI: ออกแบบ', 'AI: design'], 'ai-plan': ['AI: เขียนและวางแผน', 'AI: writing and planning'], 'ai-serve': ['AI: บริการและธุรการ', 'AI: service and office'], home: ['บ้านและห้องน้ำ', 'Home and washroom'], seat: ['ที่นั่ง', 'Seats'], table: ['โต๊ะ', 'Tables'], storage: ['ตู้และชั้น', 'Storage'], food: ['ครัวและกาแฟ', 'Kitchen and coffee'], plant: ['ต้นไม้', 'Plants'], light: ['โคมไฟ', 'Lights'], wall: ['ติดผนัง', 'On the wall'], decor: ['ตกแต่ง', 'Decor'], part: ['ผนังและประตู', 'Walls and doors'], spot: ['จุดของคน', 'Spots for people'], pack: ['ชุดเสริม', 'Packs'] };

// furniture from packs: "packid/itemid" (the pack was checked by the program before it comes here)
export function addPacks(packs) {
  for (const k of Object.keys(CAT)) if (CAT[k].pack) delete CAT[k];
  for (const p of packs) if (!p.error) for (const i of p.items) {
    const n = typeof i.name === 'string' ? [i.name, i.name] : [i.name.th || i.name.en || i.id, i.name.en || i.name.th || i.id];
    CAT[`${p.id}/${i.id}`] = { cat: 'pack', group: i.cat, pack: p.id, n, url: `/packs/${p.id}/${i.file}`, m: [`/packs/${p.id}/${i.file}`, null, i.turn, i.scale, 0], ...(i.size && { s: i.size }), y: i.y || 0, wall: i.wall ? 1 : 0, flat: i.solid ? 0 : 1, seats: i.seats.map((s) => ({ ...s, ...(s.kind === 'stand' ? { clips: REST } : {}) })) };
  }
}
const sized = new Map();
// size of a piece: from the list, or measured from its model
export async function sizeOf(id) {
  const c = CAT[id]; if (!c) return [0.6, 0.6, 0.6]; if (c.s) return c.s;
  if (!sized.has(id)) sized.set(id, import('./kit.js').then(({ parts }) => parts(c.m[0], c.m[1])).then((p) => { const k = c.m[3] || 1, q = Math.abs((c.m[2] || 0) % 180) === 90, s = p.size; return [(q ? s.z : s.x) * k, s.y * k, (q ? s.x : s.z) * k].map((v) => Math.max(0.05, +v.toFixed(2))); }).catch(() => [0.6, 0.6, 0.6]));
  return (c.s = await sized.get(id));
}
export { loadModel };
