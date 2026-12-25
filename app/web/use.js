// Things in the room that a person can use: chairs, desks, the whiteboard, coffee and water, shelves, screens.
// The same steps serve the user's own character (walk.js) and the agents on a break (life.js).
import * as THREE from 'three';
import { AT } from './building.js';
import { DESK_Y, CAT } from './cat.js';
import { C, cyl, rbox } from './kit.js';
import { rectOf, place, RAD, FY } from './floor.js';
import { yOf } from './handoff.js';

const THINGS = { board: 'board', kitchen: 'coffee', espresso: 'coffee', bar: 'coffee', cart: 'coffee', bakery: 'coffee', water: 'water', fridge: 'water', bookcase: 'books', shelf: 'books', files: 'books', lockers: 'books', cabinet: 'books', screen: 'screen', tv: 'screen', menu: 'screen' };
const cache = new WeakMap();                          // the ways of a floor are made again after a change, so this list is too

// every place of one floor: { key, act, x, z, ry, at: where to walk first, top: the point a click can hit }
export function spots(fl) {
  const nav = fl.nav; let l = cache.get(nav); if (l) return l; l = [];
  const type = new Map(fl.data.items.map((i) => [i.id, i.t])), near = (x, z) => { const c = nav.near(x, z); return c && [nav.X(c[0]), nav.Z(c[1])]; };
  for (const s of fl.seats) {
    const ty = type.get(s.key.split(':')[0]); if (THINGS[ty]) continue;
    const at = s.sit ? s.stand || near(s.x - Math.sin(s.ry) * 0.45, s.z - Math.cos(s.ry) * 0.45) : [s.x, s.z]; if (!at) continue;
    l.push({ ...s, at, act: s.desk || ty === 'desk-stand' ? 'desk' : s.sit ? 'sit' : 'rest', top: [s.x, s.sit ? (s.desk ? 0.85 : 0.6) : 0.5, s.z] });
  }
  // pieces that say themselves where a person goes (stations, toilet, treadmill ...). `on`: the person steps onto that place
  for (const i of fl.data.items) {
    const u = CAT[i.t]?.use; if (!u) continue; const [x, z] = place(i, u.x, u.z), on = !!u.sit || !!u.stand, st = place(i, ...(u.stand || [u.x, u.z])), at = nav.free(st[0], st[1]) ? st : near(st[0], st[1]); if (!at) continue;
    l.push({ key: i.id, act: u.act, item: i, x: on ? x : at[0], z: on ? z : at[1], at, ry: ((i.r || 0) + u.ry) * RAD, sit: !!u.sit, on: on && !u.sit, clips: u.clips, lift: u.lift || 0, r: 0.6, top: [i.x, u.sit ? 0.9 : 1.15, i.z] });
  }
  for (const i of fl.data.items) {
    const act = THINGS[i.t]; if (!act) continue; const hd = i.t === 'board' ? 0.175 : rectOf(i).hd;
    for (let d = hd + 0.28; d < hd + 1.3; d += 0.1) { const [x, z] = place(i, 0, d); if (!nav.free(x, z)) continue; l.push({ key: i.id, act, item: i, x, z, at: [x, z], ry: (i.r || 0) * RAD + Math.PI, sit: false, top: [i.x, act === 'board' || act === 'screen' ? 1.5 : 1.05, i.z] }); break; }
  }
  cache.set(nav, l); return l;
}

// a mug for the right hand and a folder for the left one (the same places as the agents use)
export function handProps(p) {
  const cup = new THREE.Mesh(cyl(0.036, 0.03, 0.09, 16), C(0xffffff, 0.35)), fold = new THREE.Mesh(rbox(0.3, 0.012, 0.22, 0.004), C(0x2f6fb3, 0.6)); cup.visible = fold.visible = false;
  p.loading.then(() => { const h = p.by.Bip01_R_Hand, lh = p.by.Bip01_L_Hand; h.add(cup); cup.position.copy(p.by.Bip01_R_Finger2.position).multiplyScalar(0.9).addScaledVector(p.hands[1].th, 0.03); const q = p.by.Bip01_L_Finger2.position.clone().normalize(), th = p.hands[0].th; lh.add(fold); fold.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(th, new THREE.Vector3().crossVectors(q, th), q)); fold.position.copy(q).multiplyScalar(0.19).addScaledVector(th, 0.02); }, () => {});
  return { cup, fold };
}

const diff = (a, b) => { const d = (b - a) % (Math.PI * 2); return d > Math.PI ? d - Math.PI * 2 : d < -Math.PI ? d + Math.PI * 2 : d; };
function* face(b, y) { for (let s = 0.4; s > 0; ) { const dt = yield; s -= dt; b.face += diff(b.face, y) * Math.min(1, dt * 10); b.sync(); } b.face = y; b.sync(); }
function* ramp(s, f) { for (let k = 0; k < 1; ) { k = Math.min(1, k + (yield) / s); f(k * k * (3 - 2 * k)); } }

// marker lines that appear on the whiteboard while somebody writes; they go away with the writer
function ink(item, group) {
  const c = document.createElement('canvas'); c.width = 320; c.height = 196; const g = c.getContext('2d'), tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; g.lineWidth = 3; g.lineCap = 'round';
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.98), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })), ry = (item.r || 0) * RAD, [x, z] = place(item, 0, 0.022);
  m.position.set(x, FY + 1.45, z); m.rotation.y = ry; group.add(m);
  const px = (u) => (u + 0.8) * 200, py = (v) => (1.94 - v) * 200;
  return { line(a, b, col) { g.strokeStyle = col; g.beginPath(); g.moveTo(px(a[0]), py(a[1])); g.lineTo(px(b[0]), py(b[1])); g.stroke(); tex.needsUpdate = true; }, clear() { g.clearRect(0, 0, 320, 196); tex.needsUpdate = true; }, free() { m.removeFromParent(); m.geometry.dispose(); m.material.dispose(); tex.dispose(); } };
}

// b: the person { p, x, z, face, at, seated, cup, fold, sync() }. o: { chairs, group, still(dt) -> go on, keepCup }
// Walk to s.at first. It ends when still() says so, then the person is standing again.
export function* use(b, s, o) {
  const p = b.p, chair = (roll) => { if (s.chair !== undefined) o.chairs.set(s.chair, roll); }; let pen = null, out = false;
  try {
    yield* face(b, s.ry);
    if (s.sit) {
      const x0 = b.x, z0 = b.z, desk = s.act === 'desk'; if (!o.keepCup || desk) b.cup.visible = false; b.seated = true; p.lift = s.lift || 0; p.deskY = DESK_Y + 0.012; p.keyZ = 0.38;
      p.play(desk ? ['sit_table_idle_neutral_01', 'sit_table_breathe_01'] : s.clips || ['sit_chair_idle_neutral_01', 'sit_chair_breathe_01', 'sit_chair_idle_relaxed_01'], 0.95);
      yield* ramp(0.95, (e) => { b.x = x0 + (s.x - x0) * e; b.z = z0 + (s.z - z0) * e; chair(0.42 * (1 - e)); b.sync(); }); p.typing = desk ? 1 : 0;
      while (o.still(yield));
      p.typing = 0; p.lift = 0; p.play(['idle_neutral_01'], 0.95);
      yield* ramp(0.95, (e) => { b.x = s.x + (s.at[0] - s.x) * e; b.z = s.z + (s.at[1] - s.z) * e; chair(0.42 * e); b.sync(); }); b.seated = false; out = true;
    } else if (s.on) {                                  // treadmill, green screen: step onto it, and off it again
      const x0 = b.x, z0 = b.z; b.cup.visible = false; p.play(['idle_neutral_01'], 0.4); p.lift = 0;
      yield* ramp(0.8, (e) => { b.x = x0 + (s.x - x0) * e; b.z = z0 + (s.z - z0) * e; p.lift = (s.lift || 0) * e; p.wt = 0.8 * Math.sin(Math.PI * e); p.dist += 0.02; b.sync(); });
      if (s.act === 'walk') { while (o.still(yield)) { p.wt = 1; p.dist += 1 / 40; b.sync(); } } else { p.play(s.clips || ['idle_neutral_01'], 0.5); while (o.still(yield)); }
      p.play(['idle_neutral_01'], 0.4);
      yield* ramp(0.8, (e) => { b.x = s.x + (s.at[0] - s.x) * e; b.z = s.z + (s.at[1] - s.z) * e; p.lift = (s.lift || 0) * (1 - e); p.wt = 0.8 * Math.sin(Math.PI * e); p.dist += 0.02; b.sync(); }); p.wt = 0; out = true;
    } else if (s.act === 'board') {
      p.play(['idle_neutral_01'], 0.4); b.cup.visible = false; pen = ink(s.item, o.group); const y = yOf(b.at) - FY;
      for (let n = 0, on = true; on; n++) {
        const row = n % 5, v0 = 1.56 - row * 0.085, L = 0.22 + Math.random() * 0.2, col = ['#1f4f8f', '#1d2733', '#b5483f'][(n / 5 | 0) % 3]; if (!row) pen.clear(); let last = null;
        for (let k = 0; k < 1 && on; ) { const dt = yield; k = Math.min(1, k + dt / 2.2); on = o.still(dt); const u = 0.04 + L * k, v = v0 + Math.sin(k * 41 + n) * 0.014 + Math.sin(k * 17) * 0.008, [x, z] = place(s.item, u, 0.05); (p.reachAt ||= new THREE.Vector3()).set(AT.x + x, y + v, AT.z + z); p.rw = Math.min(1, p.rw + dt * 2.5); if (p.rw > 0.95) { if (last) pen.line(last, [u, v], col); last = [u, v]; } }
        for (let w = 0.7; w > 0 && on; ) { const dt = yield; w -= dt; on = o.still(dt); p.rw = Math.max(0.55, p.rw - dt); }
      }
      while (p.rw > 0) { p.rw = Math.max(0, p.rw - (yield) * 2.5); }
    } else if (s.act === 'coffee' || s.act === 'water') {
      p.play(['idle_neutral_01'], 0.4); b.cup.visible = false;
      (p.reachAt ||= new THREE.Vector3()).set(AT.x + b.x + Math.sin(s.ry) * 0.46, yOf(b.at) - FY + 1.1, AT.z + b.z + Math.cos(s.ry) * 0.46);
      yield* ramp(0.6, (e) => { p.rw = e; }); for (let w = 1.1; w > 0; ) w -= yield; b.cup.visible = true; yield* ramp(0.6, (e) => { p.rw = 1 - e; });
      yield* face(b, s.ry + Math.PI); p.play(['drink_idle', 'drink_drinking'], 0.5); while (o.still(yield));
    } else if (['heat', 'print', 'open', 'laundry', 'wash'].includes(s.act)) {      // a hand on the machine, then wait for it
      p.play(['idle_neutral_01'], 0.4); b.cup.visible = false; const y = { heat: 0.98, print: 1.05, open: 1.05, laundry: 0.75, wash: 0.95 }[s.act];
      (p.reachAt ||= new THREE.Vector3()).set(AT.x + b.x + Math.sin(s.ry) * 0.42, yOf(b.at) - FY + y, AT.z + b.z + Math.cos(s.ry) * 0.42);
      yield* ramp(0.6, (e) => { p.rw = e; });
      if (s.act === 'wash') { for (let t = 0, on = true; on; ) { const dt = yield; t += dt; on = o.still(dt); p.rw = 0.85 + Math.sin(t * 9) * 0.1; } }
      else { for (let w = 0.9; w > 0; ) w -= yield; yield* ramp(0.6, (e) => { p.rw = 1 - e; }); p.play(['idle_neutral_01', 'idle_look_around_01'], 0.5); while (o.still(yield)); }
      p.rw = 0;
    } else {
      const books = s.act === 'books' || s.act === 'read'; b.fold.visible = books; if (s.cup) b.cup.visible = true; else if (books) b.cup.visible = false;
      p.play(books ? ['documents_idle'] : s.act === 'screen' ? ['idle_look_around_01', 'gestic_presentation_left_01'] : s.act === 'desk' ? ['idle_neutral_01', 'idle_breathe_01'] : s.clips || ['idle_neutral_01', 'idle_look_around_01'], 0.5);
      while (o.still(yield));
    }
  } finally {
    p.typing = 0; p.lift = 0; p.rw = 0; p.wt = 0; b.seated = false; b.fold.visible = false; if (!o.keepCup) b.cup.visible = false; pen?.free(); chair(0);
    if ((s.sit || s.on) && !out) { b.x = s.at[0]; b.z = s.at[1]; } b.sync();
  }
}
