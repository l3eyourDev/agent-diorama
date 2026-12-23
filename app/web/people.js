// Realistic people: Microsoft Rocketbox avatars (MIT) + their motion clips, played by a small custom player.
import * as THREE from 'three';
import { LIGHT, small } from './kit.js';

const cache = new Map();
async function bin(url) {
  const b = await (await fetch(url)).arrayBuffer();
  const n = new DataView(b).getUint32(0, true);
  const h = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n)));
  const K = { Float32Array, Int8Array, Uint8Array, Uint16Array, Int16Array };
  h.a = {};
  for (const [k, v] of Object.entries(h.arrays)) h.a[k] = new K[v.t](b, 4 + n + v.o, v.n);
  return h;
}
const once = (k, f) => { if (!cache.has(k)) cache.set(k, f()); return cache.get(k); };
export const clip = (n) => once('c' + n, () => bin(`/assets/anim/${n}.bin`));

const TL = new THREE.TextureLoader();
const tex = (u, srgb) => { const t = TL.load(small(u)); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = LIGHT ? 4 : 8; return t; };

function avatar(name) {
  return once('a' + name, async () => {
    const h = await bin(`/assets/people/${name}/body.bin`);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(h.a.pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(h.a.nor, 3, true));
    g.setAttribute('uv', new THREE.BufferAttribute(h.a.uv, 2));
    g.setAttribute('skinIndex', new THREE.BufferAttribute(h.a.si, 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(h.a.sw, 4, true));
    g.setIndex(new THREE.BufferAttribute(h.a.idx, 1));
    const d = `/assets/people/${name}/`, mats = [];
    h.groups.forEach(([s, c, m], i) => {
      g.addGroup(s, c, i);
      if (m === 'opacity') mats.push(new THREE.MeshStandardMaterial({ map: tex(d + 'opacity_color.webp', 1), alphaTest: 0.38, side: THREE.DoubleSide, roughness: 0.62, envMapIntensity: 0.6 }));
      else if (m === 'glasses') mats.push(new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.2, transparent: true, opacity: 0.35 }));
      else if (m === 'head') mats.push(new THREE.MeshStandardMaterial({ map: tex(d + 'head_color.jpg', 1), normalMap: tex(d + 'head_normal.jpg'), roughness: 0.56, envMapIntensity: 0.75 }));
      else mats.push(new THREE.MeshStandardMaterial({ map: tex(d + 'body_color.jpg', 1), normalMap: tex(d + 'body_normal.jpg'), roughness: 0.82, envMapIntensity: 0.8 }));
    });
    g.computeBoundingSphere();
    return { h, g, mats };
  });
}

const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), qc = new THREE.Quaternion();
const v0 = new THREE.Vector3(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), v4 = new THREE.Vector3(), v5 = new THREE.Vector3();
const m0 = new THREE.Matrix4(), m1 = new THREE.Matrix4();

function frameQ(c, bi, t, out) {            // sample one bone of one clip, looped with a soft seam
  const n = c.n, F = 12, L = n - F;         // the last F frames blend into the first F frames
  let f = (t * c.fps) % L; const i = f | 0, w = f - i, q = c.a.q, o = bi * n * 4;
  const rd = (k, to) => { const s = o + k * 4; return to.set(q[s] / 32767, q[s + 1] / 32767, q[s + 2] / 32767, q[s + 3] / 32767); };
  rd(i, out).slerp(rd(i + 1, qb), w);
  if (f < F) { rd(L + i, qb); if (L + i + 1 < n) qb.slerp(rd(L + i + 1, qc), w); out.slerp(qb, 1 - f / F); }
  return out.normalize();
}
function framePos(c, t, out) {
  const n = c.n, F = 12, L = n - F, f = (t * c.fps) % L, i = f | 0, w = f - i, p = c.a.p;
  out.fromArray(p, i * 3).lerp(v5.fromArray(p, (i + 1) * 3), w);
  if (f < F) { v5.fromArray(p, (L + i) * 3); out.lerp(v5, 1 - f / F); }
  return out;
}

// all files of a look are here, so a change shows no empty moment
export async function warm(name) { const { mats } = await avatar(name); for (let n = 0; n < 200 && mats.some((m) => m.map && !m.map.image); n++) await new Promise((r) => setTimeout(r, 25)); }
export function trim(used) { for (const [k, p] of [...cache]) if (k[0] === 'a' && !used.has(k.slice(1))) { cache.delete(k); p.then(({ g, mats }) => { g.dispose(); for (const m of mats) { m.map?.dispose(); m.normalMap?.dispose(); m.dispose(); } }, () => {}); } }

export class Person {
  constructor(name, seed) {
    this.root = new THREE.Group(); this.name = name; this.t = seed * 7.3; this.seed = seed; this.clips = []; this.ready = false; this.typing = 0; this.g = name.startsWith('Female') || name.includes('_Female') ? 'f' : 'm';
    this.loading = this.init();
  }
  async init() {
    const { h, g, mats } = await avatar(this.name);
    this.bones = h.bones.map((b) => { const o = new THREE.Bone(); o.name = b.n; o.position.fromArray(b.t); o.quaternion.fromArray(b.q); return o; });
    this.by = {};
    h.bones.forEach((b, i) => { this.by[b.n] = this.bones[i]; if (b.p >= 0) this.bones[b.p].add(this.bones[i]); else this.root.add(this.bones[i]); });
    const inv = h.skin.map((_, i) => new THREE.Matrix4().fromArray(h.a.inv, i * 16));
    const m = this.mesh = new THREE.SkinnedMesh(g, mats);
    m.bind(new THREE.Skeleton(h.skin.map((i) => this.bones[i]), inv), new THREE.Matrix4());
    m.castShadow = !LIGHT; m.receiveShadow = true; m.frustumCulled = false;
    this.root.add(m);
    this.hip = h.bones[0].t[1] / (this.g === 'f' ? 0.919 : 0.9);
    this.bindRoot = this.bones[0]; this.root.updateMatrixWorld(true); const inv0 = this.root.matrixWorld.clone().invert(); this.feet = ['L', 'R'].map((k) => this.by[`Bip01_${k}_Foot`]); this.footY = Math.min(...this.feet.map((b) => b.getWorldPosition(v0).applyMatrix4(inv0).y));
    this.setupHands();
    this.ready = true;
  }
  setupHands() {
    this.hands = ['L', 'R'].map((s) => {
      const b = (n) => this.by[`Bip01_${s}_${n}`];
      const f = b('Finger2').position.clone().normalize(), th = b('Finger0').position.clone(); th.addScaledVector(f, -th.dot(f)).normalize();
      const up = new THREE.Vector3().crossVectors(f, th);          // local frame: fingers, thumb, normal
      const inv = new THREE.Matrix4().makeBasis(th, up, f).transpose();
      return { s, U: b('UpperArm'), F: b('Forearm'), H: b('Hand'), th, inv, fingers: [1, 2, 3, 4].map((k) => [b('Finger' + k), b('Finger' + k + '1'), b('Finger' + k + '2')]) };
    });
  }
  free() { this.root.removeFromParent(); this.loading.then(() => this.mesh.skeleton.dispose(), () => {}); }
  // list of clip names without the f_/m_ prefix; the player walks through them with cross-fades
  async play(list, fade = 0) {
    this.want = list.join();
    const cs = await Promise.all(list.map((n) => clip(`${this.g}_${n}`)));
    await this.loading;
    if (this.want !== list.join()) return;
    if (fade && this.clips.length) { this.snap = this.bones.map((b) => b.quaternion.clone()); this.snapP = this.bones[0].position.clone(); this.sk = 0; this.sd = fade; }
    this.clips = cs.map((c) => ({ c, map: c.bones.map((n) => this.by[n] || null) }));
    this.ci = Math.floor(this.seed * 13) % cs.length; this.ct = (this.seed * 5.7) % 6; this.next = null; this.dur = 14 + (this.seed * 3) % 8;
  }
  update(dt) {
    if (!this.ready || !this.clips.length) return;
    this.t += dt; this.ct += dt;
    let w = 0, B = null;
    if (this.clips.length > 1 && this.ct > this.dur) { const k = (this.ct - this.dur) / 0.8; const ni = (this.ci + 1) % this.clips.length; if (k >= 1) { this.ci = ni; this.ct = 0.8; } else { B = this.clips[ni]; w = k * k * (3 - 2 * k); } }
    const A = this.clips[this.ci], tA = this.t, tB = this.t;
    for (let i = 0; i < A.map.length; i++) { const b = A.map[i]; if (!b) continue; frameQ(A.c, i, tA, qa); if (B) { b.quaternion.copy(qa); frameQ(B.c, i, tB, qa); b.quaternion.slerp(qa, w); } else b.quaternion.copy(qa); }
    framePos(A.c, tA, v0); if (B) v0.lerp(framePos(B.c, tB, v1), w);
    this.bones[0].position.set(v0.x, v0.y * this.hip + (this.lift || 0), v0.z);
    this.ww += (this.wt - this.ww) * Math.min(1, dt * 7);
    if (this.ww > 0.01 && this.gait) this.step();
    if (this.typing) this.type();
    if (this.snap) { this.sk += dt / this.sd; const k = Math.min(1, this.sk), e = k * k * (3 - 2 * k); this.bones.forEach((b, i) => { qa.copy(this.snap[i]); b.quaternion.copy(qa.slerp(b.quaternion, e)); }); this.bones[0].position.lerpVectors(this.snapP, this.bones[0].position, e); if (k >= 1) this.snap = null; else this.ground(); }
    if (this.hw !== this.up) this.hw = this.up > this.hw ? Math.min(this.up, this.hw + dt * 1.8) : Math.max(this.up, this.hw - dt * 1.8);
    if (this.rw > 0.01) this.reach(); else if (this.hw > 0.01) this.raise();
  }
  // ---- walking: the step follows the distance on the floor, so the feet do not slide
  ww = 0; wt = 0; dist = 0; rw = 0; hw = 0; up = 0;
  async walkClip(n) { const c = await clip(`${this.g}_${n}`); await this.loading; this.gait = { c, map: c.bones.map((x) => this.by[x] || null) }; this.speed = (c.stride * this.hip * c.fps) / (c.n - 1); }
  step() {
    const { c, map } = this.gait, f = ((this.dist / (c.stride * this.hip)) % 1) * (c.n - 1), i = f | 0, w = f - i, w1 = this.ww, q = c.a.q;
    for (let k = 0; k < map.length; k++) { const b = map[k]; if (!b) continue; const s = (k * c.n + i) * 4; qa.set(q[s], q[s + 1], q[s + 2], q[s + 3]).normalize(); qb.set(q[s + 4], q[s + 5], q[s + 6], q[s + 7]).normalize(); b.quaternion.slerp(qa.slerp(qb, w), w1); }
    v0.fromArray(c.a.p, i * 3).lerp(v1.fromArray(c.a.p, (i + 1) * 3), w); v0.y *= this.hip; this.bones[0].position.lerp(v0, w1);
  }
  ground() { const R = this.root; R.updateMatrixWorld(true); const y = Math.min(...this.feet.map((b) => b.getWorldPosition(v0).y)) - R.getWorldPosition(v1).y; if (y < this.footY) this.bones[0].position.y += this.footY - y; }
  reach() {                                  // right hand to a point (the lift button)
    const R = this.root, a = this.hands[1], old = [a.U, a.F, a.H].map((b) => b.quaternion.clone()); R.updateMatrixWorld(true); const T = v0.copy(this.reachAt), S = a.U.getWorldPosition(v1), L1 = a.F.position.length(), L2 = a.H.position.length() + 0.15;
    const D = v2.subVectors(T, S), d = Math.min(D.length(), (L1 + L2) * 0.995); D.normalize(); const x = (L1 * L1 - L2 * L2 + d * d) / (2 * d), y = Math.sqrt(Math.max(0, L1 * L1 - x * x)), P = v3.set(-0.5, -1, -0.2).transformDirection(R.matrixWorld); P.addScaledVector(D, -P.dot(D)).normalize(); const E = v3.copy(P).multiplyScalar(y).addScaledVector(D, x).add(S);
    this.aim(a.U, a.F.position, v4.subVectors(E, S).normalize()); const F = a.F.getWorldPosition(v1); this.aim(a.F, a.H.position, v4.subVectors(T, F).normalize()); a.H.quaternion.slerp(qa.identity(), 0.6);
    [a.U, a.F, a.H].forEach((b, i) => { qa.copy(b.quaternion); b.quaternion.copy(old[i].slerp(qa, this.rw)); });
  }
  raise() {                                  // right hand up, palm to the front: this person waits for an answer
    const R = this.root, a = this.hands[1], bs = [a.U, a.F, a.H, ...a.fingers.flat()].filter(Boolean), old = bs.map((b) => b.quaternion.clone()), k = this.hw * this.hw * (3 - 2 * this.hw), s = Math.sin(this.t * 1.5 + this.seed) * 0.025;
    R.updateMatrixWorld(true); const S = a.U.getWorldPosition(v1), T = v0.set(-0.09 + s, 0.47, 0.09).transformDirection(R.matrixWorld).multiplyScalar(0.485).add(S), L1 = a.F.position.length(), L2 = a.H.position.length();
    const D = v2.subVectors(T, S), d = Math.min(D.length(), (L1 + L2) * 0.985); D.normalize(); const x = (L1 * L1 - L2 * L2 + d * d) / (2 * d), y = Math.sqrt(Math.max(0, L1 * L1 - x * x)), P = v3.set(-1, 0, 0.3).transformDirection(R.matrixWorld); P.addScaledVector(D, -P.dot(D)).normalize(); const E = v3.copy(P).multiplyScalar(y).addScaledVector(D, x).add(S);
    T.copy(D).multiplyScalar(d).add(S); this.aim(a.U, a.F.position, v4.subVectors(E, S).normalize()); const F = a.F.getWorldPosition(v1); this.aim(a.F, a.H.position, v4.subVectors(T, F).normalize());
    const f = v1.set(0.06 - s, 1, 0.05).transformDirection(R.matrixWorld), th = v2.set(1, 0, 0).transformDirection(R.matrixWorld); th.addScaledVector(f, -th.dot(f)).normalize(); m0.makeBasis(th, v4.crossVectors(f, th), f).multiply(a.inv); qa.setFromRotationMatrix(m0); a.F.getWorldQuaternion(qb).invert(); a.H.quaternion.copy(qb.multiply(qa));
    for (const b of a.fingers.flat()) b?.quaternion.identity(); bs.forEach((b, i) => { qa.copy(b.quaternion); b.quaternion.copy(old[i].slerp(qa, k)); });
  }
  // Two-bone IK: puts both hands on the keyboard and moves the fingers.
  type() {
    const R = this.root; R.updateMatrixWorld(true);
    const head = this.by.Bip01_Head;
    head.quaternion.multiply(qa.setFromAxisAngle(v0.set(0, 0, 1), -0.05));
    for (const a of this.hands) {
      const sx = a.s === 'L' ? 1 : -1, t = this.t * (a.s === 'L' ? 1 : 1.13) + this.seed;
      const rest = Math.sin(t * 0.37) > 0.82 ? 1 : 0;              // short pauses
      const T = v0.set(sx * (0.115 + 0.012 * Math.sin(t * 1.9)), this.deskY + 0.066 + (rest ? 0 : 0.004 * Math.sin(t * 17)), this.keyZ - 0.125 + 0.008 * Math.sin(t * 2.3)).applyMatrix4(R.matrixWorld);
      const S = a.U.getWorldPosition(v1), L1 = a.F.position.length(), L2 = a.H.position.length();
      const D = v2.subVectors(T, S), d = Math.min(D.length(), (L1 + L2) * 0.995); D.normalize();
      const x = (L1 * L1 - L2 * L2 + d * d) / (2 * d), y = Math.sqrt(Math.max(0, L1 * L1 - x * x));
      const P = v3.set(sx * 0.55, -1, -0.35).transformDirection(R.matrixWorld); P.addScaledVector(D, -P.dot(D)).normalize();
      const E = v3.copy(P).multiplyScalar(y).addScaledVector(D, x).add(S);
      this.aim(a.U, a.F.position, v4.subVectors(E, S).normalize());
      const Fw = a.F.getWorldPosition(v1);
      this.aim(a.F, a.H.position, v4.subVectors(T, Fw).normalize());
      // hand flat on the keys: fingers forward and a little inward, thumb to the inside
      const f = v1.set(-sx * 0.22, -0.16, 1).transformDirection(R.matrixWorld), th = v2.set(-sx, 0, 0).transformDirection(R.matrixWorld);
      th.addScaledVector(f, -th.dot(f)).normalize(); const up = v4.crossVectors(f, th);
      m0.makeBasis(th, up, f).multiply(a.inv); qa.setFromRotationMatrix(m0);
      a.F.getWorldQuaternion(qb).invert(); a.H.quaternion.copy(qb.multiply(qa)); a.H.updateMatrixWorld(true);
      a.fingers.forEach((fs, k) => {
        const tap = rest ? 0 : Math.max(0, Math.sin(t * (9 + k * 1.7) + k * 2.1)) * 0.22;
        fs.forEach((b, j) => { if (b) { b.quaternion.setFromAxisAngle(a.th, sx * this.curl * (j === 0 ? 0.22 + tap : 0.32)); } });
      });
    }
  }
  curl = -1;
  aim(bone, childPos, dir) {                 // turn a bone so that its child lies in world direction dir
    bone.getWorldQuaternion(qb); v5.copy(childPos).normalize().applyQuaternion(qb);
    qa.setFromUnitVectors(v5, dir).multiply(qb); bone.parent.getWorldQuaternion(qc).invert();
    bone.quaternion.copy(qc.multiply(qa)); bone.updateMatrixWorld(true);
  }
}
