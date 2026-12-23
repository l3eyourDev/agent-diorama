// Shared helpers: materials with real textures, merged geometry batches, model loader.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export const LIGHT = !!window.office?.light;        // light mode: small pictures
export const small = (u) => (LIGHT && /\.(jpg|png|webp)$/i.test(u) ? u.replace('/assets/', '/assets-s/') : u);
export const manager = new THREE.LoadingManager(); manager.setURLModifier(small);
const TL = new THREE.TextureLoader(manager), GL = new GLTFLoader(manager);
export const rnd = (s) => { let a = s * 2654435761 >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };

const maps = new Map();
export function map(id, kind, tile, rot) {
  const k = [id, kind, tile, rot].join();
  if (!maps.has(k)) {
    const t = TL.load(`/assets/ph/textures/${id}/${kind}.jpg`);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / tile, 1 / tile); t.rotation = rot || 0; t.anisotropy = LIGHT ? 4 : 16;
    if (kind === 'Diffuse' || kind === 'Tint') t.colorSpace = THREE.SRGBColorSpace;
    maps.set(k, t);
  }
  return maps.get(k);
}
const mats = new Map();
export function M(id, tile = 1, o = {}) {             // textured material, tile = metres per repeat, color = the average colour you want
  const k = id + tile + JSON.stringify(o);
  if (!mats.has(k)) {
    const { rot, ns = 1, flat, ...p } = o;
    const m = new THREE.MeshStandardMaterial({ map: map(id, p.color === undefined ? 'Diffuse' : 'Tint', tile, rot), normalMap: map(id, 'nor_gl', tile, rot), roughnessMap: map(id, 'arm', tile, rot), roughness: 1, metalness: 0, ...p });
    if (p.color !== undefined && !flat) m.color.multiplyScalar(1 / 0.42); if (flat) m.map = null; m.normalScale.set(ns, ns); mats.set(k, m);
  }
  return mats.get(k);
}
export function C(color, roughness = 0.6, metalness = 0, o = {}) {   // plain material
  const k = 'c' + color + roughness + metalness + JSON.stringify(o);
  if (!mats.has(k)) mats.set(k, new THREE.MeshStandardMaterial({ color, roughness, metalness, ...o }));
  return mats.get(k);
}

const geos = new Map(), G = (k, f) => { if (!geos.has(k)) geos.set(k, f()); return geos.get(k); };
export const box = (w, h, d) => G(`b${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d));
export const rbox = (w, h, d, r = 0.02, s = 2) => G(`r${w},${h},${d},${r},${s}`, () => new RoundedBoxGeometry(w, h, d, s, Math.min(r, w / 2.01, h / 2.01, d / 2.01)));
export const cyl = (a, b, h, s = 20) => G(`y${a},${b},${h},${s}`, () => new THREE.CylinderGeometry(a, b, h, s));
export const ball = (r, s = 16) => G(`s${r},${s}`, () => new THREE.SphereGeometry(r, s, s));

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
export const mtx = (x, y, z, ry = 0, rx = 0, rz = 0, s = 1) => new THREE.Matrix4().compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), Array.isArray(s) ? _s.fromArray(s) : _s.setScalar(s));

// Collects many small shapes and turns them into one mesh per material.
export class Batch {
  constructor() { this.by = new Map(); this.stack = [new THREE.Matrix4()]; }
  at(x, y, z, ry, f) { this.stack.push(this.top().clone().multiply(mtx(x, y, z, ry))); f(); this.stack.pop(); return this; }
  top() { return this.stack[this.stack.length - 1]; }
  add(geo, mat, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, s = 1) { return this.put(geo, mat, mtx(x, y, z, ry, rx, rz, s)); }
  put(geo, mat, m, keepUV) {
    let g = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    g.applyMatrix4(_m.copy(this.top()).multiply(m));
    if ((mat.map || mat.normalMap) && !keepUV) project(g, mat.userData.slope);
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    if (!this.by.has(mat)) this.by.set(mat, []);
    this.by.get(mat).push(g); return this;
  }
  build(parent, o = {}) {
    const out = [];
    for (const [mat, gs] of this.by) {
      const m = new THREE.Mesh(mergeGeometries(gs), mat);
      m.castShadow = o.cast !== false && !mat.transparent; m.receiveShadow = true; parent.add(m); out.push(m);
    }
    this.by.clear(); return out;
  }
}
const n = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), u = new THREE.Vector3(), v = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
function project(g, slope) {                         // texture coordinates in metres
  const P = g.attributes.position, U = new Float32Array(P.count * 2);
  for (let i = 0; i < P.count; i += 3) {
    a.fromBufferAttribute(P, i); b.fromBufferAttribute(P, i + 1); c.fromBufferAttribute(P, i + 2);
    n.subVectors(b, a).cross(v.subVectors(c, a)).normalize();
    if (slope && Math.abs(n.y) < 0.999) { u.crossVectors(Y, n).normalize(); v.crossVectors(n, u); }
    else if (Math.abs(n.y) > 0.7) { u.set(1, 0, 0); v.set(0, 0, -1); } else if (Math.abs(n.x) > Math.abs(n.z)) { u.set(0, 0, 1); v.set(0, 1, 0); } else { u.set(1, 0, 0); v.set(0, 1, 0); }
    [a, b, c].forEach((p, k) => { U[(i + k) * 2] = p.dot(u); U[(i + k) * 2 + 1] = p.dot(v); });
  }
  g.setAttribute('uv', new THREE.BufferAttribute(U, 2));
}

// ---- Poly Haven models (CC0) ----
const models = new Map();
export const loadModel = (id) => { if (!models.has(id)) models.set(id, GL.loadAsync(id[0] === '/' ? id : `/assets/ph/models/${id}/${id}.gltf`).then((g) => { g.scene.updateMatrixWorld(true); return g.scene; })); return models.get(id); };
// parts of a model as [{geometry, material, matrix}], optional name filter, optionally recentred on the floor
export async function parts(id, filter, centre = true) {
  const s = await loadModel(id), out = [], bb = new THREE.Box3();
  s.traverse((o) => { if (!o.isMesh) return; let nm = o.name; for (let p = o.parent; p; p = p.parent) nm += '|' + p.name; if (filter && !filter.test(nm)) return;
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); bb.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld)); out.push({ geometry: o.geometry, material: o.material, matrix: o.matrixWorld.clone() }); });
  if (centre && out.length) { const t = new THREE.Matrix4().makeTranslation(-(bb.min.x + bb.max.x) / 2, -bb.min.y, -(bb.min.z + bb.max.z) / 2); out.forEach((p) => p.matrix.premultiply(t)); }
  out.forEach((p) => { const m = p.material; if (m.transparent || m.alphaTest) { m.transparent = false; m.alphaTest = 0.45; m.depthWrite = true; m.side = THREE.DoubleSide; } });
  if (!out.length) console.warn('no parts', id, filter); out.size = bb.getSize(new THREE.Vector3()); return out;
}
export function scatter(ps, list, parent, cast = true) {   // many copies: one InstancedMesh per part
  for (const p of ps) { const im = new THREE.InstancedMesh(p.geometry, p.material, list.length); list.forEach((m, i) => im.setMatrixAt(i, _m.copy(m).multiply(p.matrix))); im.castShadow = cast; im.receiveShadow = true; im.computeBoundingSphere(); parent.add(im); }
}
