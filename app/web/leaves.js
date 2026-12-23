// Leaf pictures for the trees, drawn here: one twig with many leaves, stem at the bottom, clear background.
import * as THREE from 'three';
import { rnd } from './kit.js';

const SHAPE = {    // l, w = leaf length and width, n = side twigs, k = leaves on a twig, hue
  Ash: { l: 0.085, w: 0.36, n: 9, k: 9, h: 92 }, Oak: { l: 0.13, w: 0.62, n: 8, k: 5, h: 88, lobes: 4 }, Aspen: { l: 0.085, w: 0.86, n: 9, k: 6, h: 74 }, Pine: { needles: 1, n: 11, h: 100 },
};
const made = new Map();

export function sprig(kind, S) {
  const key = kind + S; if (made.has(key)) return made.get(key);
  const o = SHAPE[kind] || SHAPE.Ash, r = rnd(kind.length * 31 + 5), c = document.createElement('canvas'), g = c.getContext('2d'); c.width = c.height = S; g.scale(S, S); g.lineCap = 'round';
  const line = (x0, y0, x1, y1, w, col) => { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); };
  const leaf = (x, y, a, size) => {
    const l = o.l * size, w = l * o.w * 0.5, light = 30 + r() * 20; g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = `hsl(${o.h - 8 + r() * 18} ${42 + r() * 16}% ${light}%)`; g.beginPath(); g.moveTo(0, 0);
    const side = (s) => { const N = 14; for (let i = 1; i <= N; i++) { const t = s > 0 ? i / N : 1 - i / N, f = Math.sin(Math.PI * t ** 0.8) ** 0.75 * (o.lobes ? 0.72 + 0.34 * Math.cos(t * o.lobes * Math.PI * 2) : 1); g.lineTo(t * l, s * w * f); } };
    side(1); side(-1); g.closePath(); g.fill(); g.strokeStyle = `hsl(${o.h} 35% ${light + 14}% / .7)`; g.lineWidth = 0.0022; g.beginPath(); g.moveTo(0, 0); g.lineTo(l * 0.92, 0); g.stroke(); g.restore();
  };
  const needles = (x0, y0, x1, y1) => { const n = 90, dx = x1 - x0, dy = y1 - y0, a = Math.atan2(dy, dx); for (let i = 0; i < n; i++) { const t = r(), s = i % 2 ? 1 : -1, b = a + s * (0.45 + r() * 0.5), l = 0.045 + r() * 0.03; line(x0 + dx * t, y0 + dy * t, x0 + dx * t + Math.cos(b) * l, y0 + dy * t + Math.sin(b) * l, 0.0048, `hsl(${o.h + r() * 20} ${30 + r() * 16}% ${22 + r() * 20}%)`); } };
  const wood = 'hsl(32 28% 26%)', top = 0.07; line(0.5, 1, 0.5, top + 0.05, 0.013, wood);
  for (let i = 0; i < o.n; i++) {
    const t = i / (o.n - 1), y = 0.86 - t * (0.86 - top - 0.06), s = i % 2 ? 1 : -1, len = (0.4 - 0.24 * t) * (0.85 + r() * 0.25), a = -Math.PI / 2 + s * (1.02 - 0.4 * t + r() * 0.15), x1 = 0.5 + Math.cos(a) * len, y1 = y + Math.sin(a) * len;
    line(0.5, y, x1, y1, 0.007, wood); if (o.needles) { needles(0.5, y, x1, y1); continue; }
    for (let k = 0; k < o.k; k++) { const u = 0.25 + (0.75 * k) / (o.k - 1), q = k === o.k - 1 ? 0 : (k % 2 ? 1 : -1) * (0.75 + r() * 0.35); leaf(0.5 + (x1 - 0.5) * u, y + (y1 - y) * u, a + q, 0.8 + r() * 0.45); }
  }
  if (o.needles) needles(0.5, 0.9, 0.5, top + 0.04); else for (let k = 0; k < 5; k++) leaf(0.5, top + 0.06 + k * 0.03, -Math.PI / 2 + (k ? (k % 2 ? 1 : -1) * 0.7 : 0), 1.1);
  // same green behind the clear parts, so that small mip levels get no dark edge
  const d = g.getImageData(0, 0, S, S), p = d.data, base = new THREE.Color().setHSL(o.h / 360, 0.45, 0.36, THREE.LinearSRGBColorSpace); for (let i = 0; i < p.length; i += 4) if (!p[i + 3]) { p[i] = base.r * 255; p[i + 1] = base.g * 255; p[i + 2] = base.b * 255; }
  const t = new THREE.DataTexture(new Uint8Array(p.buffer), S, S); t.flipY = false; const row = S * 4, f = t.image.data.slice(); for (let y = 0; y < S; y++) f.set(t.image.data.subarray(y * row, (y + 1) * row), (S - 1 - y) * row); t.image.data = f;
  t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.needsUpdate = true; made.set(key, t); return t;
}
