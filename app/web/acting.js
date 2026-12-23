// Close-up acting: what the hands, the eyes and the body do, on top of the calm sitting motion of the person.
// Every arm goes from one place to the next one. The order, the length and the small moves are never the same twice.
import * as THREE from 'three';

const V = (x, y, z) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1);
const R = Math.random, rr = (a, b) => a + (b - a) * R(), pick = (a) => a[Math.floor(R() * a.length)], clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const soft = (k) => k * k * k * (k * (k * 6 - 15) + 10);
const m0 = new THREE.Matrix4(), m1 = new THREE.Matrix4(), q0 = Q(), q1 = Q(), q2 = Q(), a0 = V(), a1 = V(), a2 = V(), a3 = V(), a4 = V(), a5 = V();
const basis = (x, z, m) => m.makeBasis(x, a5.crossVectors(z, x), z);              // x and z are at a right angle
class Spring { constructor(x = 0) { this.x = this.to = x; this.v = 0; } step(dt, w) { const f = this.to - this.x; this.v += (f * w * w - 2 * w * this.v) * dt; this.x += this.v * dt; return this.x; } }

// S: places in the room (root space of the person): desk, keys, mouse, paper, mug, screen, side, window, cam, cat; top(x, z) = the height of what lies there
const SEG = [0.8, 1.05, 1.05], MR = 0.0385, MH = 0.046, PEN = 0.0042;                  // finger joints; radius and half height of the mug; radius of the pen
const wide = (c) => c.flatMap((x) => SEG.map((k) => x * k)), FACE = ['chin', 'lips', 'temple', 'brow'];
export class Acting {
  constructor(p, S, prop) {
    this.p = p; this.S = S; this.prop = prop; this.t = R() * 50; this.kind = ''; this.gen = null; this.wait = 0; this.held = false; this.last = [];
    this.lean = new Spring(0.06); this.twist = new Spring(); this.side = new Spring(); this.hy = new Spring(); this.hp = new Spring(); this.hr = new Spring(); this.nod = 0; this.headW = 0.86;
    this.see = V().copy(S.screen); this.eye = V().copy(S.screen); this.jit = V(); this.jt = 0; this.blink = 0; this.bt = 1.5; this.lid = 0; this.tired = 0; this.brow = 0;
    this.keys = []; this.bend = 0; this.kt = 0; this.burst = 0; this.typed = 0; this.mouse = V().copy(S.mouse); this.mouseTo = V().copy(S.mouse); this.pen = V().copy(S.paper); this.tip = 0; this.sip = 0; this.click = 0; this.rub = 0; this.wave = 0;
    const by = p.by; p.root.updateMatrixWorld(true); const rest = (b) => b.getWorldQuaternion(Q());
    this.rest = new Map(['Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'LEye', 'REye'].map((n) => [n, rest(by['Bip01_' + n])]));
    const H = by.Bip01_Head, inv = H.matrixWorld.clone().invert(), eyes = ['L', 'R'].map((s) => by[`Bip01_${s}Eye`].getWorldPosition(V())), mid = eyes[0].clone().add(eyes[1]).multiplyScalar(0.5);
    this.mid = mid.clone().applyMatrix4(inv); this.mouth = mid.clone().add(V(0, -0.068, 0.028)).applyMatrix4(inv); this.chin = mid.clone().add(V(0, -0.112, 0.012)).applyMatrix4(inv); this.brows = [1, -1].map((s) => mid.clone().add(V(s * 0.078, 0.028, -0.022)).applyMatrix4(inv));
    this.lids = ['L', 'R'].flatMap((s) => ['Top', 'Bottom'].map((k) => { const b = by[`Bip01_${s}EyeBlink${k}`]; if (!b) return null; const up = Y.clone().applyQuaternion(rest(b.parent).invert()), out = Z.clone().applyQuaternion(rest(b.parent).invert()); return { b, p: b.position.clone(), d: up.multiplyScalar(k === 'Top' ? -0.0125 : 0.0022).addScaledVector(out, k === 'Top' ? 0.0012 : 0) }; })).filter(Boolean);
    this.brs = ['L', 'R'].map((s) => by[`Bip01_${s}InnerEyebrow`]).filter(Boolean).map((b) => ({ b, p: b.position.clone(), d: Y.clone().applyQuaternion(rest(b.parent).invert()) }));
    this.arms = p.hands.map((h) => {
      const sx = h.s === 'L' ? 1 : -1, u = h.F.position.clone().normalize(), f = h.H.position.clone().normalize(), Uq = rest(h.U), Fq = rest(h.F), hinge = V().crossVectors(u.clone().applyQuaternion(Uq), f.clone().applyQuaternion(Fq)).normalize();
      const frame = (ax, q) => { const z = hinge.clone().applyQuaternion(q.clone().invert()); z.addScaledVector(ax, -z.dot(ax)).normalize(); return basis(ax, z, new THREE.Matrix4()).clone().transpose(); };
      return { h, sx, f, u, bu: frame(u, Uq), bf: frame(f, Fq), hr: h.H.quaternion.clone(), L1: h.F.position.length(), L2: h.H.position.length(), th: p.by[`Bip01_${h.s}_Finger0`], k: 1, d: 1, arc: 0, from: null, goal: null, now: { p: V(), f: V(), n: V(), e: V(), c: wide([0.3, 0.3, 0.3, 0.3]), t: [Q(), Q(), Q()] }, tap: [0, 0, 0, 0], off: V(), el: 0, sx };
    });
    this.open = wide([0.12, 0.12, 0.14, 0.16]); this.shapes();
    for (const a of this.arms) { const g = this.pose(a, a.goal = 'rest', { p: V(), f: V(), n: V(), e: V() }); for (const k of 'pfne') a.now[k].copy(g[k]); a.now.c = [...g.c]; a.now.t.forEach((q, i) => q.copy(g.t[i])); }
  }
  // ---- the places a hand can be. n = where the palm looks, e = where the elbow points
  pose(a, name, o) {
    const S = this.S, s = a.sx, t = this.t, H = this.p.by.Bip01_Head, y = S.desk; o.c = [0.3, 0.3, 0.3, 0.3]; o.t = a.flat; o.e.set(s * 0.6, -1, -0.35);
    const pt = (v) => a4.copy(v).applyMatrix4(H.matrixWorld), sway = Math.sin(t * 0.9 + s) * 0.004;
    switch (name) {
      case 'keys': { o.p.set(S.keys.x + s * (0.108 + 0.01 * Math.sin(t * 1.7 + s)) + a.hop * s, y + 0.066 + 0.004 * Math.sin(t * 2.2), S.keys.z - 0.104 + 0.007 * Math.sin(t * 1.3 + s * 2) + a.hop * 0.8); o.f.set(-s * 0.2, -0.2, 1); o.n.set(0, -1, 0); o.c.fill(0.36); break; }
      case 'mouse': o.p.copy(this.mouse).add(a3.set(-0.004, 0.05, -0.098)); o.f.set(0.03, -0.16, 1); o.n.set(0.08, -1, 0); o.c = [0.12 + this.click * 0.25, 0.14, 0.34, 0.42]; o.e.set(s * 0.8, -1, -0.4); break;
      case 'write': case 'pick': o.f.copy(a.pen.f); o.n.copy(a.pen.n); o.c = a.pen.c; o.t = a.pen.t; o.p.copy(name === 'pick' ? S.penAt : this.pen).sub(a3.copy(a.pen.tip).applyQuaternion(this.hq(a, o))); o.e.set(s * 0.75, -1, -0.45); return o;
      case 'paper': o.p.set(S.paper.x + 0.06, y + 0.036, S.paper.z - 0.12); o.f.set(-0.35, -0.12, 1); o.n.set(0, -1, 0); o.c.fill(0.14); break;
      case 'mug': o.f.set(s * 0.5, 0, 0.87); o.n.set(-s * 0.87, 0, 0.5); return this.cup(a, o, a3.copy(S.mug));
      case 'near': o.f.set(s * 0.5, 0, 0.87); o.n.set(-s * 0.87, 0, 0.5); this.cup(a, o, a3.copy(S.mug)); o.p.addScaledVector(o.n, -0.05); o.p.y += 0.004; o.c = this.open; o.t = a.flat; return o;
      case 'warm': o.f.set(-s * 0.6, 0, 0.8); o.n.set(-s * 0.8, 0, -0.6); o.e.set(s, -0.8, -0.2); return this.cup(a, o, a3.set(s * 0.05, y + 0.12 + sway, 0.33));
      case 'sip': {                                                                 // the edge of the mug is at the lips; the hand and the mug turn together
        pt(this.mouth); H.getWorldPosition(a3); const k = this.sip, d = a2.set(a3.x - a4.x, 0, a3.z - a4.z).normalize(), g = 0.12 + 0.6 * k, A = a1.copy(Y).multiplyScalar(Math.cos(g)).addScaledVector(d, Math.sin(g)), C = a3.copy(a4).addScaledVector(A, -MH + 0.006).addScaledVector(d, -MR * Math.cos(g) - 0.004 + 0.006 * k); C.y += MR * Math.sin(g) - 0.012 * (1 - k);
        o.f.set(-d.z * s * -0.75 - d.x * 0.66, 0, -d.x * s * 0.75 - d.z * 0.66).normalize(); o.f.addScaledVector(A, -o.f.dot(A)).normalize(); o.n.crossVectors(o.f, A).multiplyScalar(s); o.e.set(s * 1.1, -0.75, 0.1); return this.cup(a, o, C); }
      case 'chin': pt(this.chin); o.p.set(a4.x + s * 0.045, a4.y - 0.098 + sway, a4.z + 0.03); o.f.set(-s * 0.28, 0.95, 0.02); o.n.set(-s * 0.1, 0, -1); o.c = [0.35, 0.85, 1.1, 1.2]; o.e.set(s * 0.5, -1, 0.25); break;
      case 'lips': pt(this.mouth); o.p.set(a4.x + s * 0.055, a4.y - 0.115 + sway, a4.z + 0.052); o.f.set(-s * 0.3, 0.95, -0.02); o.n.set(-s * 0.1, 0, -1); o.c = [0.35, 0.5, 0.8, 1.0]; o.e.set(s * 0.6, -1, 0.3); break;
      case 'temple': { pt(this.brows[s > 0 ? 0 : 1]); const c = Math.sin(this.rub * 4.6) * 0.007, d = Math.cos(this.rub * 4.6) * 0.007; o.p.set(a4.x + s * 0.034, a4.y - 0.128 + c, a4.z + 0.058 + d); o.f.set(-s * 0.13, 0.93, -0.33); o.n.set(-s * 0.72, 0, -0.62); o.c = [0.22, 0.24, 0.34, 0.5]; o.e.set(s * 0.75, -1, 0.35); break; }
      case 'brow': { pt(this.mid); const c = Math.sin(this.rub * 2.2) * 0.012; o.p.set(a4.x + s * 0.052, a4.y - 0.06 + c, a4.z + 0.115); o.f.set(-s * 0.42, 0.88, -0.2); o.n.set(-s * 0.12, -0.1, -1); o.c = [0.3, 0.3, 0.34, 0.4]; o.e.set(s * 0.6, -1, 0.3); break; }
      case 'up': o.p.set(s * 0.1, 1.79 + sway, -0.02); o.f.set(-s * 0.35, 1, -0.1); o.n.set(0, 0.2, s > 0 ? 1 : -1); o.c.fill(0.4); o.e.set(s, 0.25, 0.25); break;
      case 'hand': { const w = Math.sin(t * 7.5) * 0.045 * this.wave; o.p.set(s * 0.43 + w, 1.27 + sway, 0.1); o.f.set(s * 0.1 + w * 3, 1, 0.06); o.n.set(0.55, 0, 0.8); o.c.fill(0.08); o.e.set(s * 0.6, -1, 0.05); break; }
      case 'fold': o.p.set(s * 0.115, y + 0.04 + (s < 0 ? 0.028 : 0), 0.285 + (s < 0 ? 0.03 : 0)); o.f.set(-s * 0.96, -0.03, 0.26); o.n.set(0, -1, 0.05); o.c.fill(0.24); o.e.set(s, -0.55, -0.2); break;
      case 'lap': o.p.set(s * 0.12, 0.62, 0.24); o.f.set(-s * 0.35, -0.12, 1); o.n.set(0, -1, 0); o.c.fill(0.35); break;
      default: { const k = this.near(a); o.p.set(s * (0.16 + 0.07 * k), y + 0.036, 0.265 + 0.1 * k + sway); } o.f.set(-s * 0.4, -0.05, 1); o.n.set(0, -1, 0); o.c.fill(0.22);
    }
    this.square(o); o.c = wide(o.c); return o;
  }
  near(a) { return clamp((a.h.U.getWorldPosition(a3).z - 0.06) / 0.13, 0, 1); }      // 1 = the body leans far over the desk, so the hand lies further away
  square(o) { o.f.normalize(); o.n.addScaledVector(o.f, -o.n.dot(o.f)).normalize(); }
  hq(a, o) { const th = V().crossVectors(o.n, o.f).multiplyScalar(a.sx); return Q().setFromRotationMatrix(m1.makeBasis(th, V().crossVectors(o.f, th), o.f).multiply(a.h.inv)); }
  cup(a, o, C) { this.square(o); o.c = a.mug.c; o.t = a.mug.t; o.p.copy(C).sub(a5.copy(a.mug.at).applyQuaternion(this.hq(a, o))); return o; }
  // Where the held mug and the held pen are: they belong to the hand and never slip
  mugIn(v, q) { const a = this.arms[0]; v.copy(a.mug.at).applyQuaternion(a.hq).add(a.w); q.setFromRotationMatrix(m0.makeBasis(a0.copy(a.now.n).negate(), a1.crossVectors(a.now.n, a.now.f), a2.copy(a.now.f))); }
  penIn(v, q) { const a = this.arms[0]; v.copy(a.pen.tip).applyQuaternion(a.hq).add(a.w); q.setFromUnitVectors(Y, a0.copy(a.pen.ax).applyQuaternion(a.hq)); }

  go(i, name, d = 0.9, arc = 0.05, via = null) { const a = this.arms[i]; if (a.goal === name) return; const n = a.now, p = n.p.clone().sub(a.off);
    if (!via && (a.goal === 'near' || a.goal === 'mug') && name !== 'mug' && name !== 'near' && !this.held) via = this.over();      // first, or the fingers sweep the mug
    if (!via && FACE.includes(name) !== FACE.includes(a.goal)) via = V(p.x + a.sx * (a.goal === 'fold' ? 0.12 : 0.09), (p.y + (FACE.includes(name) ? 1.12 : this.S.desk + 0.04)) / 2, 0.43);      // in front of the chest, not through it
    else if (!via && FACE.includes(name) && a.goal !== name) via = V((p.x + a.to.p.x) / 2 + a.sx * 0.08, (p.y + a.to.p.y) / 2, Math.max(p.z, a.to.p.z) + 0.2);      // around the face
    // at the mug the hand comes with open fingers and closes them last; it opens them first when it goes. [start, end] of each part of the move
    a.w3 = name === 'mug' && !this.held ? [0, 0.65, 0, 0.6, 0.55, 1] : a.goal === 'mug' && !this.held ? [0.3, 1, 0.3, 1, 0, 0.5] : name === 'near' ? [0, 1, 0, 0.65, 0, 0.65] : a.goal === 'near' ? [0, 1, 0.4, 1, 0.4, 1] : null;
    if (!via && a.goal === 'fold') via = V(p.x + a.sx * 0.16, p.y + 0.05, p.z - 0.01); a.from = { p, f: n.f.clone(), n: n.n.clone(), e: n.e.clone(), c: [...n.c], t: n.t.map((q) => q.clone()) }; a.goal = name; a.k = 0; a.d = d * rr(0.9, 1.15); a.arc = arc; a.via = via; a.hop = a.hop || 0; }
  look(v, w = 0.86) { this.see = v; this.headW = w; if (R() < 0.35 && this.blink <= 0) this.bt = Math.min(this.bt, 0.08); }
  // ---- small scenes. Each `yield` is the time in seconds until the next step
  *type() {
    const S = this.S; this.go(0, 'keys', 0.7); this.go(1, 'keys', 0.8); this.lean.to = rr(0.05, 0.13); this.twist.to = 0; this.side.to = rr(-0.02, 0.02); this.look(S.screen); yield 0.7;
    for (let n = Math.round(rr(3, 7)); n > 0; n--) { this.burst = Math.round(rr(8, 42)); if (R() < 0.25) this.look(S.keyLook, 0.7); while (this.burst > 0) yield 0.12; this.look(R() < 0.2 ? S.side : S.screen); yield pick([rr(0.25, 0.8), rr(0.3, 0.7), rr(1.1, 2.6)]); }
  }
  *point() {
    const S = this.S; this.go(1, 'mouse', 0.65, 0.03); if (R() < 0.6) this.go(0, 'rest', 0.9); this.lean.to = rr(0.03, 0.12); this.look(R() < 0.5 ? S.screen : S.side); yield 0.7;
    for (let n = Math.round(rr(3, 8)); n > 0; n--) { this.mouseTo.set(S.mouse.x + rr(-0.045, 0.045), S.mouse.y, S.mouse.z + rr(-0.03, 0.035)); yield rr(0.35, 0.9); if (R() < 0.7) { this.click = 1; yield 0.13; this.click = 0; if (R() < 0.2) { yield 0.1; this.click = 1; yield 0.1; this.click = 0; } } yield rr(0.2, 1.5); if (R() < 0.25) this.look(pick([S.screen, S.side])); }
  }
  *read() { const S = this.S; this.go(0, pick(['rest', 'fold']), 1.0); this.go(1, this.arms[0].goal === 'fold' ? 'fold' : pick(['rest', 'mouse']), 1.1); this.lean.to = rr(0.06, 0.13); for (let n = Math.round(rr(2, 4)); n > 0; n--) { this.look(pick([S.screen, S.side])); this.nod = R() < 0.3 ? 1 : 0; yield rr(1.6, 3.6); } }
  *think() { const S = this.S, i = R() < 0.6 ? 1 : 0; this.go(i, pick(['chin', 'chin', 'lips']), 1.1, 0.02); this.go(1 - i, 'rest', 1.0); this.lean.to = rr(0.05, 0.11); this.side.to = (i ? -1 : 1) * 0.03; this.look(pick([S.up, S.away, S.screen])); yield rr(2, 3.4); this.look(pick([S.screen, S.up, S.window])); yield rr(1.4, 3.2); if (R() < 0.5) { this.nod = 1; this.look(S.screen); yield 1.1; } this.side.to = 0; }
  *note() {                                          // the notebook is on the left, so the left hand writes and no arm crosses the body
    const S = this.S; this.look(S.paper); this.twist.to = 0.14; this.lean.to = 0.13; this.go(1, pick(['rest', 'mouse']), 1.0); this.tip = 0; this.line = 0; this.path(); this.go(0, 'pick', 0.95, 0.05); yield 1.1; this.prop.pen(true); yield 0.12; this.go(0, 'write', 0.7, 0.05); yield 0.8; yield* this.there();
    for (let n = Math.round(rr(2, 4)); n > 0; n--) { const L = rr(1.6, 3.4); for (let e = 0; e < L; e += 0.034) { this.tip += 0.034 / 3.4; if (this.tip >= 1) { this.tip = 0; this.line = (this.line + 1) % 9; } this.path(); this.prop.ink(this.tip, this.line, this.wig); yield 0.03; } if (R() < 0.7) { this.look(S.screen); yield rr(0.8, 1.9); this.look(S.paper); yield 0.45; } }
    yield* this.unpen();
  }
  *unpen() { this.look(this.S.paper); this.go(0, 'pick', 0.8, 0.05); yield 0.9; this.prop.pen(false); yield 0.1; this.twist.to = 0; this.go(0, 'rest', 0.9, 0.05); yield 0.5; }
  // the same place on the page as the ink (256 x 340 dots on 0.148 x 0.2 m)
  path() { const S = this.S; this.wig = Math.sin(this.t * 21) * 0.55 + Math.sin(this.t * 33.7) * 0.45; const u = (22 + this.tip * 210) / 256 * 0.148 - 0.074, v = (30 + this.line * 26 - this.wig * 5) / 340 * 0.2 - 0.1, c = Math.cos(S.paperRy), n = Math.sin(S.paperRy); this.penTo = (this.penTo || V()).set(S.paper.x + u * c + v * n, S.desk + 0.0098, S.paper.z - u * n + v * c); if (this.arms[0].goal !== 'write' || this.arms[0].k < 0.2) this.pen.copy(this.penTo); }
  *drink() {
    const S = this.S; this.look(S.mug); this.go(0, 'near', 1.1, 0.02, this.over()); if (this.arms[1].goal !== 'mouse') this.go(1, 'rest', 1.2); this.lean.to = 0.1; this.twist.to = -0.04; yield 1.2; yield* this.there(); this.go(0, 'mug', 0.6, 0); yield 0.72; yield* this.there(); this.held = true; yield 0.12; this.lean.to = 0.0; this.twist.to = 0;
    for (let n = R() < 0.4 ? 2 : 1; n > 0; n--) { this.go(0, 'sip', 1.35, 0.0); yield 0.5; this.look(pick([S.window, S.screen, S.away]), 0.55); yield 0.95; this.sipTo = 1; this.tired = 0.55; yield rr(1.2, 2.1); this.sipTo = 0; yield 0.45; this.tired = 0; this.go(0, 'warm', 1.1, 0); this.look(pick([S.window, S.away, S.screen])); yield rr(1.6, 4.2); }
    yield* this.down();
  }
  *there() { const a = this.arms[0]; for (let n = 0; n < 40 && a.short > (a.goal === 'near' ? 0.012 : 0.003); n++) yield 0.05; }      // waits until the hand is really at the mug or on the page
  *down() { this.sipTo = 0; this.tired = 0; this.look(this.S.mug, 0.6); this.lean.to = 0.1; this.go(0, 'mug', 1.15, 0.02); yield 1.36; yield* this.there(); this.held = false; yield 0.12; this.go(0, 'near', 0.6, 0); yield 0.7; this.go(0, 'rest', 1.1, 0.02); this.lean.to = 0.05; yield 1.1; }
  over() { return V(this.S.mug.x - 0.04, this.S.desk + 0.3, this.S.mug.z - 0.24); }      // to and from the mug: back and up, so the fingers pass over it
  *stretch() { const S = this.S; const out = [1, -1].map((x) => V(x * 0.62, 1.4, 0.5)); this.go(0, 'up', 1.6, 0, out[0]); this.go(1, 'up', 1.7, 0, out[1]); this.lean.to = -0.1; this.look(S.up); this.tired = 0.9; yield 2.0; this.lean.to = -0.17; this.side.to = 0.07; yield rr(1.0, 1.8); this.side.to = -0.07; yield rr(0.9, 1.6); this.side.to = 0; this.tired = 0; this.go(0, 'rest', 1.5, 0, out[0]); this.go(1, 'rest', 1.4, 0, out[1]); this.lean.to = 0.03; this.look(pick([S.window, S.screen])); yield 1.9; }
  *gaze() { const S = this.S; this.go(0, 'fold', 1.2); this.go(1, R() < 0.45 ? 'chin' : 'fold', 1.3); this.lean.to = rr(0.04, 0.12); this.twist.to = -0.18; this.look(S.window); for (let n = Math.round(rr(2, 4)); n > 0; n--) { yield rr(2.4, 4.6); this.look(pick([S.window, S.window2, S.window])); } this.twist.to = 0; }
  *relax() { const S = this.S; this.go(0, pick(['fold', 'rest']), 1.2); this.go(1, pick(['fold', 'rest', 'chin']), 1.3); this.lean.to = rr(-0.02, 0.06); this.look(pick([S.cat, S.away, S.mug, S.screen])); yield rr(2.2, 4.4); this.look(pick([S.window, S.screen, S.cat])); yield rr(2, 4); }
  *ask() {
    const S = this.S; this.go(0, 'hand', 1.0, 0); this.go(1, 'rest', 1.0); this.lean.to = 0.02; this.twist.to = 0.16; this.look(S.cam); this.brow = 1; yield 1.2; this.wave = 1; yield rr(1.2, 1.9); this.wave = 0; yield rr(4, 8); if (R() < 0.5) { this.look(S.screen); yield rr(1, 2); this.look(S.cam); yield rr(1.5, 3); }
    if (R() < 0.45) { this.brow = 0; this.go(0, 'fold', 1.2, 0); this.go(1, 'fold', 1.1); yield rr(2.2, 4); }
  }
  *ache() { const S = this.S; const at = S.hat ? 'chin' : 'temple'; this.go(0, S.hat ? 'rest' : at, 1.1, 0); this.go(1, at, 1.2, 0); this.lean.to = 0.1; this.twist.to = 0; this.look(S.keyLook, 0.75); this.brow = -1; this.tired = 0.75; yield 1.4; for (let n = Math.round(rr(2, 4)); n > 0; n--) { this.rubbing = true; yield rr(1.6, 3); this.rubbing = false; yield rr(0.6, 1.6); if (R() < 0.4) { this.tired = 0; this.look(S.screen, 0.6); yield rr(0.9, 1.8); this.look(S.keyLook, 0.75); this.tired = 0.75; } } this.tired = 0; }
  *worry() { const S = this.S; this.go(0, S.hat ? 'lips' : 'brow', 1.0, 0); this.go(1, 'rest', 1.1); this.lean.to = 0.09; this.brow = -1; this.look(S.keyLook, 0.75); this.tired = 0.8; yield 1.1; this.rubbing = true; yield rr(2, 3.4); this.rubbing = false; this.tired = 0; this.look(S.screen, 0.7); yield rr(1.2, 2.6); this.shake = 1; yield 1.6; this.shake = 0; }
  *retry() { const S = this.S; this.brow = -0.7; this.go(0, 'keys', 0.9); this.go(1, 'keys', 0.9); this.lean.to = 0.16; this.look(S.screen); yield 1; for (let n = 2; n > 0; n--) { this.burst = Math.round(rr(4, 11)); while (this.burst > 0) yield 0.12; yield rr(0.9, 1.8); } }
  // ---- what comes next
  next() {
    const L = { working: [['type', 7], ['point', 3], ['read', 2], ['think', 2.2], ['note', 2.4], ['drink', 0.6]], idle: [['drink', 3], ['gaze', 3], ['stretch', 1.4], ['relax', 2.4]], ask: [['ask', 1]], bad: [['ache', 4], ['worry', 3], ['retry', 1.2]] }[this.kind] || [['relax', 1]];
    const n = L.map(([k, w]) => [k, w * (k === this.last[0] ? (L.length > 1 ? 0 : 1) : k === this.last[1] ? 0.35 : 1)]); let r = R() * n.reduce((s, x) => s + x[1], 0), k = n[0][0]; for (const [x, w] of n) { r -= w; if (r <= 0 && w) { k = x; break; } } this.last = [k, this.last[0]]; return k;
  }
  set(kind) { if (kind === this.kind) return; const first = !this.kind; this.kind = kind; this.clean(); this.gen = first ? null : this.held ? this.down() : this.prop.has() ? this.unpen() : null; this.wait = first ? 0 : 0.1; this.last = []; }
  clean() { this.burst = this.wave = this.shake = this.tired = this.brow = this.click = 0; this.rubbing = false; this.twist.to = this.side.to = 0; this.sipTo = 0; }
  play(name) { this.clean(); this.prop.pen(false); this.held = false; this.gen = this[name](); this.last = [name]; this.wait = 0; }      // tests
  think1(dt) { this.wait -= dt; for (let n = 0; this.wait <= 0 && n < 9; n++) { const r = this.gen?.next(); if (!r || r.done) { if (this.kind !== 'bad' && this.kind !== 'ask') this.brow = 0; this.gen = this[this.act = this.next()](); } else this.wait += r.value; } if (this.wait < -0.2) this.wait = 0; }

  update(dt) {
    const p = this.p, by = p.by, S = this.S; if (!p.ready || !p.clips.length) return; this.t += dt; this.think1(dt); p.update(dt); p.root.updateMatrixWorld(true);
    // body: lean, turn, breath. When the mug or the page is out of reach the body bends further to it
    { const a = this.arms[0], w = a.goal === 'write' || a.goal === 'pick', r = w || a.goal === 'near' || a.goal === 'mug'; this.bend = clamp(this.bend + dt * (r ? clamp((a.far || 0) + (a.far ? (w ? 0.012 : a.goal === 'near' ? -0.008 : 0.006) : 0), 0, 0.05) * 20 : -this.bend * 2.2), 0, 0.46); }
    const b = Math.sin(this.t * 1.55) * 0.5 + 0.5, v = a0.copy(by.Bip01_Neck.getWorldPosition(a0)).sub(by.Bip01_Spine.getWorldPosition(a1)), pit = Math.atan2(v.z, v.y), til = Math.atan2(v.x, v.y), yaw = (() => { const l = this.arms[0].h.U.getWorldPosition(a2), r = this.arms[1].h.U.getWorldPosition(a3); return Math.atan2(r.z - l.z, l.x - r.x); })(), le = this.lean.step(dt, 2.4) + this.bend + (0.05 - pit) * 0.85, tw = this.twist.step(dt, 2.2) - this.bend * 0.9 - yaw * (0.75 + 0.25 * Math.min(1, this.bend * 5)), si = this.side.step(dt, 2.2) + this.bend * 0.9 - til * (0.6 + 0.4 * Math.min(1, this.bend * 5));
    for (const [n, w] of [['Spine', 0.3], ['Spine1', 0.35], ['Spine2', 0.35]]) this.turn(by['Bip01_' + n], a0.set(le * w + (n === 'Spine2' ? -0.012 * b : 0), tw * w, -si * w));
    // eyes first, then the head follows
    this.jt -= dt; if (this.jt < 0) { this.jt = rr(0.25, 1.9); this.jit.set(rr(-1, 1), rr(-0.7, 0.7), rr(-1, 1)).multiplyScalar(this.see === S.screen || this.see === S.side ? 0.075 : 0.03); }
    this.eye.lerp(a0.copy(this.see).add(this.jit), 1 - Math.exp(-dt * 26));
    const T2 = by.Bip01_Spine2.getWorldQuaternion(q0).multiply(q1.copy(this.rest.get('Spine2')).invert()), E = a1.copy(this.mid).applyMatrix4(by.Bip01_Head.matrixWorld), D = a2.copy(this.see).sub(E).applyQuaternion(q1.copy(T2).invert());
    this.nod = this.nod > 0 ? this.nod - dt * 0.9 : 0; const nd = this.nod > 0 ? Math.sin(this.nod * 13) * 0.05 * Math.min(1, this.nod * 3) : 0, sh = this.shake ? Math.sin(this.t * 5.4) * 0.09 : 0;
    this.hy.to = clamp(Math.atan2(D.x, D.z), -1.1, 1.1) * this.headW; this.hp.to = clamp(Math.atan2(D.y, Math.hypot(D.x, D.z)), -0.62, 0.5) * this.headW; this.hr.to = Math.sin(this.t * 0.31) * 0.035 + this.side.x * 0.5;
    const hy = this.hy.step(dt, 6.2) + sh + Math.sin(this.t * 0.43) * 0.02, hp = this.hp.step(dt, 6.6) - nd + Math.sin(this.t * 0.57 + 1) * 0.012, hr = this.hr.step(dt, 3), eu = new THREE.Euler(0, 0, 0, 'YXZ'), base = Q().copy(T2);
    for (const [n, k, w] of [['Neck', 0.42, 0.75], ['Head', 1, 0.9]]) { const o = by['Bip01_' + n]; q1.setFromEuler(eu.set(-hp * k, hy * k, hr * k)); q1.premultiply(base).multiply(this.rest.get(n)); o.parent.getWorldQuaternion(q2).invert(); o.quaternion.slerp(q2.multiply(q1), w); o.updateMatrixWorld(true); }
    const Hq = by.Bip01_Head.getWorldQuaternion(Q()).multiply(q1.copy(this.rest.get('Head')).invert());
    for (const n of ['LEye', 'REye']) { const o = by['Bip01_' + n]; a0.copy(this.eye).sub(o.getWorldPosition(a3)).applyQuaternion(q1.copy(Hq).invert()); q1.setFromEuler(eu.set(-clamp(Math.atan2(a0.y, Math.hypot(a0.x, a0.z)), -0.4, 0.3), clamp(Math.atan2(a0.x, a0.z), -0.55, 0.55), 0)); q1.premultiply(Hq).multiply(this.rest.get(n)); o.parent.getWorldQuaternion(q2).invert(); o.quaternion.copy(q2.multiply(q1)); }
    // lids: a blink of 0.2 s, sometimes two; they follow the eyes down
    this.bt -= dt; if (this.bt < 0) { this.blink = 0.2; this.bt = R() < 0.14 ? 0.3 : rr(1.8, 5.8); } this.blink = Math.max(0, this.blink - dt); const down = clamp(-hp * 0.35 - 0.02, 0, 0.3); this.lid += (Math.max(this.tired, down) - this.lid) * Math.min(1, dt * 6); const shut = Math.max(this.lid, this.blink > 0 ? Math.sin(Math.min(1, (0.2 - this.blink) / 0.2) * Math.PI) ** 0.6 : 0); for (const l of this.lids) l.b.position.copy(l.p).addScaledVector(l.d, shut);
    this.bw = (this.bw || 0) + (this.brow - (this.bw || 0)) * Math.min(1, dt * 4); for (const l of this.brs) l.b.position.copy(l.p).addScaledVector(l.d, this.bw * 0.0032);
    p.root.updateMatrixWorld(true);
    // the hands
    if (this.rubbing) this.rub += dt; this.sip += ((this.sipTo || 0) - this.sip) * Math.min(1, dt * 3.2); this.mouse.lerp(this.mouseTo, 1 - Math.exp(-dt * 7)); if (this.penTo) this.pen.lerp(this.penTo, 1 - Math.exp(-dt * 26)); this.tapping(dt);
    for (const a of this.arms) this.arm(a, dt);
    this.prop.after(this, dt);
  }
  turn(b, v) { b.getWorldQuaternion(q0); q1.setFromEuler(new THREE.Euler(v.x, v.y, v.z, 'YXZ')).multiply(q0); b.parent.getWorldQuaternion(q2).invert(); b.quaternion.copy(q2.multiply(q1)); b.updateMatrixWorld(true); }
  tapping(dt) {
    for (const a of this.arms) { a.tap = a.tap.map((x) => Math.max(0, x - dt * 9)); a.hop = (a.hop || 0) * Math.exp(-dt * 9); a.lift = (a.lift || 0) + ((a.goal === 'keys' && a.k > 0.8 ? 0.65 : 0) - (a.lift || 0)) * Math.min(1, dt * 8); }      // typing fingers hover a little and strike down to the keys
    if (this.burst > 0 && this.arms.every((a) => a.goal === 'keys' && a.k > 0.85)) { this.kt -= dt; while (this.kt < 0 && this.burst > 0) { this.kt += R() < 0.12 ? rr(0.18, 0.4) : rr(0.07, 0.17); this.burst--; this.typed++; const a = this.arms[this.side1 = R() < 0.75 ? 1 - (this.side1 || 0) : this.side1 || 0]; a.tap[Math.floor(R() * 4)] = 1; if (R() < 0.3) a.hop = rr(-0.012, 0.014); this.prop.key(); } }
  }
  arm(a, dt) {
    const n = a.now, g = this.pose(a, a.goal, (a.to ||= { p: V(), f: V(), n: V(), e: V() })); a.k = Math.min(1, a.k + dt / a.d); a.far = Math.max(0, a.h.U.getWorldPosition(a1).distanceTo(g.p) - (a.L1 + a.L2) * 0.992);
    if (a.k < 1 && a.from) { const W = a.w3, at = (i) => W ? soft(clamp((a.k - W[i]) / (W[i + 1] - W[i]), 0, 1)) : soft(a.k), F = a.from; let k = at(0); if (a.via) n.p.copy(F.p).multiplyScalar((1 - k) * (1 - k)).addScaledVector(a.via, 2 * k * (1 - k)).addScaledVector(g.p, k * k); else n.p.lerpVectors(F.p, g.p, k); n.p.y += Math.sin(k * Math.PI) * a.arc; n.p.z += Math.sin(k * Math.PI) * a.arc * 0.4; k = at(2); n.f.lerpVectors(F.f, g.f, k); if (n.f.lengthSq() < 0.05) n.f.copy(g.f); n.f.normalize(); n.n.lerpVectors(F.n, g.n, k); n.n.addScaledVector(n.f, -n.n.dot(n.f)); if (n.n.lengthSq() < 0.01) n.n.copy(g.n).addScaledVector(n.f, -g.n.dot(n.f)); n.n.normalize(); n.e.lerpVectors(F.e, g.e, k); k = at(4); n.c = F.c.map((x, i) => x + (g.c[i] - x) * k); n.t.forEach((q, i) => q.slerpQuaternions(F.t[i], g.t[i], k)); }
    else { n.p.copy(g.p); n.f.copy(g.f); n.n.copy(g.n); n.e.copy(g.e); n.c = [...g.c]; n.t.forEach((q, i) => q.copy(g.t[i])); }
    // Trial steps find how far the hand must move so that it lies on things and not in them, then how far out the elbow goes so that the forearm is clear too.
    const exact = (a.goal === 'write' || a.goal === 'pick') ? soft(a.k) : 0, P = V().copy(n.p), E = V().copy(n.e), t = V(), out = (el) => { n.e.copy(E); n.e.x += a.sx * el; n.e.y += el * 0.35; this.place(a, n.p, 0); return this.under(a); };
    out(a.el); for (let i = 0; i < 4; i++) { if (!this.clear(a, t, i)) break; this.place(a, n.p.copy(P).add(t), 0); }
    const cost = (el) => out(el) + el * 0.0012; let el = a.elTo || 0, d = cost(el); a.turn = ((a.turn || 0) + 1) % 7; for (const x of [el - 0.12, el + 0.12, a.turn * 0.4]) if (x >= 0 && x <= 2.4) { const e = cost(x); if (e < d - 0.0002) { d = e; el = x; } }
    a.elTo = el; a.el += (el - a.el) * (dt > 0.2 ? 1 : 1 - Math.exp(-dt * 9)); out(a.el); for (let i = 0; i < 4 && this.clear(a, t, 4); i++) this.place(a, n.p.copy(P).add(t), 0);
    t.multiplyScalar(1 - exact); const gap = t.distanceTo(a.off); a.off.lerp(t, dt > 0.2 ? 1 : 1 - Math.exp(-dt * (t.lengthSq() > a.off.lengthSq() ? 30 + gap * 2500 : 10))); this.place(a, n.p.copy(P).add(a.off), 1);
  }
  // how deep the forearm is in the desk or the body
  under(a) { let o = 0; for (const q of a.fore) { const w = a1.copy(q).applyMatrix4(a.h.F.matrixWorld); if (w.z > 0.12 && Math.abs(w.x) < 0.85) { const y = this.lie(w); if (w.y < y && w.y > y - 0.1) o = Math.max(o, y - w.y); } o = Math.max(o, this.torso(w, 0.003)); } return o; }
  // the height under the forearm: the desk, or the notebook that lies on it
  lie(w) { const S = this.S, y = S.desk, h = S.top(w.x, w.z, this); return h > y + 0.02 ? y : h; }
  // Puts the wrist at T: two bones, and the elbow turns like a hinge
  place(a, at, tap) {
    const h = a.h, n = a.now, T = a0.copy(at), A = h.U.getWorldPosition(a1), D = a2.subVectors(T, A), L1 = a.L1, L2 = a.L2, far = (L1 + L2) * 0.992, d = clamp(D.length(), 0.16, far); a.short = Math.max(0, D.length() - far); D.normalize(); T.copy(A).addScaledVector(D, d); const x = (L1 * L1 - L2 * L2 + d * d) / (2 * d), y = Math.sqrt(Math.max(0, L1 * L1 - x * x)), P = a3.copy(n.e); P.addScaledVector(D, -P.dot(D)).normalize();
    const el = V().copy(A).addScaledVector(D, x).addScaledVector(P, y), u = V().subVectors(el, A).normalize(), f = V().subVectors(T, el).normalize(), hg = V().crossVectors(P, D).normalize().negate(); if (hg.dot(V().crossVectors(u, f)) < 0) hg.negate();
    const set = (b, ax, inv) => { const z = a4.copy(hg).addScaledVector(ax, -hg.dot(ax)).normalize(); basis(ax, z, m0).multiply(inv); q0.setFromRotationMatrix(m0); b.parent.getWorldQuaternion(q1).invert(); b.quaternion.copy(q1.multiply(q0)); b.updateMatrixWorld(true); };
    set(h.U, u, a.bu); set(h.F, f, a.bf); const hq = this.hq(a, n);
    // half of the turn of the wrist is in the forearm
    const loc = h.F.getWorldQuaternion(Q()).invert().multiply(hq), dq = loc.clone().multiply(a.hr.clone().invert()), tw = 2 * Math.atan2(a.f.x * dq.x + a.f.y * dq.y + a.f.z * dq.z, dq.w), ang = Math.atan2(Math.sin(tw), Math.cos(tw)); h.F.quaternion.multiply(q2.setFromAxisAngle(a.f, ang * 0.55)); h.F.updateMatrixWorld(true);
    h.H.quaternion.copy(h.F.getWorldQuaternion(Q()).invert().multiply(hq)); a.hq = hq; (a.w ||= V()).copy(T);
    this.fingers(a, n.c, n.t, tap ? a.tap : null);
  }
  fingers(a, c, t, tap) {
    const h = a.h; h.fingers.forEach((fs, k) => fs.forEach((b, j) => { if (b) b.quaternion.setFromAxisAngle(h.th, -a.sx * (c[k * 3 + j] + (tap ? (tap[k] - (a.lift || 0)) * (j === 0 ? 0.075 : 0.02) : 0))); }));
    a.tb.forEach((b, i) => b.quaternion.copy(t[i])); h.H.updateMatrixWorld(true);
  }
  // ---- the body as it really is: points on the skin of the hands, and how far the torso and the head reach in every direction
  shapes() {
    const m = this.p.mesh, sk = m.skeleton, g = m.geometry.attributes, N = g.position.count, nm = sk.bones.map((b) => b.name.replace(/ /g, '_')), own = new Uint16Array(N), at = new Map(), id = (n) => nm.indexOf('Bip01_' + n);
    for (let i = 0; i < N; i++) { let b = 0, w = -1; for (let k = 0; k < 4; k++) { const x = g.skinWeight.getComponent(i, k); if (x > w) { w = x; b = g.skinIndex.getComponent(i, k); } } own[i] = b; (at.get(b) || at.set(b, []).get(b)).push(i); }
    const loc = (i, b) => V().fromBufferAttribute(g.position, i).applyMatrix4(sk.boneInverses[b]), some = (b, n) => { const l = (at.get(b) || []).map((i) => loc(i, b)), o = []; if (!l.length) return o; const d = l.map(() => 1e9); let j = 0; for (let k = 0; k < Math.min(n, l.length); k++) { o.push(l[j]); let f = 0, best = 0; l.forEach((p, i) => { d[i] = Math.min(d[i], p.distanceToSquared(l[j])); if (d[i] > best) { best = d[i]; f = i; } }); j = f; } return o; };
    for (const a of this.arms) {
      const s = a.h.s, H = id(s + '_Hand'); a.tb = ['0', '01', '02'].map((k) => this.p.by[`Bip01_${s}_Finger${k}`]).filter(Boolean); a.flat = a.tb.map((b) => b.quaternion.clone());
      a.skin = [{ b: sk.bones[H], k: 5, v: some(H, 40) }]; for (const k of [0, 1, 2, 3, 4]) for (const j of ['', '1', '2']) { const b = id(`${s}_Finger${k}${j}`); if (b >= 0) a.skin.push({ b: sk.bones[b], k, j: +(j || 0), v: some(b, 16) }); } a.skin.forEach((x) => (x.w = x.v.map(() => V())));
      a.fore = some(id(s + '_Forearm'), 90);
      // the whole skin of the thumb and the first two fingers, close points: these hold the pen
      a.pads = [0, 1, 2].map(() => []); if (a === this.arms[0]) { const fi = (i) => { const r = nm[own[i]].match(/L_Finger([012])/); return r ? +r[1] : -1; }, ix = m.geometry.index.array; for (let i = 0; i < ix.length; i += 3) { const k = fi(ix[i]); if (k < 0 || fi(ix[i + 1]) !== k || fi(ix[i + 2]) !== k) continue; const b = own[ix[i]], P = [0, 1, 2].map((j) => loc(ix[i + j], b)); for (let u = 0; u < 4; u++) for (let v = 0; v < 4 - u; v++) a.pads[k].push({ b: sk.bones[b], p: V().addScaledVector(P[0], 1 - (u + v) / 3).addScaledVector(P[1], u / 3).addScaledVector(P[2], v / 3) }); } }
      this.grips(a);
    }
    const map = (B, use, ax) => {                     // ax: up, side and front in the space of bone B
      const o = { B: sk.bones[B], ax, r: new Float32Array(32 * 40), c: [] }, pts = [], ok = (i) => use(nm[own[i]]), one = (i) => { const p = loc(i, B); return [p.dot(ax[1]), p.dot(ax[0]), p.dot(ax[2])]; }, ix = m.geometry.index.array;
      for (let i = 0; i < ix.length; i += 3) if (ok(ix[i]) && ok(ix[i + 1]) && ok(ix[i + 2])) { const A = one(ix[i]), B1 = one(ix[i + 1]), C = one(ix[i + 2]), n = clamp(Math.ceil(Math.max(Math.hypot(A[0] - B1[0], A[1] - B1[1], A[2] - B1[2]), Math.hypot(A[0] - C[0], A[1] - C[1], A[2] - C[2])) / 0.008), 1, 8); for (let u = 0; u <= n; u++) for (let v = 0; v <= n - u; v++) pts.push(A.map((x, k) => x + (B1[k] - x) * u / n + (C[k] - x) * v / n)); }
      return [o, pts];
    }, inB = (n) => { const q = this.rest.get(n).clone().invert(); return [Y, X, Z].map((x) => x.clone().applyQuaternion(q)); };
    const tube = (B, use, dy, cut) => { const [o, pts] = map(id(B), (n) => use.test(n), inB(B)); o.y0 = pts.reduce((m, p) => Math.min(m, p[1]), 9); o.dy = dy; const sum = Array.from({ length: 40 }, () => [1e9, -1e9, 1e9, -1e9]); for (const [x, y, z] of pts) { const q = sum[Math.min(39, Math.floor((y - o.y0) / o.dy))]; q[0] = Math.min(q[0], x); q[1] = Math.max(q[1], x); q[2] = Math.min(q[2], z); q[3] = Math.max(q[3], z); } o.c = sum.map((q) => (q[0] > 1e8 ? null : [(q[0] + q[1]) / 2, (q[2] + q[3]) / 2])); for (let i = 1; i < 40; i++) o.c[i] ||= o.c[i - 1]; o.top = pts.reduce((m, p) => Math.max(m, p[1]), -9) - cut;
      for (const [x, y, z] of pts) { const j = Math.min(39, Math.floor((y - o.y0) / o.dy)), c = o.c[j], r = Math.hypot(x - c[0], z - c[1]), i = Math.floor(((Math.atan2(z - c[1], x - c[0]) / 6.28319) + 1) * 32) % 32; if (r > o.r[j * 32 + i]) o.r[j * 32 + i] = r; } this.fill(o.r); return o; };
    this.T = tube('Spine2', /Spine|Pelvis|Clavicle|Breast/, 0.03, 0.05); this.C = tube('Neck', /Neck/, 0.012, 0);
    { const [o, pts] = map(id('Head'), (n) => /Head|Eye|Lip|Jaw|Cheek|Nose|brow|Mouth|Mass|Canin/i.test(n), inB('Head')); const c = [0, 0, 0]; pts.forEach((p) => p.forEach((x, i) => (c[i] += x / pts.length))); o.c = c; for (const [x, y, z] of pts) { const r = Math.hypot(x - c[0], y - c[1], z - c[2]), j = clamp(Math.floor(((y - c[1]) / r + 1) * 20), 0, 39), i = Math.floor(((Math.atan2(z - c[2], x - c[0]) / 6.28319) + 1) * 32) % 32; if (r > o.r[j * 32 + i]) o.r[j * 32 + i] = r; } this.fill(o.r); this.D = o; }
  }
  fill(r) { for (let n = 0; n < 24; n++) { const o = r.slice(); let e = 0; for (let j = 0; j < 40; j++) for (let i = 0; i < 32; i++) if (!o[j * 32 + i]) { let s = 0, k = 0; for (const [a, b] of [[j, (i + 1) % 32], [j, (i + 31) % 32], [j + 1, i], [j - 1, i]]) if (b >= 0 && a >= 0 && a < 40 && o[a * 32 + b]) { s += o[a * 32 + b]; k++; } if (k) r[j * 32 + i] = s / k; else e++; } if (!e) break; } }
  ray(o, j, an) { const u = ((an / 6.28319 + 1) * 32 - 0.5 + 32) % 32, i = Math.floor(u), k = u - i, h = clamp(j - 0.5, 0, 38.99), y = Math.floor(h), w = h - y, r = o.r, a = i % 32, b = (i + 1) % 32; return (r[y * 32 + a] * (1 - k) + r[y * 32 + b] * k) * (1 - w) + (r[y * 32 + 32 + a] * (1 - k) + r[y * 32 + 32 + b] * k) * w; }
  // how deep a point is in the torso or the head; `to` gets the way out
  torso(p, pad, to, o = this.T) { const q = p.applyMatrix4(m0.copy(o.B.matrixWorld).invert()), x = q.dot(o.ax[1]), y = q.dot(o.ax[0]), z = q.dot(o.ax[2]); if (y < o.y0 || y > o.top) return 0; const j = (y - o.y0) / o.dy, c = o.c[Math.min(39, Math.floor(j))], r = Math.hypot(x - c[0], z - c[1]) || 1e-6, d = this.ray(o, j, Math.atan2(z - c[1], x - c[0])) + pad - r; if (d <= 0) return 0; if (!to) return d;
    const u = (x - c[0]) / r * 0.7, v = Math.max(0, (z - c[1]) / r) * 0.7 + 1, l = Math.hypot(u, v); to.set(0, 0, 0).addScaledVector(o.ax[1], u / l).addScaledVector(o.ax[2], v / l).transformDirection(o.B.matrixWorld); return d * Math.min(2, l / Math.max(0.1, u * (x - c[0]) / r + v * (z - c[1]) / r)); }      // out to the front, never through to the other side
  skull(p, pad, to) { const o = this.D, q = p.applyMatrix4(m0.copy(o.B.matrixWorld).invert()), x = q.dot(o.ax[1]) - o.c[0], y = q.dot(o.ax[0]) - o.c[1], z = q.dot(o.ax[2]) - o.c[2], r = Math.hypot(x, y, z) || 1e-6; if (r > 0.3) return 0; const d = this.ray(o, (y / r + 1) * 20, Math.atan2(z, x)) + pad - r; if (d > 0 && to) to.set(0, 0, 0).addScaledVector(o.ax[1], x / r).addScaledVector(o.ax[0], y / r).addScaledVector(o.ax[2], z / r).transformDirection(o.B.matrixWorld); return Math.max(0, d); }
  // adds to t what the hand needs to get out of the desk, the things on it, the body and the other hand
  clear(a, t, turn) {
    const S = this.S, y = S.desk, low = a.now.p.y < y + 0.2, o = this.arms[0], hover = a.goal === 'keys' ? 0.007 : 0.0006, dir = a5, best = V(); let up = 0, deep = 0, side = 0;
    if (turn < 4) for (const s of a.skin) s.v.forEach((p, i) => { const w = s.w[i].copy(p).applyMatrix4(s.b.matrixWorld); if (low) up = Math.max(up, S.top(w.x, w.z, this) + hover - w.y); if (turn === 3) return; let d = this.torso(a0.copy(w), 0.004, dir); if (d > deep) { deep = d; best.copy(dir); } d = this.torso(a0.copy(w), 0.003, dir, this.C); if (d > deep) { deep = d; best.copy(dir); } d = this.skull(a0.copy(w), 0.004, dir); if (d > deep) { deep = d; best.copy(dir); } });
    if (turn > 3) for (const p of a.fore) { const w = a1.copy(p).applyMatrix4(a.h.F.matrixWorld); if (low && w.z > 0.12) side = Math.max(side, this.lie(w) + 0.002 - w.y); const d = this.torso(a0.copy(w), 0.003, dir); if (d > deep) { deep = d; best.copy(dir); } }
    if (turn < 4 && low && a !== o && o.w && o.w.y < y + 0.12 && Math.hypot(a.w.x - o.w.x, a.w.z - o.w.z) < 0.34) for (const s of a.skin) for (const w of s.w) for (const q of o.skin) for (const z of q.w) { const d = (w.x - z.x) ** 2 + (w.z - z.z) ** 2; if (d < 0.00018 && z.y - w.y < 0.07) up = Math.max(up, z.y + 0.0035 - w.y); }
    up = Math.max(up, side);
    t.addScaledVector(best, deep); t.y += up; return deep + up > 0.0004;
  }
  // ---- how a hand holds a thing: the fingers close until the skin touches it, the thumb goes to the other side. Found once for each person
  grips(a) {
    const h = a.h, H = h.H, inv = new THREE.Matrix4(), un = m1.copy(h.inv).transpose(), ax = [V(), V(), V()]; un.extractBasis(...ax); const th = ax[0].clone(), pn = ax[1].clone().multiplyScalar(a.sx), f = ax[2].clone(), at = (b, v) => v.applyMatrix4(b.matrixWorld).applyMatrix4(inv), up = () => { H.updateMatrixWorld(true); inv.copy(H.matrixWorld).invert(); }, tip = a.tb[2] && V(a.tb[2].position.x * 0.55, 0, 0);
    const thumb = (to, more = () => 0) => {            // tries small turns of the thumb and keeps the better ones
      const x = [0, 0, 0.1, 0.1], lim = [[-1, 1], [-0.9, 0.9], [-0.15, 0.9], [-0.15, 1]], set = () => { a.tb[0].quaternion.setFromAxisAngle(f, x[0]).multiply(q0.setFromAxisAngle(th, x[1])).multiply(a.flat[0]); for (const i of [1, 2]) a.tb[i].quaternion.setFromAxisAngle(Z, x[i + 1]); a.tb[0].updateMatrixWorld(true); }, cost = () => { set(); return at(a.tb[2], a0.copy(tip)).distanceTo(to) + 0.0025 * (x[0] ** 2 + x[1] ** 2) + 0.0012 * (x[2] - x[3]) ** 2 + more(); };
      let c = cost(); for (let s = 0.4; s > 0.012; s *= 0.62) for (let r = 0; r < 3; r++) for (let i = 0; i < 4; i++) for (const d of [s, -s]) { const o = x[i]; x[i] = clamp(o + d, ...lim[i]); const e = cost(); if (e < c) c = e; else x[i] = o; } cost(); return a.tb.map((b) => b.quaternion.clone());
    };
    const skin = (k) => a.skin.filter((s) => s.k === k);
    // the mug: its axis is along the thumb side, in front of the palm
    { up(); let b = 0; const y0 = 0.066; for (const s of skin(5)) for (const p of s.v) { const v = at(s.b, a0.copy(p)), d = v.dot(f) - y0, n = v.dot(pn); if (Math.abs(d) < MR && Math.abs(v.dot(th)) < 0.04) b = Math.max(b, n + Math.sqrt(MR * MR - d * d)); } const C = V().addScaledVector(f, y0).addScaledVector(pn, b + 0.0005), deep = (s) => { let m = 1; for (const p of s.v) { const v = at(s.b, a0.copy(p)).sub(C), t = v.dot(th); m = Math.min(m, Math.sqrt(Math.max(0, v.lengthSq() - t * t)) - MR); } return m; }, c = [];
      h.fingers.forEach((fs, k) => { const A = [0, 0, 0], S = skin(k + 1), set = () => { fs.forEach((x, j) => x?.quaternion.setFromAxisAngle(h.th, -a.sx * A[j])); fs[0].updateMatrixWorld(true); }; for (let j = 0; j < 3; j++) for (A[j] = -0.1; A[j] < 1.25; A[j] += 0.03) { set(); if (S.some((s) => s.j >= (j ? j : 0) && s.j <= j + (j < 2 ? 1 : 0) && deep(s) < 0.0006)) { A[j] -= 0.03; break; } } set(); c.push(...A); });
      const to = V().copy(C).addScaledVector(f, -(MR + 0.0095) * 0.62).addScaledVector(pn, (MR + 0.0095) * 0.78).addScaledVector(th, 0.022), T = skin(0); a.mug = { at: C, c, t: thumb(to, () => T.reduce((x, s) => x + Math.max(0, 0.0005 - deep(s)) * 3, 0)) }; }
    // the pen: between the thumb and the first two fingers. g: bends of the first finger, then where the pen lies beside it. The pen moves until the first finger touches it, the second finger and the thumb close on it
    { const c = wide([0.62, 0.84, 1.2, 1.3]), g = [1.05, 0.75, 0.5, -0.006, 0.022]; c[0] = g[0]; c[1] = g[1]; c[2] = g[2]; this.fingers(a, c, a.flat, null); up(); const I = h.fingers[0], pad = V().copy(pn).applyQuaternion(I[2].getWorldQuaternion(Q())).applyQuaternion(H.getWorldQuaternion(Q()).invert()), G0 = at(I[2], V(0.013, 0, 0)).addScaledVector(th, g[3]), K = at(I[0], V()).addScaledVector(th, g[4] + PEN).addScaledVector(pn, 0.004), G = V(), dir = V(), tp = V(), q = new THREE.Matrix4();
      const line = (r) => { G.copy(G0).addScaledVector(pad, r); dir.copy(K).sub(G).normalize(); tp.copy(G).addScaledVector(dir, -0.03); }, gap = (k) => { let m = 1, b = null; for (const s of a.pads[k]) { if (s.b !== b) q.multiplyMatrices(inv, (b = s.b).matrixWorld); const v = a0.copy(s.p).applyMatrix4(q).sub(tp), l = clamp(v.dot(dir), 0, 0.12); m = Math.min(m, v.addScaledVector(dir, -l).length()); } return m - PEN; };
      let r = 0.0085 + PEN; line(r); for (let i = 0; i < 6; i++) { r -= gap(1) - 0.0002; line(r); }
      { let b = 1e9, w = [c[3], c[4], c[5]]; for (let x = 0.3; x < 1.3; x += 0.1) for (let y = 0.3; y < 1.6; y += 0.1) { c[3] = x; c[4] = y; c[5] = y * 0.7; this.fingers(a, c, a.flat, null); const e = Math.abs(gap(2) - 0.0002) + 0.001 * ((x - 0.75) ** 2 + (y - 0.95) ** 2); if (e < b) { b = e; w = [x, y, y * 0.7]; } } [c[3], c[4], c[5]] = w; this.fingers(a, c, a.flat, null); }
      const tt = thumb(G.clone().addScaledVector(pad, 0.0085 + PEN), () => Math.abs(gap(0) - 0.0002) * 4);
      a.pen = { c, ax: dir.clone(), tip: tp.clone(), t: tt };
      // the turn of the hand that puts its outer side on the paper together with the point of the pen
      const P = []; for (const s of a.skin) for (const p of s.v) P.push(at(s.b, V().copy(p)).sub(a.pen.tip)); const o = { f: V(), n: V() }; let best = 1e9;
      for (let fy = -0.4; fy < 0.35; fy += 0.08) for (let ny = -1.5; ny < -0.2; ny += 0.16) for (const nz of [-0.1, 0.15, 0.4]) { o.f.set(-a.sx * 0.42, fy, 0.9); o.n.set(-a.sx * 0.72, ny, nz); this.square(o); const q = this.hq(a, o), e = a0.copy(a.pen.ax).applyQuaternion(q), dn = a1.copy(Y).applyQuaternion(q.invert()); let m = 1; for (const p of P) m = Math.min(m, p.dot(dn)); const c = Math.abs(m - 0.0005) * (m < 0 ? 900 : 260) + Math.abs(Math.asin(e.y) - 1.0) * 3 + Math.max(0, e.z + 0.15) * 2 + Math.abs(fy + 0.05); if (c < best) { best = c; a.pen.f = o.f.clone(); a.pen.n = o.n.clone(); } } }
    this.fingers(a, wide([0.2, 0.2, 0.2, 0.2]), a.flat, null);
  }
}
