// Walk mode: the user's own character in the office. WASD or a click on the floor, the lift, and E to talk. Loads only when it is used.
// The character lives only in this window: nothing is sent, and the agents' own data is not touched.
import * as THREE from 'three';
import { AT, LIFT, W, D } from './building.js';
import { yOf } from './handoff.js';
import { Person, warm } from './people.js';
import { cfg, set, LOOKS, woman, lookName } from './cfg.js';
import { h, btn, fail, toast } from './ui.js';
import { str } from './maps.js';
import { t } from './i18n.js';
import { spots, use as useSpot, handProps } from './use.js';

const WALK = 1.9, RUN = 3.3, NEAR = 1.8, FAR = 3.2, TAU = Math.PI * 2, E0 = () => W / 2, slot = (k) => [W / 2 - 0.72 - Math.min(k, 3) * 0.81, 0.72];
const diff = (a, b) => { const d = (b - a) % TAU; return d > Math.PI ? d - TAU : d < -Math.PI ? d + TAU : d; }, turn = (a, b, k) => a + diff(a, b) * Math.min(1, k);
const KEYS = { KeyW: 'f', ArrowUp: 'f', KeyS: 'b', ArrowDown: 'b', KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r', ShiftLeft: 'run', ShiftRight: 'run' };
const mine = (used) => { const m = cfg.settings.me || {}; return { look: LOOKS.includes(m.look) ? m.look : LOOKS.find((l) => !used.has(l)) || LOOKS[0], name: str(m.name, 24) }; };

// the cells that can be reached from a cell; without a start: the largest open part of the floor
function reach(nav, from) {
  const { nx, nz, c } = nav, fill = (s) => { const out = new Uint8Array(nx * nz), q = [s]; out[s] = 1; for (let k; (k = q.pop()) !== undefined; ) { const i = k % nx; for (const n of [i ? k - 1 : -1, i < nx - 1 ? k + 1 : -1, k - nx, k + nx]) if (n >= 0 && n < out.length && !out[n] && c[n] < 2) { out[n] = 1; q.push(n); } } return [out, out.reduce((x, y) => x + y, 0)]; };
  if (from) { const n = nav.near(...from); if (n) return fill(n[1] * nx + n[0])[0]; } let best = [new Uint8Array(nx * nz), 0]; const seen = new Uint8Array(nx * nz); for (let k = 0; k < c.length; k++) if (c[k] < 2 && !seen[k]) { const r = fill(k); r[0].forEach((v, i) => { if (v) seen[i] = 1; }); if (r[1] > best[1]) best = r; } return best[0];
}

// X: what the page gives (api, building, handoff engine, label helpers). start: { f, x, z, face } or nothing
export function walk(X, start) {
  const { B, E, cam, ctl, crew, people, byId } = X, lift = X.lift, keys = new Set(), V = new THREE.Vector3(), V2 = new THREE.Vector3(), me = { at: 0, x: 0, z: 0, y: 0, face: 0, v: 0, ride: false, lift: 0, lock: false, seated: false, p: null, cup: null, fold: null, done() {}, reset() {}, sync() { me.y = me.ride ? lift.y + 0.035 : yOf(me.at); me.p.root.position.set(me.x, me.y, me.z); me.p.root.rotation.y = me.face; ring.position.set(me.x, me.y + 0.018, me.z); ring.rotation.y = me.face; } };
  let who = mine(new Set([...people.values()].map((a) => a.look))), plan = null, state = '', act = null, calling = null, pressed = false, dead = false, near = null, held = 0, cut = null, open = null, turned = null, pose = '', clock = 0, mapAt = 0, base = null, turnNo = 0, doing = null, cupAt = 0;
  const first = !cfg.settings.me?.look, was = { zoom: ctl.zoomToCursor, pan: ctl.enablePan, polar: ctl.maxPolarAngle }, flat = (c, o) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -3 });
  const disc = (a, b, c, o) => { const m = new THREE.Mesh(a ? new THREE.RingGeometry(a, b, 48) : new THREE.CircleGeometry(b, 40), flat(c, o)); m.geometry.rotateX(-Math.PI / 2); m.renderOrder = 3; return m; };
  const ring = new THREE.Group(); ring.add(disc(0.38, 0.47, 0xffc23d, 0.95), disc(0, 0.38, 0xffc23d, 0.22)); { const s = new THREE.Shape([[0, 0.72], [0.13, 0.53], [-0.13, 0.53]].map((p) => new THREE.Vector2(...p))), m = new THREE.Mesh(new THREE.ShapeGeometry(s), flat(0xffc23d, 0.95)); m.geometry.rotateX(Math.PI / 2); m.material.side = THREE.DoubleSide; m.renderOrder = 3; ring.add(m); }
  const dest = disc(0.2, 0.27, 0x35b6ff, 0.95); dest.visible = false; crew.add(ring, dest);

  // ---------- the body
  function wear(look) { cancel(); const old = me.p, p = new Person(look, 0.4); me.p = p; Object.assign(me, handProps(p)); p.walkClip(woman(look) ? 'walk_neutral' : 'walk_neutral_02'); pose = ''; crew.add(p.root); me.sync(); p.loading.then(() => { if (me.p === p) X.join(p.root); }, fail); old?.free(); }
  const stand = (k) => { if (pose === k) return; pose = k; me.p.play(k === 'talk' ? ['gestic_talk_neutral_01', 'gestic_listen_neutral_01'] : ['idle_neutral_01', 'idle_breathe_01'], 0.4); };
  const step = (d) => { me.p.dist += d; };
  const speed = (dt, goal) => { me.v += Math.max(-14 * dt, Math.min(9 * dt, goal - me.v)); return me.v; };

  // ---------- where one can go
  const nav = () => B[me.at].nav, cellOk = (r, x, z) => { const n = nav(), [i, j] = n.cell(x, z); return r[j * n.nx + i] === 1; };
  let rk = null, rv = null; const area = () => { const n = nav(); if (rk !== n || !cellOk(rv, me.x, me.z)) { rk = n; rv = reach(n, [me.x, me.z]); } return rv; };
  function closest(x, z, max) { const n = nav(), r = area(), out = []; for (let j = 0; j < n.nz; j++) for (let i = 0; i < n.nx; i++) if (r[j * n.nx + i]) { const d = Math.hypot(n.X(i) - x, n.Z(j) - z); if (d <= max) out.push([d, n.X(i), n.Z(j)]); } if (!out.length) return null; const b = out.reduce((p, q) => (q[0] < p[0] ? q : p)); return [b[1], b[2]]; }
  function besides(a) {                              // a free place next to somebody, that can really be reached
    const r = area(); let best = null, bs = 1e9; for (const l of [0.95, 1.2, 1.5]) for (let k = 0; k < 16; k++) { const y = (k / 16) * TAU, x = a.x + Math.sin(y) * l, z = a.z + Math.cos(y) * l; if (!cellOk(r, x, z)) continue; const s = l * 2 + Math.abs(Math.abs(diff(a.face, y)) - 0.9) * 0.9 + Math.hypot(x - me.x, z - me.z) * 0.12; if (s < bs) { bs = s; best = [x, z]; } } return best || closest(a.x, a.z, 5);
  }

  // ---------- scripted steps. Each is a generator that gets the frame time
  function* along(pts, enough) {
    const len = pts.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0), 0), top = () => (keys.has('run') || len > 5 ? RUN * 0.8 : WALK); state = 'walk';
    for (let i = 1; i < pts.length; i++) for (;;) { const [x, z] = pts[i], l = Math.hypot(x - me.x, z - me.z); if (l < 0.012) break; const dt = yield; if (enough?.()) return; const d = Math.min(l, speed(dt, i === pts.length - 1 ? Math.min(top(), Math.sqrt(5 * l) + 0.12) : top()) * dt), dx = x - me.x, dz = z - me.z; me.x += (dx / l) * d; me.z += (dz / l) * d; me.face = turn(me.face, Math.atan2(dx, dz), dt * 10); step(d); }
    me.v = 0; state = '';
  }
  const wait = function* (s) { while (s > 0) s -= yield; }, face = function* (y) { for (let s = 0.35; s > 0; ) { const dt = yield; s -= dt; me.face = turn(me.face, y, dt * 11); } me.face = y; };
  const route = (p) => { const l = nav().path([me.x, me.z], p); return l && cellOk(area(), ...p) ? l : null; };
  function* keepLift(g) { calling = g; for (let r = g.next(); !r.done; ) r = g.next(yield); calling = null; }      // stepped by hand: when the user walks away, the lift still arrives
  function* ride(f) {                                // the same lift and the same queue as the agents
    const q = lift.queue, rank = () => { let k = 0; for (const o of q) { if (o === me) break; if (o.at === me.at && !o.ride) k++; } return k; };
    me.lift = 1; q.push(me); let pos = rank(); const way = route(slot(pos)); if (!way) { freeLift(); toast(t('yNoWay')); return false; } yield* along(way);
    for (;;) {
      const k = rank(); if (k < pos) { pos = k; yield* along([[me.x, me.z], slot(k)]); } state = 'lift';
      if (!pos && !pressed) { const [bx, by, bz] = LIFT.button; yield* face(Math.atan2(bx - me.x, bz - me.z) + 0.12); me.p.reachAt = new THREE.Vector3(AT.x + bx - 0.02, me.y - 0.02 + by, AT.z + bz); for (let s = 0; s < 1; ) { s = Math.min(1, s + (yield) / 0.35); me.p.rw = s; } pressed = true; E.calls[me.at]++; for (let s = 1; s > 0; ) { s = Math.max(0, s - (yield) / 0.35); me.p.rw = s; } yield* face(Math.PI / 2 + 0.45); }
      if (q[0] === me && pressed) break; yield;
    }
    const at = me.at; yield* keepLift((function* () { yield* lift.move(at); yield* lift.doors(1); })()); E.calls[at] = 0; pressed = false; me.lock = true;
    yield* along([[me.x, me.z], [E0() - 0.55, 0.1], [E0() + 0.1, 0], [LIFT.x - 0.05, 0]]); state = 'ride'; yield* face(-Math.PI / 2); me.ride = true; yield* lift.doors(0); yield* lift.move(f); me.at = f; yield* lift.doors(1); me.ride = false;
    yield* along([[me.x, me.z], [E0() + 0.1, -0.05], [E0() - 0.6, -0.12], [E0() - 1.3, -0.3]]); freeLift(); return !dead;
  }
  function freeLift() { const i = lift ? lift.queue.indexOf(me) : -1; if (i >= 0) lift.queue.splice(i, 1); if (pressed) E.calls[me.at] = 0; pressed = false; me.lift = 0; me.ride = me.lock = false; if (me.p) me.p.rw = 0; }
  function* visit(id) {                              // walk to a person, also to another floor, also when the person moves on
    for (let n = 0; n < 30; n++) {
      const a = byId.get(id); if (!a) return; if (a.ride) { yield* wait(0.3); n -= 0.9; continue; } if (a.at !== me.at) { if (!(yield* ride(a.at))) return; continue; }
      const x = a.x, z = a.z, p = besides(a), way = p && route(p); if (!way) { toast(t('yNoWay')); return; } yield* along(way, () => a.at !== me.at || Math.hypot(a.x - x, a.z - z) > 0.8); if (a.at === me.at && !a.ride && Math.hypot(a.x - me.x, a.z - me.z) < NEAR + 0.4 || Math.hypot(p[0] - me.x, p[1] - me.z) < 0.1 && Math.hypot(a.x - x, a.z - z) < 0.2) return void (yield* meet(a));
    }
  }
  // ---------- use a thing: walk to it, then sit, write, pour a coffee ... until the user moves or presses E again
  const free = (f) => { const used = E.used(f); return spots(B[f].fl).filter((s) => !used.has(s.key)); };
  // where the camera can see the person at this thing: a screen, a wall or a tall unit must not stand in between
  function view(s) {
    const g = B[me.at].fl.g, ray = new THREE.Raycaster(), y = yOf(me.at), head = new THREE.Vector3(AT.x + s.x, y + (s.sit ? 1.1 : 1.55), AT.z + s.z), chest = head.clone().setY(head.y - 0.4), dir = new THREE.Vector3(), from = new THREE.Vector3(); ray.camera = cam; g.updateWorldMatrix(true, true);
    const solid = (h) => { for (let o = h.object; o && o !== g; o = o.parent) if (!o.visible) return false; const m = [h.object.material].flat()[0]; return !(m?.transparent && m.opacity < 0.6); };
    const clear = (to) => { dir.subVectors(to, from); const d = dir.length(); ray.set(from, dir.divideScalar(d)); ray.far = d - 0.45; return !ray.intersectObject(g, true).some(solid); };
    for (const up of [0.45, 0.8]) for (const a of [0.55, -0.55, 0.15, 1.15, -1.15, 1.8, -1.8, Math.PI]) {
      const yaw = s.ry + Math.PI + a, o = new THREE.Vector3(Math.sin(yaw), up, Math.cos(yaw)).normalize(); from.copy(head).addScaledVector(o, Math.min(dist, 7.6)); if (clear(head) && clear(chest)) return o;
    }
    return null;
  }
  function* activity(s) {
    const f = me.at, p = closest(s.at[0], s.at[1], 1.3), way = p && route(p); if (!way) return void toast(t('yNoWay')); yield* along(way);
    if (!free(f).includes(s)) return void toast(t('uBusy'));
    const d = { s, stop: false, eye: view(s) }, key = `${f}:${s.key}`; doing = d; E.taken.add(key); pose = ''; me.cup.visible = me.cup.visible && !s.sit; ask();
    if (s.item) X.station?.open(f, s.item.id);
    try { yield* useSpot(me, s, { chairs: B[f].chairs, group: B[f].fl.g, keepCup: true, still: () => !d.stop }); } finally { E.taken.delete(key); if (s.item) X.station?.close(); doing = null; pose = ''; cupAt = clock + 30; ask(); }
  }
  const goUse = (s) => { X.drop(); run(activity(s), s.at); };
  function hit(r) {                                  // the thing under the mouse, on the floor where the character is
    let best = null, bd = 1e9; for (const s of free(me.at)) { V.set(AT.x + s.top[0], yOf(me.at) + s.top[1], AT.z + s.top[2]); if (r.distanceToPoint(V) > (s.r || (s.act === 'board' || s.act === 'screen' ? 0.6 : 0.36))) continue; const d = r.origin.distanceTo(V); if (d < bd) { bd = d; best = s; } } return best;
  }
  function* meet(a) { yield* face(Math.atan2(a.x - me.x, a.z - me.z)); X.meet(a); }
  function run(g, mark) { if (!cancel()) return false; plan = g; g.next(); dest.visible = !!mark; if (mark) dest.position.set(mark[0], yOf(me.at) + 0.02, mark[1]); shut(); X.touch(); return true; }
  function cancel() {
    if (!plan) return true; if (me.lock) return false; plan.return(); plan = null; dest.visible = false; state = ''; if (!calling) { freeLift(); return true; }
    const g = calling, S = { at: me.at, ride: false, x: 99, z: 99, done() {}, reset() {}, sync() {} }, q = lift.queue; calling = null; q[q.indexOf(me)] = S; freeLift(); const rest = (function* () { while (!g.next(yield).done); q.splice(q.indexOf(S), 1); })(); rest.next(); E.run.push({ a: S, b: null, gen: rest, job: null }); return true;
  }

  // ---------- commands
  const goTo = (a) => { if (!a) return; X.drop(); run(visit(a.m.id)); }, floor = (f) => { if (f < 0 || !B[f] || !lift || f === me.at && !me.ride) return shut(); X.drop(); run(ride(f)); };
  const point = (x, z) => { if (me.ride || Math.abs(x) > W / 2 || Math.abs(z) > D / 2) return; const p = closest(x, z, 1.3), way = p && route(p); if (!way) return toast(t('yNoWay')); X.drop(); run(along(way), p); };
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0)); function click(e) { X.aim(e); if (me.ride) return; const a = X.hitA(); if (a) return goTo(a); const s = hit(X.ray.ray); if (s) return goUse(s); const q = X.station?.hit(X.ray.ray); if (q) return X.station.open(q.f, q.item.id); plane.constant = -yOf(me.at); const p = X.ray.ray.intersectPlane(plane, V); if (p) point(p.x - AT.x, p.z - AT.z); }
  const use = () => { if (open) return shut(); if (doing) { doing.stop = true; return; } if (!near || plan) return; if (near === 'lift') floors(); else if (near.card) X.station.open(near.card.f, near.card.item.id); else if (typeof near.act === 'string') goUse(near); else run(meet(near)); };
  const input = (e) => e.target?.matches?.('input,textarea,select,[contenteditable]') || document.querySelector('dialog[open]') || X.state.F;
  function down(e) {
    if (input(e) || e.ctrlKey || e.altKey || e.metaKey) return; const k = KEYS[e.code]; if (k) { keys.add(k); if (e.code.startsWith('Arrow')) e.preventDefault(); return; } if (e.repeat) return; if (e.code === 'KeyE') { e.preventDefault(); use(); }
    const n = /^(?:Digit|Numpad)([1-9])$/.exec(e.code); if (n && open === 'lift') floor(n[1] - 1);
  }
  const upKey = (e) => { const k = KEYS[e.code]; if (k) keys.delete(k); }, blur = () => keys.clear(), hold = (e) => { if (e.type === 'pointerdown' || e.buttons) held = performance.now(); };

  // ---------- by hand: relative to the camera, along walls instead of through them
  function manual(dt) {
    const x = keys.has('r') - keys.has('l'), y = keys.has('f') - keys.has('b'), n = nav(); if (!x && !y) { speed(dt, 0); if (me.v < 0.05) me.v = 0; push(n); return false; }
    const a = Math.atan2(ctl.target.x - cam.position.x, ctl.target.z - cam.position.z), dir = Math.atan2(Math.sin(a) * y - Math.cos(a) * x, Math.cos(a) * y + Math.sin(a) * x); me.face = turn(me.face, dir, dt * 11); if (!n.free(me.x, me.z)) { const c = n.near(me.x, me.z); if (c) { me.x = turnTo(me.x, n.X(c[0]), dt); me.z = turnTo(me.z, n.Z(c[1]), dt); } }
    let l = speed(dt, keys.has('run') ? RUN : WALK) * dt, moved = 0; while (l > 1e-4) { const d = Math.min(0.09, l), dx = Math.sin(dir) * d, dz = Math.cos(dir) * d; l -= d; if (n.free(me.x + dx, me.z + dz)) { me.x += dx; me.z += dz; moved += d; } else if (Math.abs(dx) > 1e-3 && n.free(me.x + dx, me.z)) { me.x += dx; moved += Math.abs(dx); } else if (Math.abs(dz) > 1e-3 && n.free(me.x, me.z + dz)) { me.z += dz; moved += Math.abs(dz); } else { me.v = Math.min(me.v, 0.3); break; } } step(moved); push(n); return true;
  }
  const turnTo = (a, b, dt) => a + (b - a) * Math.min(1, dt * 12);
  function push(n) { for (const a of people.values()) { if (a.at !== me.at || a.ride || a.seated) continue; const dx = me.x - a.x, dz = me.z - a.z, l = Math.hypot(dx, dz); if (l > 0.5 || l < 1e-3) continue; const x = a.x + (dx / l) * 0.5, z = a.z + (dz / l) * 0.5; if (n.free(x, z)) { me.x = x; me.z = z; } } }

  function update(dt) {
    if (!me.p.ready) return; clock += dt; if (plan && !me.lock && ['f', 'b', 'l', 'r'].some((k) => keys.has(k))) { if (doing) doing.stop = true; else cancel(); } let going = false; if (me.cup.visible && !doing && clock > cupAt) me.cup.visible = false;
    if (plan) { let r; try { r = plan.next(dt); } catch (e) { console.error('walk', e); r = { done: true }; freeLift(); } if (r.done) { plan = null; dest.visible = false; state = ''; } going = me.v > 0.05; X.touch(); } else { going = manual(dt); state = going ? 'walk' : ''; if (going || me.v) X.touch(); }
    me.p.wt = Math.min(1, me.v / 0.7); me.sync(); const s = X.sel(), a = s && s.at === me.at && !s.ride && !E.busy(s) ? s : null;
    if (s && !plan && (!X.talking() || s.at !== me.at || Math.hypot(s.x - me.x, s.z - me.z) > FAR)) X.drop();
    if (turned && turned !== a) { if (E.busy(turned) || E.away(turned) || turned.seated || !people.has(turned.m.id)) turned = null; else { turned.face = turn(turned.face, turned.home.ry, dt * 5); turned.sync(); if (Math.abs(diff(turned.face, turned.home.ry)) < 0.02) turned = null; } }
    if (a && !a.seated && !plan && !doing) { turned = a; a.face = turn(a.face, Math.atan2(me.x - a.x, me.z - a.z), dt * 5); a.sync(); }      // a standing person looks at you while you talk
    if (!doing) stand(s && !plan && !going ? 'talk' : 'idle'); me.p.update(dt); if (dest.visible) { const k = 1 + 0.18 * Math.sin(clock * 6); dest.scale.set(k, 1, k); }
    let b = null, bd = NEAR; if (!plan && !s) { for (const o of people.values()) if (o.at === me.at && !o.ride) { const d = Math.hypot(o.x - me.x, o.z - me.z); if (d < bd) { bd = d; b = o; } } if (lift) { const d = Math.hypot(E0() - 0.5 - me.x, me.z - 0.2) * 0.9; if (d < 1.7 && d < bd) { b = 'lift'; bd = d; } } if (b !== 'lift') for (const q of free(me.at)) { const d = Math.min(Math.hypot(q.at[0] - me.x, q.at[1] - me.z), Math.hypot(q.x - me.x, q.z - me.z)) * 1.1; if (d < 1.1 && d < bd) { bd = d; b = q; } } if (!b && X.station) { const q = X.station.near(me.at, me.x, me.z, 0.8); if (q) b = X.station.card(q); } } if (b !== near) { near = b; ask(); } if (open === 'lift' && near !== 'lift') shut();
  }

  // ---------- the camera stays behind the character. Dragging turns it, and it goes back by itself on the way
  let dist = 7.6; const behind = () => new THREE.Vector3(-Math.sin(me.face) * dist * 0.9, dist * 0.436, -Math.cos(me.face) * dist * 0.9);
  function camera(dt) {
    const f = me.ride ? -1 : me.at; if (X.focus() !== f) { X.show(f); if (!me.ride) mapAt = 0; cut = null; } const mode = f + (me.ride ? 'r' : ''); V.set(AT.x + me.x, me.y + (me.seated ? 1.05 : 1.3), AT.z + me.z); const s = X.sel(), talk = s && !plan && !me.ride && s.at === me.at && !s.ride ? s : null; if (talk) { V.x += (s.x - me.x) / 2; V.z += (s.z - me.z) / 2; }
    if (cut?.mode !== mode) cut = { mode, k: 0, d: first && !cut ? 1.2 : 0.9, t0: ctl.target.clone(), o0: cam.position.clone().sub(ctl.target), o1: me.ride ? new THREE.Vector3(6.4, 1.6, 9.4) : behind() };
    ctl.enabled = true; ctl.minDistance = 1.8; ctl.maxDistance = 15; ctl.maxPolarAngle = 1.35; ctl.zoomToCursor = false; ctl.enablePan = false; if (cut.k < 1) { ctl.maxDistance = 200; ctl.enabled = false; cut.k = Math.min(1, cut.k + dt / cut.d); const k = cut.k * cut.k * (3 - 2 * cut.k); ctl.target.lerpVectors(cut.t0, V, k); cam.position.copy(ctl.target).add(V2.lerpVectors(cut.o0, cut.o1, k)); X.touch(); return; }
    V2.subVectors(V, ctl.target).multiplyScalar(Math.min(1, dt * (talk ? 3 : 10))); ctl.target.add(V2); cam.position.add(V2); if (!me.ride) dist = cam.position.distanceTo(ctl.target);
    if (talk && performance.now() - held > 1500) { V2.subVectors(cam.position, ctl.target); const d = diff(Math.atan2(V2.x, V2.z), me.face + Math.PI + 0.95); if (Math.abs(d) > 0.01) { V2.applyAxisAngle(UP, d * Math.min(1, dt * 2.4)); cam.position.copy(ctl.target).add(V2); X.touch(); } }      // from the side, so both are seen: the character left, the other person and the card right
    if (doing?.eye && !talk && performance.now() - held > 1500) { V2.subVectors(cam.position, ctl.target); const len = V2.length(); V2.divideScalar(len); if (V2.distanceTo(doing.eye) > 0.01) { V2.lerp(doing.eye, Math.min(1, dt * 2.6)).normalize().multiplyScalar(len); cam.position.copy(ctl.target).add(V2); X.touch(); } }
    if (me.v > 0.5 && !me.ride && performance.now() - held > 1500) { V2.subVectors(cam.position, ctl.target); const d = diff(Math.atan2(V2.x, V2.z), me.face + Math.PI), r = Math.min(1, dt * 1.5) * (plan ? d : Math.sin(d)); V2.applyAxisAngle(UP, r); cam.position.copy(ctl.target).add(V2); }
  }
  const UP = new THREE.Vector3(0, 1, 0);

  // ---------- on the screen: name above the head, own card, small map, and what E does
  const nm = h('span'), st = h('small'), lab = h('div', { class: 'lab you' }, h('div', { class: 'tag' }, h('i', { class: 'd' }), nm, st)); X.labels.append(lab);
  const pic = h('img', { alt: '', width: 46, height: 46 }), nm2 = h('b'), st2 = h('small'), box = h('button', { type: 'button', id: 'you', class: 'glass', title: t('yChange'), onclick: () => (open === 'look' ? shut() : looksP()) }, pic, h('span', {}, nm2, st2), h('u', { text: t('yChange') }));
  const mini = h('canvas', { width: 400, height: Math.round((400 * D) / W) }), title = h('b'), mapB = h('div', { id: 'mini', class: 'glass' }, title, mini), e1 = btn('', use, 'glass', { id: 'eKey' }), pane = h('section', { id: 'youPane', class: 'glass ui' }); e1.hidden = pane.hidden = true; document.body.append(box, mapB, e1, pane);
  mini.onclick = (e) => { const r = mini.getBoundingClientRect(); point(((e.clientX - r.left) / r.width - 0.5) * W, ((e.clientY - r.top) / r.height - 0.5) * D); };
  const name = () => who.name || t('you'), says = () => { const s = X.sel(); return doing && !state ? t('uIng.' + doing.s.act) : state ? t(state) : s ? t('yWith', s.m.short) : t('idle'); };
  function names() { nm.textContent = nm2.textContent = name(); pic.src = `/assets/people/${who.look}/thumb.webp`; }
  function ask() { e1.hidden = !(near || doing) || !!open; if (doing) e1.replaceChildren(h('kbd', { text: 'E' }), t(doing.s.sit ? 'uUp' : 'uStop')); else if (near) e1.replaceChildren(h('kbd', { text: 'E' }), near === 'lift' ? t('yLift') : near.card ? t('stShow') : typeof near.act === 'string' ? t('u.' + near.act) : t('yTalk', near.m.short)); }
  function shut() { open = null; pane.hidden = true; pane.replaceChildren(); ask(); }
  function panel(k, head, ...kids) { open = k; pane.className = 'glass ui ' + k; pane.replaceChildren(h('div', { class: 'hd' }, h('b', { text: head }), btn('×', shut, 'x', { 'aria-label': t('close') })), ...kids); pane.hidden = false; ask(); }
  const floors = () => panel('lift', t('yWhich'), h('div', { class: 'list' }, ...B.map((b, i) => btn('', () => floor(i), i === me.at ? 'on' : '', { disabled: i === me.at })).map((e, i) => { e.append(h('kbd', { text: i + 1 }), B[i].label); return e; }).reverse()));
  const keep = () => set({ me: { look: who.look, name: who.name } }).catch(fail);
  function looksP(sex = 'all') {
    const inp = h('input', { type: 'text', maxlength: 24, placeholder: t('you'), 'aria-label': t('yName') }); inp.value = who.name; inp.oninput = () => { who.name = str(inp.value, 24); names(); }; inp.onchange = keep; inp.onkeydown = (e) => { if (e.key === 'Enter') { inp.blur(); shut(); } };
    const chip = (k, n) => btn(n, () => looksP(k), sex === k ? 'on' : ''), L = LOOKS.filter((l) => sex === 'all' || woman(l) === (sex === 'w'));
    panel('look', t('yMe'), h('label', {}, h('span', { text: t('yName') }), inp), h('div', { class: 'chips' }, chip('all', t('cAll')), chip('w', t('cWomen')), chip('m', t('cMen'))), h('div', { class: 'grid' }, ...L.map((l) => { const b = btn('', () => change(l, b), l === who.look ? 'on' : '', { title: lookName(l), 'aria-label': lookName(l), 'data-l': l }); b.append(h('img', { src: `/assets/people/${l}/thumb.webp`, alt: '', loading: 'lazy' })); return b; })), btn(t('yGo'), shut, 'pri'));
  }
  async function change(l, b) { const n = ++turnNo; b.classList.add('wait'); try { await warm(l); } catch (e) { fail(e); } b.classList.remove('wait'); if (n !== turnNo || dead) return; who.look = l; wear(l); names(); keep(); pane.querySelectorAll('.grid .on').forEach((x) => x.classList.remove('on')); b.classList.add('on'); X.touch(); }
  function drawMap() {
    const n = nav(), g = mini.getContext('2d'), w = mini.width, hh = mini.height, k = w / W, px = (x) => (x + W / 2) * k, pz = (z) => (z + D / 2) * k;
    if (base?.n !== n) { const c = document.createElement('canvas'); c.width = n.nx; c.height = n.nz; const q = c.getContext('2d'), d = q.createImageData(n.nx, n.nz); n.c.forEach((v, i) => d.data.set(v > 1 ? [150, 168, 186, 255] : [247, 250, 252, 255], i * 4)); q.putImageData(d, 0, 0); base = { n, c }; title.textContent = B[me.at].label; }
    g.clearRect(0, 0, w, hh); g.imageSmoothingEnabled = true; g.drawImage(base.c, 0, 0, w, hh); if (lift) { g.fillStyle = '#2b6fb3'; g.fillRect(w - 13, pz(0) - 16, 13, 32); }
    const s = X.sel(); for (const a of people.values()) if (a.at === me.at && !a.ride) { g.beginPath(); g.arc(px(a.x), pz(a.z), a === s ? 11 : 8, 0, TAU); g.fillStyle = { working: '#22b45c', paused: '#ffab00' }[a.st] || '#6d7b8c'; g.fill(); g.lineWidth = 3; g.strokeStyle = '#fff'; g.stroke(); }
    if (dest.visible) { g.beginPath(); g.arc(px(dest.position.x), pz(dest.position.z), 9, 0, TAU); g.lineWidth = 4; g.strokeStyle = '#1f9be6'; g.stroke(); }
    g.save(); g.translate(px(me.x), pz(me.z)); g.rotate(-me.face); g.beginPath(); g.moveTo(0, 17); g.lineTo(11, -11); g.lineTo(0, -5); g.lineTo(-11, -11); g.closePath(); g.fillStyle = '#f5a300'; g.fill(); g.lineWidth = 3; g.strokeStyle = '#3b2a00'; g.stroke(); g.restore();
  }
  // runs before the other labels: they keep free of this one
  function label(put) {
    const s = says(), s2 = `${s} · ${B[me.at].label}`; if (st2.textContent !== s2) { st.textContent = s; st2.textContent = s2; act = null; } if (performance.now() - mapAt > 90 && !me.ride) { mapAt = performance.now(); drawMap(); }
    V.set(AT.x + me.x, me.y + (me.seated ? 1.55 : 1.98), AT.z + me.z); const q = put(lab, V, 0, me.p.ready); if (!q) return []; act ||= [lab.offsetWidth, lab.offsetHeight]; lab.style.transform = `translate(${q[0].toFixed(1)}px,${q[1].toFixed(1)}px) translate(-50%,-100%)`; return [{ x: q[0], y: q[1], w: act[0], h: act[1] }];
  }

  // ---------- start and end
  { const f = Math.min(B.length - 1, Math.max(0, start?.f ?? (X.focus() >= 0 ? X.focus() : 0))); me.at = f; const n = nav(), r = lift ? reach(n, [E0() - 1.3, -0.3]) : reach(n); let bd = 1e9; const [x, z] = start ? [start.x, start.z] : lift ? [E0() - 2.2, 0.6] : [0, D / 2]; for (let j = 0; j < n.nz; j++) for (let i = 0; i < n.nx; i++) if (r[j * n.nx + i]) { const d = Math.hypot(n.X(i) - x, n.Z(j) - z); if (d < bd) { bd = d; me.x = n.X(i); me.z = n.Z(j); } } me.face = start?.face ?? (lift ? -Math.PI / 2 : Math.PI); }
  wear(who.look); names(); addEventListener('keydown', down); addEventListener('keyup', upKey); addEventListener('blur', blur); X.el.addEventListener('pointerdown', hold); X.el.addEventListener('pointermove', hold); if (first) { looksP(); keep(); }
  return {
    me, update, camera, label, click, hit, goTo, goUse, floor, spots: () => free(me.at), get moving() { return !!plan || me.v > 0; }, get at() { return { f: me.at, x: me.x, z: me.z, face: me.face }; }, get near() { return near; }, get plan() { return !!plan; }, look: () => who.look,
    esc() { if (open) { shut(); return true; } if (doing) { doing.stop = true; return true; } if (plan && cancel()) return true; return !!plan; },
    free() {
      dead = true; removeEventListener('keydown', down); removeEventListener('keyup', upKey); removeEventListener('blur', blur); X.el.removeEventListener('pointerdown', hold); X.el.removeEventListener('pointermove', hold); for (const e of [lab, box, mapB, e1, pane]) e.remove();
      if (turned && !E.busy(turned) && !turned.seated) { turned.face = turned.home.ry; turned.sync(); } if (!cancel()) E.run.push({ a: me, b: null, gen: plan, job: null });      // in the lift: the empty ride goes on to its end, so the lift stays right for the agents
      me.p.free(); for (const o of [ring, dest]) { o.removeFromParent(); o.traverse((m) => { m.geometry?.dispose(); m.material?.dispose(); }); } ctl.zoomToCursor = was.zoom; ctl.enablePan = was.pan; ctl.maxPolarAngle = was.polar; ctl.enabled = true;
    },
  };
}
