// Grounds round the building. Three kinds: 'park' (plaza, fountain, pool, city), 'lawn' (garden and a street), 'plain' (a quiet studio floor, the lightest).
// The front of the building is always at z = -15, so the path, the hedges and the street fit every building size.
import * as THREE from 'three';
import { Tree } from 'ez-tree';
import { sprig } from './leaves.js';
import { M, C, map, box, rbox, cyl, ball, Batch, mtx, parts, scatter, rnd } from './kit.js';

const PLOTS = [[0, -22]]; let HW = 10, SIDE = 4.6, PARK = true;       // half width of the building, room for the lift tower
export const wind = { value: 0 }, snowy = { value: 0 };       // snowy: 0 = green, 1 = snow lies on the grass, the hedges and the trees
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const hill = (x, z) => { const r = Math.hypot(x, z * 1.15), k = smooth(82, 190, r) * smooth(10, 60, Math.abs(z - 47)); return k * (9 + 9 * Math.sin(x * 0.017 + 1.3) * Math.cos(z * 0.021) + 5 * Math.sin(x * 0.041 + z * 0.03)) + smooth(200, 420, r) * k * 22; };
const VN = `float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}`;

function swayMat(m, amp, freq = 1.6) {              // wind in the vertex shader, stronger with height (uv or y)
  m.onBeforeCompile = (s) => {
    s.uniforms.uT = wind; s.uniforms.uSn = snowy; s.fragmentShader = 'uniform float uSn;\n' + s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb=mix(diffuseColor.rgb,vec3(.78,.82,.86),uSn*.42);');
    s.vertexShader = 'uniform float uT;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vec3 wp = (modelMatrix * vec4(position,1.)).xyz;
      #ifdef USE_INSTANCING
        wp = (modelMatrix * instanceMatrix * vec4(position,1.)).xyz;
      #endif
      float sw = ${amp};
      transformed.x += sw*(sin(uT*${freq.toFixed(2)}+wp.x*.35+wp.z*.27)+.45*sin(uT*${(freq * 2.7).toFixed(2)}+wp.x*1.7+wp.y));
      transformed.z += sw*.6*(cos(uT*${(freq * 0.8).toFixed(2)}+wp.z*.4)+.4*sin(uT*${(freq * 3.1).toFixed(2)}+wp.z*2.1));`);
  };
  m.customProgramCacheKey = () => 'sway' + amp + freq; return m;
}

let LITE = false;
function treeKind(preset, seed, height, tint, full = 1) {      // one procedural tree, scaled to a real height
  const t = new Tree(); t.loadPreset(preset); t.options.seed = seed; const pine = preset.startsWith('Pine'); t.options.leaves.size *= (pine ? 1.35 : 1.8) * full; t.options.leaves.count = Math.round(t.options.leaves.count * (pine ? 1.3 : 1.6)); if (LITE || full > 1) { t.options.leaves.size *= LITE ? 1.55 : 1.3; t.options.leaves.count = Math.ceil(t.options.leaves.count * (LITE ? 0.36 : 0.55)); for (const k of [0, 1, 2, 3]) { t.options.branch.segments[k] = k ? 3 : 5; t.options.branch.sections[k] = Math.max(2, Math.round((t.options.branch.sections[k] || 4) * 0.4)); } } t.generate();
  const bb = new THREE.Box3().setFromBufferAttribute(t.branchesMesh.geometry.attributes.position); const lg = t.leavesMesh.geometry;
  if (lg.attributes.position.count) bb.union(new THREE.Box3().setFromBufferAttribute(lg.attributes.position));
  const s = height / bb.max.y;
  for (const g of [t.branchesMesh.geometry, lg]) { g.scale(s, s, s); g.computeBoundingSphere(); }
  const cy = height * 0.55, P = lg.attributes.position, N = lg.attributes.normal, v = new THREE.Vector3(); // round crown shading
  for (let i = 0; i < P.count; i++) { v.set(P.getX(i), (P.getY(i) - cy) * 0.9 + height * 0.12, P.getZ(i)).normalize(); N.setXYZ(i, v.x, v.y, v.z); }
  const bark = new THREE.MeshStandardMaterial({ map: map('bark_brown_02', 'Diffuse', 1), normalMap: map('bark_brown_02', 'nor_gl', 1), color: 0xcfc4b8, roughness: 0.95 });
  const leaf = swayMat(new THREE.MeshStandardMaterial({ map: sprig(preset.split(' ')[0], LITE ? 256 : 512), color: tint, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.8, envMapIntensity: 1.3 }), '.045*uv.y', 1.3); leaf.color.multiplyScalar(1.55);
  leaf.shadowSide = THREE.DoubleSide;
  return { bark: [t.branchesMesh.geometry, bark], leaf: [lg, leaf], tris: t.triangleCount };
}

function leafTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'), r = rnd(4);
  for (let k = 0; k < 46; k++) { const a = r() * 6.3, d = Math.sqrt(r()) * 96, s = 20 + r() * 16; g.save(); g.translate(128 + Math.cos(a) * d, 128 + Math.sin(a) * d); g.rotate(r() * 6.3); const L = 34 + r() * 26; g.fillStyle = `hsl(${88 + r() * 22},${38 + r() * 16}%,${26 + r() * 20}%)`; g.beginPath(); g.moveTo(-s, 0); g.quadraticCurveTo(0, -s * 0.62, s, 0); g.quadraticCurveTo(0, s * 0.62, -s, 0); g.fill(); g.strokeStyle = `hsla(90,40%,${L + 8}%,.5)`; g.lineWidth = 1.6; g.beginPath(); g.moveTo(-s, 0); g.lineTo(s, 0); g.stroke(); g.restore(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
function leafBlock(w, h, d, n, seed) {               // a clipped hedge segment made of leaf cards
  const r = rnd(seed), pos = [], nor = [], uv = [], q = new THREE.Quaternion(), e = new THREE.Euler(), a = new THREE.Vector3(), N = new THREE.Vector3();
  for (let k = 0; k < n; k++) {
    const f = r(), top = f < 0.34; const x = (r() - 0.5) * w, side = r() < 0.5 ? 1 : -1; const p = top ? [x, h, (r() - 0.5) * d] : [x, r() * h, (side * d) / 2];
    N.set((r() - 0.5) * 0.7, top ? 1 : 0.3, top ? (r() - 0.5) * 0.6 : side).normalize(); q.setFromUnitVectors(new THREE.Vector3(0, 0, 1), N).multiply(new THREE.Quaternion().setFromEuler(e.set((r() - 0.5) * 0.9, (r() - 0.5) * 0.9, r() * 6.3)));
    const s = 0.1 + r() * 0.07; for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { a.set(i * s, j * s, 0).applyQuaternion(q); pos.push(p[0] + a.x, p[1] + a.y, p[2] + a.z); nor.push(N.x, N.y, N.z); uv.push((i + 1) / 2, (j + 1) / 2); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); return g;
}
function inst(geo, mat, list, parent, cast = true, colour) {
  const m = new THREE.InstancedMesh(geo, mat, list.length); const c = new THREE.Color(), r = rnd(9); list.forEach((x, i) => { m.setMatrixAt(i, x); if (colour) m.setColorAt(i, colour(c, r)); });
  m.castShadow = cast; m.receiveShadow = true; m.computeBoundingSphere(); parent.add(m); return m;
}

function water(w, d, round, deep) {                  // animated ripples on a glossy surface
  const m = new THREE.MeshStandardMaterial({ color: deep, roughness: 0.06, metalness: 0.1, envMapIntensity: 1.4, transparent: true, opacity: 0.88 });
  m.onBeforeCompile = (s) => { s.uniforms.uT = wind; s.vertexShader = 'varying vec3 vW;\n' + s.vertexShader.replace('#include <fog_vertex>', '#include <fog_vertex>\nvW=(modelMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader = `uniform float uT; varying vec3 vW;\n${VN}\nfloat wv(vec2 p){return vn(p*2.2+uT*.55)+.6*vn(p*4.7-uT*.7)+.35*vn(p*9.+vec2(uT,-uT));}\n` + s.fragmentShader.replace('#include <normal_fragment_maps>', `vec2 q=vW.xz;float e=.03;float h0=wv(q);vec3 wn=normalize(vec3((h0-wv(q+vec2(e,0.)))*.05/e,1.,(h0-wv(q+vec2(0.,e)))*.05/e));normal=normalize((viewMatrix*vec4(wn,0.)).xyz);`).replace('#include <color_fragment>', `#include <color_fragment>\nfloat ca=pow(1.-abs(2.*fract(wv(vW.xz*.9)*1.3)-1.),6.);diffuseColor.rgb+=ca*vec3(.16,.24,.24);`); };
  const g = round ? new THREE.CircleGeometry(w, 64) : new THREE.PlaneGeometry(w, d); g.rotateX(-Math.PI / 2); const o = new THREE.Mesh(g, m); o.receiveShadow = true; return o;
}

const inPlot = (x, z, p = 0) => PLOTS.some(([a, b]) => x - a > -HW - 1 - p && x - a < HW + SIDE + p && z > b - 11.6 - p && z < b + 9.9 + p);
const paved = (x, z, p = 0) => inPlot(x, z, p) || (PARK && ((Math.abs(z) < 3.6 + p && Math.abs(x) < 66) || Math.hypot(x, z) < 10.2 + p)) || PLOTS.some(([a, b]) => Math.abs(x - a) < 1.5 + p && (b < 0 ? z > b && z < 0 : z > b && z < 42)) || (PARK && [-20, 20].some((a) => Math.abs(x - a) < 1.3 + p) && z > -34 && z < 42) || (z > 39.8 - p && z < 53.6 + p) || (PARK && x > 11.4 - p && x < 18.4 + p && z > 15.4 - p && z < 28.8 + p);

function car(color) {                                // a plain family hatchback, no brand
  const g = new THREE.Group(), paint = new THREE.MeshPhysicalMaterial({ color, roughness: 0.42, metalness: 0.25, clearcoat: 1, clearcoatRoughness: 0.06 }), glass = C(0x121a20, 0.06, 0.6), black = C(0x17191b, 0.7), alu = C(0xc4c9ce, 0.25, 0.95);
  const ex = (sh, w, bv, m, seg = 5) => { const e = new THREE.ExtrudeGeometry(sh, { depth: w - bv * 2, bevelEnabled: true, bevelSize: bv, bevelThickness: bv, bevelSegments: seg, curveSegments: 18 }).translate(0, 0, -w / 2 + bv); const o = new THREE.Mesh(e, m); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
  const S = new THREE.Shape(); S.moveTo(-2.02, 0.3); S.lineTo(-1.68, 0.27); S.absarc(-1.3, 0.33, 0.39, Math.PI, 0, true); S.lineTo(0.95, 0.24); S.absarc(1.34, 0.33, 0.39, Math.PI, 0, true); S.lineTo(2.02, 0.28); S.quadraticCurveTo(2.14, 0.45, 2.06, 0.66); S.quadraticCurveTo(1.8, 0.86, 0.95, 0.93); S.lineTo(-1.7, 0.98); S.quadraticCurveTo(-2.06, 0.96, -2.08, 0.7); S.closePath(); ex(S, 1.8, 0.09, paint);
  const K = new THREE.Shape(); K.moveTo(-1.86, 0.92); K.quadraticCurveTo(-1.7, 1.3, -1.42, 1.38); K.quadraticCurveTo(-0.6, 1.5, 0.12, 1.4); K.quadraticCurveTo(0.6, 1.24, 1.12, 0.9); K.closePath(); ex(K, 1.52, 0.12, glass);
  const T = new THREE.Shape(); T.moveTo(-1.42, 1.45); T.quadraticCurveTo(-0.6, 1.6, 0.14, 1.5); T.lineTo(0.2, 1.53); T.quadraticCurveTo(-0.6, 1.66, -1.5, 1.49); T.closePath(); ex(T, 1.5, 0.035, paint, 3);
  const add = (q, m, x, y, z, rx = 0, rz = 0) => { const o = new THREE.Mesh(q, m); o.position.set(x, y, z); o.rotation.set(rx, 0, rz); o.castShadow = true; g.add(o); return o; };
  for (const z of [-0.77, 0.77]) { add(rbox(0.07, 0.46, 0.03, 0.01), black, -0.45, 1.18, z * 0.975, z > 0 ? -0.06 : 0.06); add(rbox(2.3, 0.05, 0.03, 0.01), black, 0, 0.3, z * 1.16); add(rbox(0.16, 0.12, 0.2, 0.04), paint, 0.72, 1.0, z * 1.27);
    for (const x of [-0.42, 0.62]) add(rbox(0.16, 0.025, 0.02, 0.008), alu, x - 0.2, 0.8, z * 1.175); add(rbox(0.008, 0.52, 0.006, 0.002), black, 0.2, 0.62, z * 1.171);
    for (const x of [-1.3, 1.34]) { add(new THREE.TorusGeometry(0.25, 0.085, 14, 36), black, x, 0.33, z); add(cyl(0.21, 0.21, 0.14, 32), black, x, 0.33, z, Math.PI / 2); add(cyl(0.06, 0.06, 0.18, 20), alu, x, 0.33, z, Math.PI / 2); for (let k = 0; k < 5; k++) { const a = (k / 5) * 6.283; add(rbox(0.045, 0.18, 0.17, 0.012), alu, x + Math.sin(a) * 0.11, 0.33 + Math.cos(a) * 0.11, z, 0, -a); } add(new THREE.TorusGeometry(0.2, 0.014, 8, 36), alu, x, 0.33, z + Math.sign(z) * 0.075); }
    add(rbox(0.16, 0.13, 0.42, 0.05), HEAD(), 2.07, 0.62, z * 0.8, 0, 0.2); add(rbox(0.08, 0.16, 0.34, 0.03), TAIL(), -2.15, 0.76, z * 0.84); }
  add(rbox(0.08, 0.16, 1.1, 0.03), black, 2.15, 0.42, 0); add(rbox(0.03, 0.11, 0.44, 0.01), C(0xf2f2ee, 0.5), 2.2, 0.44, 0); add(rbox(0.03, 0.11, 0.44, 0.01), C(0xf2f2ee, 0.5), -2.17, 0.52, 0); return g;
}

const HEAD = () => C(0xf2f6fa, 0.08, 0.2, { emissive: 0x33383c }), TAIL = () => C(0x9c1418, 0.15, 0.1, { emissive: 0x330406 });   // car lamps
function plain(scene) {                              // a soft round floor, nothing else
  const g = new THREE.Group(); scene.add(g);
  const m = new THREE.Mesh(new THREE.CircleGeometry(170, 72).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xc9c6be, roughness: 0.95 })); m.position.y = -0.16; m.receiveShadow = true; g.add(m); m.name = 'land';
  const b = new Batch(); b.add(new THREE.CylinderGeometry(26, 26.3, 0.1, 96), C(0xdedad1, 0.9), 0, -0.14, -20); b.build(g, { cast: false });
  return { g, city: null, pools: [], shine: [], update() {}, hill: () => 0, kind: 'plain' };
}
export async function makeWorld(scene, lite, o = {}) {     // o: kind, w (building width), lift (is there a lift tower)
  if (o.kind === 'plain') return plain(scene);
  LITE = lite; HW = (o.w || 20) / 2; SIDE = o.lift ? 4.6 : 1; PARK = o.kind !== 'lawn'; let city = null; const pools = [];             // for the night: city walls, light on the ground
  const R = rnd(77), g = new THREE.Group(); scene.add(g); const up = [];
  // ---- terrain
  const N = lite ? 90 : 180, T = new THREE.PlaneGeometry(900, 900, N, N); T.rotateX(-Math.PI / 2); const TP = T.attributes.position; for (let i = 0; i < TP.count; i++) TP.setY(i, hill(TP.getX(i), TP.getZ(i)) - 0.16);
  T.computeVertexNormals(); const uv = T.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, TP.getX(i), -TP.getZ(i));
  const gm = M('leafy_grass', 3.4, { ns: 0.9, envMapIntensity: 0.8 });
  gm.onBeforeCompile = (s) => { s.uniforms.uSn = snowy; s.vertexShader = 'varying vec2 vG;\n' + s.vertexShader.replace('#include <fog_vertex>', '#include <fog_vertex>\nvG=(modelMatrix*vec4(position,1.)).xz;');
    s.fragmentShader = `varying vec2 vG; uniform float uSn;\n${VN}\n` + s.fragmentShader.replace('#include <map_fragment>', `vec3 a1=texture2D(map,vMapUv).rgb; vec3 a2=texture2D(map,mat2(.8,.6,-.6,.8)*vMapUv*.31).rgb; float m1=vn(vG*.11),m2=vn(vG*.027+7.),m3=vn(vG*.6);
      float wood=smoothstep(78.,120.,length(vG)); vec3 gc=mix(a1,a2,smoothstep(.3,.7,m1)); float lum=dot(gc,vec3(.33)); vec3 lawn=mix(vec3(.070,.150,.022),vec3(.125,.205,.040),m2)*(.40+lum*2.6); gc=mix(gc*.6,lawn,.86); gc*=.86+.28*m3*m1; float st=step(.5,fract(vG.x/3.2)); float dr=1.-smoothstep(60.,75.,length(vG)); gc*=1.-.07*st*dr; gc=mix(gc,vec3(.050,.095,.022)*(.7+.6*m3),wood*.75); gc=mix(gc,vec3(.66,.70,.76)*(.88+.16*m3),uSn*smoothstep(.12,.42,m3*.7+m1*.5)*(1.-.45*wood)); diffuseColor.rgb*=gc;`); };
  const land = new THREE.Mesh(T, gm); land.receiveShadow = true; g.add(land); land.name = 'land';

  // ---- paving
  let b = new Batch(); const herr = M('herringbone_pavement', 2.6, { color: 0xb59c86 }), pav = M('patio_tiles', 2.8, { color: 0xcdbfa9 }), curb = C(0xc9c4ba, 0.85), conc = M('concrete_pavers', 2.4, { color: 0xb9b5ac });
  const strip = (m, x0, x1, z0, z1, y) => b.add(new THREE.BoxGeometry(x1 - x0, 0.14, z1 - z0), m, (x0 + x1) / 2, y - 0.07, (z0 + z1) / 2);
  if (PARK) { strip(herr, -66, 66, -3, 3, -0.1); for (const z of [-3.1, 3.1]) strip(curb, -66, 66, z - 0.1, z + 0.1, -0.085);
  b.add(new THREE.CylinderGeometry(9.6, 9.6, 0.14, 96), pav, 0, -0.155, 0); b.add(new THREE.CylinderGeometry(9.9, 9.9, 0.14, 96), curb, 0, -0.165, 0);
  b.add(new THREE.RingGeometry(6.1, 6.5, 96), C(0x9c6b4d, 0.8), 0, -0.083, 0, 0, -Math.PI / 2); b.add(new THREE.RingGeometry(9.0, 9.2, 96), C(0x9c6b4d, 0.8), 0, -0.083, 0, 0, -Math.PI / 2); }
  strip(conc, -1.2, 1.2, -14.3, PARK ? -3.1 : 40.2, -0.11);
  if (PARK) for (const x of [-20, 20]) { strip(conc, x - 1.0, x + 1.0, -34, -3.1, -0.11); strip(conc, x - 1.0, x + 1.0, 3.1, 40.2, -0.11); }
  // ---- road
  strip(conc, -260, 260, 40.2, 42.4, -0.1); strip(conc, -260, 260, 51.4, 53.4, -0.1); for (const z of [42.5, 51.3]) strip(curb, -260, 260, z - 0.12, z + 0.12, -0.08);
  strip(M('clean_asphalt', 4, { color: 0x55585c }), -300, 300, 42.6, 51.2, -0.2 + 0.06); const line = C(0xf3f1ea, 0.8); for (let x = -250; x < 250; x += 6) b.add(box(2.8, 0.01, 0.14), line, x, -0.135, 46.9); for (const z of [43.0, 50.8]) b.add(box(520, 0.01, 0.1), line, 0, -0.135, z);
  for (const x of [-20, 20]) for (let k = 0; k < 8; k++) b.add(box(2.4, 0.012, 0.5), line, x, -0.133, 43.4 + k * 1.0);
  // ---- fountain
  const cafe = PARK ? [[-6.9, 3.2], [-5.0, 6.3], [6.9, 3.2], [5.0, 6.3]] : [];
  if (PARK) {
  const st = M('granite_tile', 1.3, { color: 0xcfc8ba }); const lathe = (p, m) => b.add(new THREE.LatheGeometry(p.map((q) => new THREE.Vector2(...q)), 72), m, 0, -0.09, 0);
  const stone = C(0xd8d2c6, 0.72, 0, { side: THREE.DoubleSide }); lathe([[2.9, 0], [2.95, 0.1], [2.8, 0.14], [2.8, 0.46], [2.95, 0.5], [2.95, 0.58], [2.5, 0.58], [2.5, 0.12], [0, 0.1]], stone); lathe([[0.0, 0.1], [0.5, 0.1], [0.42, 0.25], [0.22, 0.4], [0.18, 0.95], [0.3, 1.05], [1.15, 1.32], [1.2, 1.4], [1.08, 1.4], [0.2, 1.2]], stone); lathe([[0.16, 1.2], [0.12, 1.75], [0.2, 1.82], [0.6, 1.98], [0.62, 2.05], [0.54, 2.04], [0.06, 1.95], [0.05, 2.2], [0, 2.26]], stone);
  // ---- pool with a timber deck
  strip(M('weathered_plank_siding', 2.2, { color: 0xb58d64 }), 11.6, 18.2, 15.6, 28.6, -0.06); const tl = M('large_grey_tiles', 0.9, { color: 0x8fd0de }); strip(C(0xeeeae2, 0.6), 12.5, 17.3, 17.5, 26.7, -0.02); strip(tl, 12.8, 17.0, 17.8, 26.4, 0.0);
  for (const s of [-0.22, 0.22]) { b.add(new THREE.TorusGeometry(0.28, 0.022, 10, 24, Math.PI), C(0xd5dade, 0.15, 1), 14.9 + s, 0.42, 26.6, Math.PI / 2); for (const q of [-0.28, 0.28]) b.add(cyl(0.022, 0.022, 0.46, 10), C(0xd5dade, 0.15, 1), 14.9 + s, 0.2, 26.6 + q); }
  for (const z of [19.2, 21.6]) b.at(11.95, 0, z, Math.PI / 2, () => { const w = C(0xf5f3ee, 0.75), o = M('oak_veneer_01', 1.2, { color: 0xa9774a }); b.add(rbox(0.68, 0.09, 1.35, 0.03), w, 0, 0.3, 0.35); b.add(rbox(0.68, 0.09, 0.72, 0.03), w, 0, 0.5, -0.6, 0, 0.62); b.add(rbox(0.72, 0.05, 1.5, 0.01), o, 0, 0.22, 0.3); for (const x of [-0.3, 0.3]) for (const q of [-0.35, 0.95]) b.add(box(0.05, 0.26, 0.05), o, x, 0.09, q); b.add(rbox(0.5, 0.1, 0.26, 0.04), C(0x3b86a8, 0.9), 0, 0.68, -0.76, 0, 0.62); });
  // parasols: pool + plaza cafe
  const para = (x, z, c) => { b.add(cyl(0.025, 0.025, 2.5, 12), C(0x8a6a4a, 0.6), x, 1.15, z); const cc = C(c, 0.85, 0, { side: THREE.DoubleSide }); b.add(new THREE.ConeGeometry(1.45, 0.55, 8, 1, true), cc, x, 2.35, z); b.add(ball(0.04), C(0x8a6a4a, 0.6), x, 2.65, z); b.add(cyl(0.3, 0.32, 0.08, 24), C(0x777b80, 0.8), x, -0.04, z); };
  para(12.4, 20.4, 0xf4efe4); cafe.forEach(([x, z], k) => para(x, z, k % 2 ? 0xd9694a : 0xf4efe4));
  }
  // mail box
  for (const [a, z] of PLOTS) { const s = z < 0 ? -4.1 : 39.4; b.add(box(0.09, 1.05, 0.09), C(0xf4f1ea, 0.6), a + 1.75, 0.38, s); b.add(rbox(0.24, 0.26, 0.42, 0.06), C(0x2f5d7c, 0.4, 0.3), a + 1.75, 1.0, s); b.add(box(0.02, 0.16, 0.05), C(0xd64545, 0.5), a + 1.88, 1.12, s + 0.05); }
  b.build(g);
  const add = (o, x, y, z) => { o.position.set(x, y, z); g.add(o); };
  if (PARK) { add(water(2.5, 0, true, 0x3f97a6), 0, 0.4, 0); add(water(1.05, 0, true, 0x4fa3b0), 0, 1.27, 0); add(water(4.0, 8.4, false, 0x2fa3bd), 14.9, 0.022, 22.1);
  const n = lite ? 300 : 1500, P = new Float32Array(n * 3), D = new Float32Array(n * 3), r = rnd(3); for (let i = 0; i < n; i++) { D[i * 3] = r() * 6.283; D[i * 3 + 1] = r(); D[i * 3 + 2] = r() < 0.45 ? 0 : 1; }
    const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.BufferAttribute(P, 3)); q.setAttribute('d', new THREE.BufferAttribute(D, 3)); q.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.4, 0), 4);
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uT: wind, uS: { value: 1 } }, vertexShader: `attribute vec3 d;uniform float uT,uS;varying float a;void main(){float t=fract(uT*.62+d.y);float jit=fract(d.x*7.3);vec3 p; if(d.z<.5){float v=3.0,tt=t*.95;p=vec3(cos(d.x),0.,sin(d.x))*tt*(.42+.16*jit)+vec3(0.,2.1+v*tt-4.9*tt*tt*1.05,0.);}else{float ang=floor(d.x/6.283*14.)/14.*6.283+(jit-.5)*.06;float tt=t*.6;p=vec3(cos(ang),0.,sin(ang))*(1.17+tt*1.05)+vec3(0.,1.3+.25*tt-4.9*tt*tt*.62,0.);} a=(1.-t*.5);vec4 mv=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;gl_PointSize=uS*(26.+20.*jit)/-mv.z;}`, fragmentShader: `varying float a;void main(){float r=length(gl_PointCoord-.5);if(r>.5)discard;gl_FragColor=vec4(vec3(.86,.95,1.),a*.5*(1.-r*2.));}` });
    const p = new THREE.Points(q, m); p.position.y = -0.09; g.add(p); }

  // ---- trees
  const kinds = [treeKind('Ash Medium', 21, 8.6, 0xb9cf8e), treeKind('Oak Medium', 7, 9.4, 0xa6c07c), treeKind('Aspen Medium', 12, 9.8, 0xcfd992), treeKind('Ash Small', 5, 5.6, 0xc4d88f), treeKind('Pine Medium', 3, 12, 0x9fb79a), treeKind('Oak Small', 31, 6.2, 0xb2ca80), treeKind('Oak Small', 44, 6.4, 0x9dbb74, 1.9), treeKind('Ash Small', 15, 6.0, 0xb4cc84, 1.9)];
  console.info('tree triangles', kinds.map((k) => k.tris).join());
  const near = [[-29, 12.5, 0], [-27.5, 29.5, 1], [-52.8, 14, 2], [-53.5, 28, 0], [-12.6, 31, 3], [-13, 12.6, 1], [27.3, 13, 2], [53, 13.4, 1], [27, 30.5, 0], [53.6, 30, 3], [-28.5, -9, 1], [-52.5, -9, 0], [-12.8, -9.4, 2], [12.7, -9.2, 3], [28, -9.6, 0], [53, -10, 1], [-27.5, -28, 4], [-53, -30, 1], [-13, -31, 0], [13.2, -31, 4], [27.6, -31, 1], [54, -30, 2], [-34, -37, 1], [-46, -38, 4], [-5, -37, 1], [6, -38, 0], [34, -37.5, 4], [47, -38, 1], [-61, 8.5, 5], [61, 8.5, 5], [-61, -8.5, 1], [61, -8.5, 0], [-9.4, -11.3, 5], [9.4, -11.3, 5], [-64, 34, 0], [64, 34, 1], [-65, 18, 4], [66, 20, 4]];
  for (let q = near.length; q--;) { const [x, z] = near[q]; if (!PARK && z > -8 && z < 38 && Math.abs(x) < 20 || x > -33 && x < 17 && z > -20 && z < 36 || Math.abs(x - 1.5) < 17 && z < -30 && z > -36) near.splice(q, 1); }   // keep the view to the building open
  const street = []; for (let x = -114; x <= 114; x += 14) if (Math.abs(x) > 32) { street.push([x + 3, 55.6, Math.abs(x / 14 | 0) % 4 === 1 ? 2 : (x / 14 | 0) % 2 ? 1 : 0]); }
  const byK = kinds.map(() => []); for (const [x, z, k] of [...near, ...street]) byK[k].push(mtx(x, -0.2, z, R() * 6.3, 0, 0, 0.86 + R() * 0.3));
  byK.forEach((l, k) => { if (l.length) { inst(...kinds[k].bark, l, g); inst(...kinds[k].leaf, l, g, true, (c, r) => c.setHSL(0.24 + r() * 0.06, 0.12, 0.82 + r() * 0.16)); } });
  const far = kinds.map(() => []); const nf = lite ? 90 : 460; for (let i = 0, c = 0; i < 20000 && c < nf; i++) { const a = R() * 6.283, d = 74 + Math.pow(R(), 1.25) * 200, x = Math.cos(a) * d * 1.12, z = Math.sin(a) * d; if (Math.abs(z - 47) < 12 || (Math.abs(x) < 70 && z > -44 && z < 60) || (z > 58 && Math.abs(x) < 90 && z < 130)) continue; const k = [6, 7, 6, 7, 6, 7][R() * 6 | 0]; far[k].push(mtx(x, hill(x, z) - 0.4, z, R() * 6.3, 0, 0, 1.25 + R() * 0.9)); c++; }
  far.forEach((l, k) => { if (l.length) { inst(...kinds[k].bark, l, g, false); inst(...kinds[k].leaf, l, g, false, (c, r) => c.setHSL(0.24 + r() * 0.07, 0.14, 0.68 + r() * 0.24)); } });

  // ---- city behind the park: plain office blocks in the haze
  if (PARK) { const face = (seed, base) => { const c = document.createElement('canvas'); c.width = c.height = 256; const q = c.getContext('2d'), r = rnd(seed); q.fillStyle = base; q.fillRect(0, 0, 256, 256); for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const l = 52 + r() * 18; q.fillStyle = `hsl(${200 + r() * 14},${18 + r() * 16}%,${l}%)`; q.fillRect(x * 32 + 3, y * 32 + 7, 26, 21); q.fillStyle = 'rgba(255,255,255,.12)'; q.fillRect(x * 32 + 3, y * 32 + 7, 26, 5); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / 24, 1 / 27); t.anisotropy = 8; return t; };
    const ms = [['#cfccc6', 3], ['#b3bcc5', 8], ['#cdbcae', 14], ['#dfe2e4', 20]].map(([c, k]) => new THREE.MeshStandardMaterial({ map: face(k, c), roughness: 0.42, metalness: 0.15 })), top = C(0x9aa0a4, 0.9), q = new Batch(), r = rnd(31); city = ms;
    const list = [[-150, -70], [-118, -112], [-84, -128], [-52, -118], [-24, -146], [6, -122], [34, -140], [62, -116], [92, -132], [124, -104], [152, -72], [-70, -176], [-8, -186], [48, -184], [104, -176], [-168, -20], [170, -18]]; list.forEach(([x, z], k) => { const w = 18 + r() * 14, d = 16 + r() * 10, h = 24 + r() * 34 + (k > 10 ? 22 : 0), a = (r() - 0.5) * 0.3; q.add(new THREE.BoxGeometry(w, h, d), ms[k % 4], x, h / 2 - 1, z, a); q.add(new THREE.BoxGeometry(w + 0.6, 0.9, d + 0.6), top, x, h - 0.8, z, a); q.add(new THREE.BoxGeometry(w * 0.35, 3.4, d * 0.4), top, x + w * 0.15, h + 1, z, a); }); q.build(g, { cast: false }); }

  // ---- hedges
  const lt = leafTexture(), hm = swayMat(new THREE.MeshStandardMaterial({ map: lt, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.7, color: 0xd6e2b6 }), '.006'), core = C(0x24331a, 1);
  const hedge = [], hed = (x0, z0, x1, z1) => { const L = Math.hypot(x1 - x0, z1 - z0), n = Math.round(L), a = Math.atan2(-(z1 - z0), x1 - x0); for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; hedge.push(mtx(x0 + (x1 - x0) * t, -0.16, z0 + (z1 - z0) * t, a + (i % 2) * Math.PI, 0, 0, [L / n, 1, 1])); } };
  for (const [a, z] of PLOTS) { const f = z < 0 ? -4.6 : 38.9, bk = z < 0 ? -35 : 5.2, l = a - 17.6, r = a + 17.6; hed(l, f, a - 2.4, f); hed(a + 2.4, f, r, f); hed(l, bk, l, f); hed(r, bk, r, f); if (z < 0) hed(l, bk, r, bk); else { const gap = a === 0 ? 11.5 : 0; if (gap) { hed(l, bk, -gap, bk); hed(gap, bk, r, bk); } else hed(l, bk, r, bk); } }
  inst(leafBlock(1.04, 0.86, 0.5, lite ? 26 : 230, 2), hm, hedge, g); inst(new THREE.BoxGeometry(1.0, 0.84, 0.44).translate(0, 0.42, 0), core, hedge, g);
  // clipped ball shrubs beside each door and round the plaza
  const bg = leafBlock(1, 1, 1, lite ? 160 : 520, 8), BP = bg.attributes.position, BN = bg.attributes.normal, r3 = rnd(5), v = new THREE.Vector3(); for (let i = 0; i < BP.count; i += 6) { const y = r3() * 1.7 - 0.7, a = r3() * 6.283, q = Math.sqrt(Math.max(0, 1 - y * y)); v.set(Math.cos(a) * q, y, Math.sin(a) * q); const cx = (BP.getX(i) + BP.getX(i + 2)) / 2, cy = (BP.getY(i) + BP.getY(i + 2)) / 2, cz = (BP.getZ(i) + BP.getZ(i + 2)) / 2; for (let k = 0; k < 6; k++) { BP.setXYZ(i + k, BP.getX(i + k) - cx + v.x * 0.5, BP.getY(i + k) - cy + v.y * 0.5, BP.getZ(i + k) - cz + v.z * 0.5); BN.setXYZ(i + k, v.x, v.y, v.z); } } bg.computeBoundingSphere();
  const balls = []; for (const [a, z] of PLOTS) for (const [x, q, s] of [[-3.2, 8.0, 1], [3.2, 8.0, 1], [0.4 - HW, 8.0, 1.15], [HW - 0.4, 8.0, 1.15], [-HW - 1.6, 5.5, 0.9], [HW + SIDE + 0.4, 5.5, 0.9], [-HW - 1.6, -2, 1.1], [HW + SIDE + 0.4, -2, 1.1]].filter((q) => Math.abs(q[0]) < 17)) balls.push(mtx(a + x, 0.2 * s, z + q, R() * 6, 0, 0, s)); if (PARK) for (let k = 0; k < 12; k++) { const a = (k / 12) * 6.283 + 0.26; if (Math.abs(Math.sin(a)) > 0.45 && Math.abs(Math.cos(a)) > 0.2) balls.push(mtx(Math.cos(a) * 11, 0.18, Math.sin(a) * 11, k, 0, 0, 0.95)); }
  inst(bg, hm, balls, g); inst(new THREE.SphereGeometry(0.46, 20, 14), core, balls, g);

  // ---- grass blades in cells, drawn only near the camera
  const cells = [];
  if (!lite) {
    const n = 7, pos = [], nor = [], uv2 = [], r = rnd(12); for (let k = 0; k < n; k++) { const a = r() * 6.3, x = (r() - 0.5) * 0.2, z = (r() - 0.5) * 0.2, h = 0.075 + r() * 0.075, w = 0.0065, lx = Math.cos(a) * 0.05 * r(), lz = Math.sin(a) * 0.05 * r(), cx = Math.cos(a + 1.57) * w, cz = Math.sin(a + 1.57) * w; const p = [[x - cx, 0, z - cz, 0], [x + cx, 0, z + cz, 0], [x + lx * 0.4 + cx * 0.7, h * 0.6, z + lz * 0.4 + cz * 0.7, 0.6], [x + lx * 0.4 - cx * 0.7, h * 0.6, z + lz * 0.4 - cz * 0.7, 0.6], [x + lx, h, z + lz, 1]]; for (const i of [0, 1, 2, 0, 2, 3, 3, 2, 4]) { pos.push(p[i][0], p[i][1], p[i][2]); nor.push(0, 1, 0); uv2.push(0.5, p[i][3]); } }
    const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); bg.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); bg.setAttribute('uv', new THREE.Float32BufferAttribute(uv2, 2));
    const m = new THREE.MeshStandardMaterial({ color: 0xffffff, side: THREE.DoubleSide, roughness: 0.75, envMapIntensity: 0.8 }); swayMat(m, '.012*uv.y*uv.y', 1.9); const ob = m.onBeforeCompile;
    m.onBeforeCompile = (s) => { ob(s); s.vertexShader = 'varying float vH;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvH=uv.y;').replace('uniform float uT;', 'uniform float uT;\n').replace('float sw =', 'float fd=1.-smoothstep(26.,40.,distance(cameraPosition,wp)); transformed.y*=fd; float sw ='); s.fragmentShader = 'varying float vH;\n' + s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb*=mix(vec3(.10,.17,.03),vec3(.33,.47,.12),vH);'); };
    m.customProgramCacheKey = () => 'grass';
    const S = 9, per = S * S * 42; for (let cx = -63; cx < 63; cx += S) for (let cz = -36; cz < 40; cz += S) { const l = []; for (let i = 0; i < per; i++) { const x = cx + R() * S, z = cz + R() * S; if (!paved(x, z, 0.02) && z < 39.9) l.push(mtx(x, -0.17, z, R() * 6.3, 0, 0, 0.8 + R() * 0.7)); } if (l.length > 40) { const o = inst(bg, m, l, g, false, (c, r) => c.setHSL(0.2 + r() * 0.09, 0.25, 0.72 + r() * 0.28)); o.visible = false; cells.push([o, cx + S / 2, cz + S / 2]); } }
  }
  up.push((cam) => { for (const [o, x, z] of cells) o.visible = Math.hypot(cam.x - x, cam.y, cam.z - z) < 46; });

  // ---- scanned plants and street furniture (Poly Haven, CC0)
  const put = async (id, list, f, cast = true) => { if (!list.length) return; try { scatter(await parts(id, f), list, g, cast); } catch (e) { console.warn('model', id, e.message); } };
  const beds = [[], [], [], []]; const bed = (x0, x1, z, k) => { for (let x = x0; x < x1; x += 0.3) for (const o of [0, 0.34]) beds[(k + (R() < 0.3 ? 1 : 0)) % 4].push(mtx(x + R() * 0.15, -0.16, z + o + R() * 0.12, R() * 6.3, 0, 0, 1.25 + R() * 0.7)); };
  PLOTS.forEach(([a, z], i) => { bed(a - HW + 1, a - 3.8, z + 7.65, i); bed(a + 3.8, a + HW - 1, z + 7.65, i + 1); }); if (PARK) for (let k = 0; k < 90; k++) { const a = (k / 90) * 6.283; if (Math.abs(Math.sin(a)) > 0.42 && Math.abs(Math.cos(a)) > 0.16) for (const d of [10.25, 10.6]) beds[k % 4].push(mtx(Math.cos(a) * d, -0.16, Math.sin(a) * d, R() * 6, 0, 0, 1.3 + R() * 0.6)); }
  { const r = rnd(21), lf = leafBlock(0.34, 0.2, 0.34, lite ? 6 : 30, 14), pos = [], nor = [], uv = []; const q = new THREE.Quaternion(), a = new THREE.Vector3(), n = new THREE.Vector3(), zz = new THREE.Vector3(0, 0, 1);
    for (let k = 0; k < 11; k++) { const x = (r() - 0.5) * 0.36, z = (r() - 0.5) * 0.36, y = 0.2 + r() * 0.13, s = 0.034 + r() * 0.016; n.set(x * 2.2, 1, z * 2.2 + 0.35).normalize(); q.setFromUnitVectors(zz, n); for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { a.set(i * s, j * s, 0).applyQuaternion(q); pos.push(x + a.x, y + a.y, z + a.z); nor.push(n.x, n.y, n.z); uv.push((i + 1) / 2, (j + 1) / 2); } }
    const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); pg.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); pg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); x.translate(64, 64); for (let k = 0; k < 7; k++) { x.save(); x.rotate((k / 7) * 6.283); const gr = x.createLinearGradient(0, 0, 0, -60); gr.addColorStop(0, '#b9b0a4'); gr.addColorStop(0.5, '#ffffff'); x.fillStyle = gr; x.beginPath(); x.ellipse(0, -34, 17, 27, 0, 0, 6.3); x.fill(); x.restore(); } x.fillStyle = '#f2b52c'; x.beginPath(); x.arc(0, 0, 12, 0, 6.3); x.fill();
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const pm = swayMat(new THREE.MeshStandardMaterial({ map: t, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.7 }), '.008', 1.7);
    const pal = [[0xf7f3ee, 0xe86a92, 0xf3b7cb], [0xf4c23a, 0xf08a2e, 0xfff0b8], [0x8d6fd1, 0xc7b2f2, 0xf3eefc], [0xdc3f3a, 0xf6efe6, 0xf0788a]]; const all = beds.flat(); inst(lf, hm, all, g, false); const fm = new THREE.InstancedMesh(pg, pm, all.length); let i = 0; const cc = new THREE.Color(); beds.forEach((l, k) => l.forEach((m) => { fm.setMatrixAt(i, m); fm.setColorAt(i++, cc.setHex(pal[k][r() * 3 | 0])); })); fm.receiveShadow = true; fm.computeBoundingSphere(); g.add(fm);
    b.build(g); }
  [[-25, 49.35, 0, 0xb3262b], [16, 49.35, 0, 0xe9ebee], [30.5, 44.35, 1, 0x2d5f96], [-11, 44.35, 1, 0x39424c]].forEach(([x, z, f, c]) => { const o = car(c); o.position.set(x, -0.14, z); o.rotation.y = f ? Math.PI : 0; g.add(o); });
  const lamps = [], W6 = PARK ? [-56, -30, -14, 14, 30, 56] : []; for (const x of W6) lamps.push(mtx(x, -0.12, 3.7, 0)); for (const x of [-60, -30, 0, 30, 60]) lamps.push(mtx(x + 8, -0.1, 41.9, 0)); for (const x of W6) pools.push([x, -0.07, 3.2, 9, 8]); for (const x of [-60, -30, 0, 30, 60]) pools.push([x + 8, -0.06, 42.6, 9, 8]); pools.push([1.5, 0.03, -12.4, 13, 7]);
  const bench = []; if (PARK) for (let k = 0; k < 4; k++) { const a = Math.PI / 4 + (k * Math.PI) / 2; bench.push(mtx(Math.cos(a) * 5.1, -0.085, Math.sin(a) * 5.1, -a - Math.PI / 2 + Math.PI, 0, 0, 1.15)); } for (const x of PARK ? [-46, -34, -24, 24, 34, 46] : []) bench.push(mtx(x, -0.1, -2.5, 0, 0, 0, 1.1));
  await Promise.all([
    put('street_lamp_01', lamps), put('painted_wooden_bench', bench), put('outdoor_table_chair_set_01', cafe.map(([x, z], k) => mtx(x, -0.085, z, k * 1.3))), put('CoffeeCart_01', PARK ? [mtx(0, -0.085, -7.4, 0)] : []),
    put('metal_trash_can', (PARK ? [[4.2, -5.6], [-31.6, 2.6], [31.6, 2.6]] : [[2.2, 39.2]]).map(([x, z]) => mtx(x, -0.09, z))),
  ]);
  return { g, city, pools, shine: [[HEAD(), 9], [TAIL(), 6]], update: (cam) => up.forEach((f) => f(cam)), hill, kind: PARK ? 'park' : 'lawn' };
}
