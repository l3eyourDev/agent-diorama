// Work handed from one agent to another: stand up, walk, call the lift, ride, talk, walk back.
// Each trip is a generator that gets the frame time. Nothing here writes to OpenBot.
import * as THREE from 'three';
import { AT, LIFT, FH, W } from './building.js';
import { curve, at } from './nav.js';
import { t } from './i18n.js';

const FY = 0.02, MAX = 3, BIG = 10;
const slot = (k) => [W / 2 - 0.72 - Math.min(k, 3) * 0.81, 0.72], E0 = () => W / 2;
const turn = (a, b, k) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return a + d * Math.min(1, k); };

export function engine({ B, lift, changed }) {
  const jobs = [], run = []; let n = 0;
  const calls = B.map(() => 0), play = [];               // play: agents on a break (life.js). Work always comes first
  const E = {
    jobs, run, calls, play, taken: new Set(),
    away: (a) => play.some((r) => r.a === a || r.b === a),
    recall(a) { for (const r of play) if (r.a === a || r.b === a) r.stop = true; },
    unplay(a) { for (const r of [...play]) if (r.a === a || r.b === a) { const i = play.indexOf(r), other = r.a === a ? r.b : r.a; play.splice(i, 1); r.gen.return(); if (other && other !== r.b) other.reset(); } },
    calm() { for (const r of [...play]) { E.unplay(r.a); r.a.reset(); } },
    add(o) { const j = { id: o.id || 'x' + ++n, state: 'wait', t: Date.now(), ...o }; jobs.push(j); changed(); return j; },
    busy: (a) => run.some((r) => r.a === a || r.b === a),
    of: (a) => run.find((r) => r.a === a),
    drop(a) { E.unplay(a); for (const r of [...run]) if (r.a === a || r.b === a) { r.gen.return(); run.splice(run.indexOf(r), 1); if (r.job) r.job.state = 'cancel'; if (r.a !== a) { r.a.reset(); } else if (r.b && r.b !== a) r.b.pose(0.6); } for (const j of jobs) if (j.state === 'wait' && (j.a === a || j.b === a)) j.state = 'cancel'; changed(); },
    update(dt) {
      clock += dt;
      for (const j of jobs) if (j.state === 'wait') { E.recall(j.a); E.recall(j.b); }
      if (run.length < MAX) { const w = jobs.find((j) => j.state === 'wait' && !E.busy(j.a) && !E.busy(j.b) && !E.away(j.a) && !E.away(j.b) && j.a.p.ready && j.b.p.ready); if (w) start(w.a, w.b, trip(w), w); }
      for (const r of [...run]) { let d; try { d = r.gen.next(dt).done; } catch (e) { console.error('trip', e); d = true; r.a.reset(); } if (d) { const i = run.indexOf(r); if (i >= 0) run.splice(i, 1); r.a.done(); r.b?.done(); changed(); } }
      if (jobs.length > 60) jobs.splice(0, jobs.length - 60);
    },
    move(a) { if (!E.busy(a)) start(a, null, relocate(a), null); },          // status changed: walk to the new place
    BIG,
  };
  const standAt = (h) => h.stand || [h.x, h.z];
  let clock = 0; const last = {};                 // people on one floor get up one after the other, so they do not meet in the same spot
  function* later(d, gen) { yield; while (d > 0) d -= yield; yield* gen; }
  function start(a, b, gen, job) { const f = a.at, d = Math.max(0, (last[f] ?? -9) + 2.4 - clock); last[f] = clock + d; gen = later(d, gen); run.push({ a, b, gen, job }); gen.next(); }
  const set = (j, s) => { if (j) { j.state = s; changed(); } };

  // ---- small steps
  function* wait(t) { while (t > 0) t -= yield; }
  function* face(a, y, t = 0.45) { while (t > 0) { const dt = yield; t -= dt; a.face = turn(a.face, y, dt * 9); a.sync(); } a.face = y; a.sync(); }
  function* standUp(a) {
    const h = a.home; if (!a.seated) return; a.seated = false; a.p.typing = 0; a.p.lift = 0; a.cup.visible = false; a.p.play(['idle_neutral_01'], 0.95); const s = h.stand || [h.x, h.z], x0 = a.x, z0 = a.z; let k = 0;
    while (k < 1) { k = Math.min(1, k + (yield) / 0.95); const e = k * k * (3 - 2 * k); a.x = x0 + (s[0] - x0) * e; a.z = z0 + (s[1] - z0) * e; if (h.chair !== undefined) B[a.f].chairs.set(h.chair, 0.42 * e); a.sync(); }
  }
  function* sitDown(a) {
    const h = a.home; yield* face(a, h.ry); a.pose(h.sit ? 0.95 : 0.5); const seat = a.seated, x0 = a.x, z0 = a.z; let k = 0;
    while (k < 1) { k = Math.min(1, k + (yield) / 0.95); const e = k * k * (3 - 2 * k); a.x = x0 + (h.x - x0) * e; a.z = z0 + (h.z - z0) * e; if (seat && h.chair !== undefined) B[a.f].chairs.set(h.chair, 0.42 * (1 - e)); a.sync(); }
  }
  // someone right in front on the same floor: wait a moment
  const blocked = (a) => [...run, ...play].some(({ a: o }) => o !== a && o.at === a.at && !o.ride && Math.hypot(o.x - a.x, o.z - a.z) < 0.72 && Math.sin(a.face) * (o.x - a.x) + Math.cos(a.face) * (o.z - a.z) > 0.25 && Math.cos(o.face - a.face) > -0.3);
  function* walk(a, pts) {
    const c = curve(pts); let s = 0, v = 0, hold = 0; if (c.len < 0.03) return; const vm = a.p.speed * 1.08; const [, , y0] = at(c, 0.05); if (Math.abs(turn(0, y0 - a.face, 1)) > 1.6) yield* face(a, y0, 0.32);
    while (s < c.len - 0.004) { const dt = yield; let g = Math.min(vm, Math.sqrt(2 * 2.4 * (c.len - s)) + 0.08); if (hold < 2.5 && blocked(a)) { g = 0; hold += dt; } v += Math.max(-5 * dt, Math.min(2.6 * dt, g - v)); const d = Math.min(c.len - s, v * dt); s += d; const [x, z, y] = at(c, s); a.x = x; a.z = z; a.face = turn(a.face, y, dt * 8); a.p.dist += d; a.p.wt = Math.min(1, v / 0.7); a.sync(); }
    a.p.wt = 0;
  }
  function* to(a, p) { yield* walk(a, B[a.at].nav.path([a.x, a.z], p) || [[a.x, a.z], p]); }

  // ---- the lift
  function* ride(a, f, j) {
    const q = lift.queue; set(j, 'walk'); a.lift = 1; const rank = () => { let k = 0; for (const o of q) { if (o === a) break; if (o.at === a.at && !o.ride) k++; } return k; };
    q.push(a); let pos = rank(); yield* to(a, slot(pos));
    const btn = () => { calls[a.at]++; };
    let pressed = false; for (;;) { const k = rank(); if (k < pos) { pos = k; yield* walk(a, [[a.x, a.z], slot(k)]); }
      if (pos === 0 && !pressed) { pressed = true; set(j, 'press'); const [bx, by, bz] = LIFT.button; yield* face(a, Math.atan2(bx - a.x, bz - a.z) + 0.12, 0.35); a.p.reachAt = new THREE.Vector3(AT.x + bx - 0.02, a.y - FY + by, AT.z + bz); for (let t = 0; t < 1; ) { t = Math.min(1, t + (yield) / 0.5); a.p.rw = t * t * (3 - 2 * t); } btn(); yield* wait(0.28); for (let t = 1; t > 0; ) { t = Math.max(0, t - (yield) / 0.45); a.p.rw = t * t * (3 - 2 * t); } a.p.rw = 0; set(j, 'lift'); yield* face(a, Math.PI / 2 + 0.45, 0.4); }
      if (q[0] === a && pressed) break; yield; }
    if (lift.at !== a.at) yield* lift.move(a.at); yield* lift.doors(1); calls[a.at] = 0; yield* wait(0.35);
    yield* walk(a, [[a.x, a.z], [E0() - 0.55, 0.1], [E0() + 0.1, 0], [LIFT.x - 0.05, 0]]); yield* face(a, -Math.PI / 2, 0.7); a.ride = true; set(j, 'ride'); yield* wait(0.3); yield* lift.doors(0); yield* wait(0.2);
    yield* lift.move(f); a.at = f; yield* wait(0.15); yield* lift.doors(1); a.ride = false; a.sync(); set(j, 'walk'); yield* wait(0.2); yield* walk(a, [[a.x, a.z], [E0() + 0.1, -0.05], [E0() - 0.6, -0.12], [E0() - 1.3, -0.3]]); q.shift(); a.lift = 0;
  }
  const free = (a) => { const i = lift ? lift.queue.indexOf(a) : -1; if (i >= 0) lift.queue.splice(i, 1); a.lift = 0; a.ride = false; a.p.rw = 0; a.p.wt = 0; };

  // ---- the listener turns to the visitor
  function* listen(b, a) {
    const h = b.home, y = Math.atan2(a.x - b.x, a.z - b.z); b.busy = 1;
    if (b.seated && h.chair !== undefined) { b.p.typing = 0; b.p.play(['sit_chair_idle_neutral_01'], 0.7); const d = Math.max(-0.95, Math.min(0.95, turn(0, y - h.ry, 1))); for (let k = 0; k < 1; ) { k = Math.min(1, k + (yield) / 0.7); const e = k * k * (3 - 2 * k); b.swing(0.2 * e, d * e); } }
    else if (!b.seated) { b.cup.visible = false; b.p.play(['gestic_listen_neutral_01'], 0.5); yield* face(b, y, 0.5); }
  }
  function* unlisten(b) { const h = b.home; b.busy = 0; if (b.seated && h.chair !== undefined) { const d = turn(0, b.face - h.ry, 1); b.pose(0.8); for (let k = 1; k > 0; ) { k = Math.max(0, k - (yield) / 0.7); const e = k * k * (3 - 2 * k); b.swing(0.2 * e, d * e); } } else { b.pose(0.5); yield* face(b, h.ry, 0.5); } }

  const tell = (a, b, j, s) => { const w = [...(j.h?.work || '')]; a.say(t('giving', b.m.short), s, w.length > 90 ? w.slice(0, 90).join('') + '…' : w.join('')); };
  function* visit(a, b, j) {
    if (a.at !== b.at) yield* ride(a, b.at, j); set(j, 'walk'); yield* to(a, B[b.at].nav.beside(b.x, b.z, b.face, [a.x, a.z])); yield* face(a, Math.atan2(b.x - a.x, b.z - a.z), 0.4);
    set(j, 'talk'); a.p.play(['gestic_talk_neutral_01'], 0.5); yield* listen(b, a); tell(a, b, j, 4); yield* wait(j.h?.work ? 3.6 : 2.4); a.folder(false); b.say(t('gotit'), 2.4); yield* wait(2.2);
    set(j, 'sent'); j.doneAt = Date.now(); a.p.play(['idle_neutral_01'], 0.5);
  }
  function* trip(j) {
    const a = j.a; let b = j.b; a.trip = j; try {
      yield; set(j, 'walk'); a.replan(); yield* standUp(a); a.p.play(['idle_neutral_01'], 0.4); a.folder(true); tell(a, b, j, 5);
      for (let q = j; q; ) {                    // more work from the same sender: go straight on
        yield* visit(a, q.b, q); const r = run.find((x) => x.a === a), was = q.b; const next = jobs.find((x) => x.state === 'wait' && x.a === a && (x.b === was || !E.busy(x.b)) && !E.away(x.b) && x.b.p.ready);
        if (next && next.b !== was) { yield* unlisten(was); was.done(); r.b = next.b; r.job = a.trip = next; a.folder(true); q = next; } else { if (next) { next.state = 'sent'; next.doneAt = Date.now(); changed(); } q = null; b = was; }
      }
      const r = run.find((x) => x.a === a); yield* unlisten(b); b.done(); if (r) r.b = null; a.trip = null; a.back = true; changed(); a.replan(true); if (a.at !== a.f) yield* ride(a, a.f); yield* to(a, standAt(a.home)); yield* sitDown(a);
    } finally { free(a); a.folder(false); a.trip = null; a.back = false; }
  }
  function* relocate(a) { try { yield; yield* standUp(a); a.replan(true); a.p.play(['idle_neutral_01'], 0.4); yield* to(a, standAt(a.home)); yield* sitDown(a); } finally { free(a); } }
  E.tools = { standUp, sitDown, to, face, listen, unlisten };
  return E;
}
export const yOf = (f) => f * FH + FY;
