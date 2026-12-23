// Makes the sample furniture pack in examples/sample-pack. All shapes are made here, so the pack is free to use (CC0).
// Run: node tools/make-sample-pack.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const out = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'examples', 'sample-pack');

// One surface of revolution: a list of [radius, height] points turned around the up axis.
function lathe(profile, seg = 32) {
  const p = [], n = [], ix = [];
  for (let k = 0; k < profile.length - 1; k++) {
    const [r0, y0] = profile[k], [r1, y1] = profile[k + 1], l = Math.hypot(r1 - r0, y1 - y0) || 1, nr = (y1 - y0) / l, ny = (r0 - r1) / l, at = p.length / 3;
    for (let s = 0; s <= seg; s++) { const a = (s / seg) * Math.PI * 2, c = Math.cos(a), z = Math.sin(a); p.push(r0 * c, y0, r0 * z, r1 * c, y1, r1 * z); n.push(nr * c, ny, nr * z, nr * c, ny, nr * z); }
    for (let s = 0; s < seg; s++) { const i = at + s * 2; ix.push(i, i + 1, i + 2, i + 2, i + 1, i + 3); }
  }
  return { p, n, ix };
}
function box(w, h, d, x = 0, y = 0, z = 0) {
  const p = [], n = [], ix = [];
  for (const [a, s] of [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1], [2, -1]]) {
    const u = (a + 1) % 3, v = (a + 2) % 3, at = p.length / 3, half = [w / 2, h / 2, d / 2], mid = [x, y, z];
    for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const q = [0, 0, 0], m = [0, 0, 0]; q[a] = s * half[a]; q[u] = i * half[u]; q[v] = j * half[v]; m[a] = s; p.push(q[0] + mid[0], q[1] + mid[1], q[2] + mid[2]); n.push(...m); }
    ix.push(...(s > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]).map((i) => i + at));
  }
  return { p, n, ix };
}

function glb(parts) {
  const views = [], accessors = [], chunks = [], prims = [], materials = []; let off = 0;
  const put = (arr, target) => { const b = Buffer.from(arr.buffer), pad = (4 - (b.length % 4)) % 4; views.push({ buffer: 0, byteOffset: off, byteLength: b.length, target }); chunks.push(b, Buffer.alloc(pad)); off += b.length + pad; return views.length - 1; };
  for (const { g, color, rough = 0.8, glow } of parts) {
    const min = [0, 1, 2].map((k) => Math.min(...g.p.filter((_, i) => i % 3 === k))), max = [0, 1, 2].map((k) => Math.max(...g.p.filter((_, i) => i % 3 === k))), P = new Float32Array(g.p);
    accessors.push({ bufferView: put(P, 34962), componentType: 5126, count: P.length / 3, type: 'VEC3', min: min.map(Math.fround), max: max.map(Math.fround) }, { bufferView: put(new Float32Array(g.n), 34962), componentType: 5126, count: P.length / 3, type: 'VEC3' }, { bufferView: put(new Uint16Array(g.ix), 34963), componentType: 5123, count: g.ix.length, type: 'SCALAR' });
    materials.push({ pbrMetallicRoughness: { baseColorFactor: [...color, 1], metallicFactor: 0, roughnessFactor: rough }, ...(glow ? { emissiveFactor: glow } : {}) });
    prims.push({ attributes: { POSITION: accessors.length - 3, NORMAL: accessors.length - 2 }, indices: accessors.length - 1, material: materials.length - 1 });
  }
  const js = { asset: { version: '2.0', generator: 'agent-diorama sample' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }], meshes: [{ primitives: prims }], materials, accessors, bufferViews: views, buffers: [{ byteLength: off }] };
  let j = Buffer.from(JSON.stringify(js)); j = Buffer.concat([j, Buffer.alloc((4 - (j.length % 4)) % 4, 32)]);
  const head = Buffer.alloc(20), mid = Buffer.alloc(8); head.write('glTF', 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + j.length + off, 8); head.writeUInt32LE(j.length, 12); head.write('JSON', 16); mid.writeUInt32LE(off, 0); mid.write('BIN\0', 4);
  return Buffer.concat([head, j, mid, ...chunks]);
}

const round = (r, y, h, c) => [[0, y], [r - c, y], [r, y + c], [r, y + h - c], [r - c, y + h], [0, y + h]];
const files = {
  'round-stool.glb': glb([{ g: lathe(round(0.22, 0.36, 0.09, 0.03)), color: [0.62, 0.17, 0.12] }, ...[[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([x, z]) => ({ g: box(0.035, 0.36, 0.035, x * 0.12, 0.18, z * 0.12), color: [0.42, 0.25, 0.13] }))]),
  'paper-lamp.glb': glb([{ g: lathe(round(0.15, 0, 0.03, 0.01)), color: [0.12, 0.12, 0.13], rough: 0.5 }, { g: lathe([[0.012, 0.03], [0.012, 1.1]], 12), color: [0.12, 0.12, 0.13], rough: 0.5 }, { g: lathe([[0, 1.05], [0.16, 1.08], [0.24, 1.2], [0.26, 1.35], [0.24, 1.5], [0.16, 1.62], [0, 1.65]]), color: [0.96, 0.9, 0.78], glow: [0.35, 0.28, 0.17] }]),
  'sunset-picture.glb': glb([{ g: box(0.9, 0.62, 0.03), color: [0.3, 0.19, 0.1] }, { g: box(0.82, 0.27, 0.01, 0, 0.135, 0.016), color: [0.96, 0.52, 0.22] }, { g: box(0.82, 0.27, 0.01, 0, -0.135, 0.016), color: [0.1, 0.2, 0.36] }, { g: box(0.2, 0.1, 0.01, 0.12, 0.05, 0.022), color: [1, 0.85, 0.45] }]),
};
const manifest = {
  format: 'agent-diorama-pack', version: 1, id: 'sample-pack', name: { th: 'แพ็กตัวอย่าง', en: 'Sample pack' }, author: 'Agent Diorama', license: 'CC0-1.0',
  items: [
    { id: 'round-stool', file: 'round-stool.glb', name: { th: 'สตูลกลม', en: 'Round stool' }, category: 'seat', seats: [{ x: 0, z: 0, ry: 0, kind: 'sit' }] },
    { id: 'paper-lamp', file: 'paper-lamp.glb', name: { th: 'โคมกระดาษ', en: 'Paper lamp' }, category: 'light' },
    { id: 'sunset-picture', file: 'sunset-picture.glb', name: { th: 'ภาพพระอาทิตย์ตก', en: 'Sunset picture' }, category: 'wall', wall: true, y: 1.6 },
  ],
};
fs.mkdirSync(out, { recursive: true });
for (const [k, b] of Object.entries(files)) fs.writeFileSync(path.join(out, k), b);
fs.writeFileSync(path.join(out, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
console.log(Object.entries(files).map(([k, b]) => `${k} ${b.length} bytes`).join('\n'));
