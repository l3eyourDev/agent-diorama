// Ways to walk on one floor. The floor is a grid of 20 cm cells; furniture and walls block cells.
// All points are [x, z] in metres from the middle of the floor.
const S = 0.2, R = 0.24;                             // cell size, half the width of a person
export class Nav {
  // blocks: [{x, z, hw, hd, ry, round}] standing on the floor
  constructor(w, d, blocks) {
    this.w = w; this.d = d; const nx = this.nx = Math.round(w / S), nz = this.nz = Math.round(d / S); this.c = new Uint8Array(nx * nz);   // 0 free, 1 close to something, 2 blocked
    const e = R + 0.2;
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const x = this.X(i), z = this.Z(j); if (Math.abs(x) > w / 2 - e || Math.abs(z) > d / 2 - e) this.c[j * nx + i] = 2; }
    for (const b of blocks) {
      const r = Math.hypot(b.hw, b.hd) + R + 0.3, s = Math.sin(b.ry), k = Math.cos(b.ry), [i0, j0] = this.cell(b.x - r, b.z - r), [i1, j1] = this.cell(b.x + r, b.z + r);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const dx = this.X(i) - b.x, dz = this.Z(j) - b.z, u = Math.abs(dx * k - dz * s), v = Math.abs(dx * s + dz * k);
        const g = b.round ? Math.hypot(u, v) - b.hw : Math.hypot(Math.max(0, u - b.hw), Math.max(0, v - b.hd)), q = j * nx + i; if (g < R) this.c[q] = 2; else if (g < R + 0.25 && !this.c[q]) this.c[q] = 1;
      }
    }
  }
  X(i) { return (i + 0.5) * S - this.w / 2; } Z(j) { return (j + 0.5) * S - this.d / 2; }
  cell(x, z) { return [Math.max(0, Math.min(this.nx - 1, Math.floor((x + this.w / 2) / S))), Math.max(0, Math.min(this.nz - 1, Math.floor((z + this.d / 2) / S)))]; }
  free(x, z) { const [i, j] = this.cell(x, z); return this.c[j * this.nx + i] < 2; }
  // the free cell nearest to a point
  near(x, z) {
    const [i, j] = this.cell(x, z); if (this.c[j * this.nx + i] < 2) return [i, j]; let best = null, bd = 1e9;
    for (let r = 1; r < 14 && !(best && r * S > bd + S); r++) for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) { if (Math.max(Math.abs(a), Math.abs(b)) !== r) continue; const p = i + a, q = j + b; if (p < 0 || q < 0 || p >= this.nx || q >= this.nz || this.c[q * this.nx + p] > 1) continue; const g = Math.hypot(this.X(p) - x, this.Z(q) - z); if (g < bd) { bd = g; best = [p, q]; } }
    return best;
  }
  clear(a, b) {                                      // can a person walk straight from a to b
    const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.08); for (let k = 1; k < n; k++) if (!this.free(a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n)) return false; return true;
  }
  path(from, to) {
    const A = this.near(...from), B = this.near(...to); if (!A || !B) return [from, to];
    const { nx, nz, c } = this, N = nx * nz, g = new Float32Array(N).fill(1e9), p = new Int32Array(N).fill(-1), done = new Uint8Array(N), s = A[1] * nx + A[0], t = B[1] * nx + B[0], heap = [[0, s]]; g[s] = 0;
    const pop = () => { const top = heap[0], x = heap.pop(); if (heap.length) { heap[0] = x; let i = 0; for (;;) { let m = i; const l = 2 * i + 1, r = l + 1; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[i], heap[m]] = [heap[m], heap[i]]; i = m; } } return top[1]; };
    const push = (f, k) => { heap.push([f, k]); let i = heap.length - 1; while (i > 0) { const q = (i - 1) >> 1; if (heap[q][0] <= heap[i][0]) break; [heap[i], heap[q]] = [heap[q], heap[i]]; i = q; } };
    while (heap.length) {
      const k = pop(); if (k === t) break; if (done[k]) continue; done[k] = 1; const i = k % nx, j = (k / nx) | 0;
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { if (!a && !b) continue; const x = i + a, z = j + b; if (x < 0 || z < 0 || x >= nx || z >= nz) continue; const q = z * nx + x; if (c[q] > 1 || done[q] || (a && b && (c[j * nx + x] > 1 || c[z * nx + i] > 1))) continue; const w = g[k] + (a && b ? 1.414 : 1) * (c[q] ? 1.9 : 1); if (w < g[q]) { g[q] = w; p[q] = k; push(w + Math.hypot(x - B[0], z - B[1]), q); } }
    }
    if (p[t] < 0 && t !== s) return null;
    const cells = []; for (let k = t; k >= 0; k = p[k]) cells.push([this.X(k % nx), this.Z((k / nx) | 0)]); cells.reverse();
    const out = [from]; let i = 0; if (Math.hypot(cells[0][0] - from[0], cells[0][1] - from[1]) > 0.15) out.push(cells[0]);
    while (i < cells.length - 1) { let j = Math.min(cells.length - 1, i + 60); while (j > i + 1 && !this.clear(cells[i], cells[j])) j--; out.push(cells[j]); i = j; }
    if (Math.hypot(out[out.length - 1][0] - to[0], out[out.length - 1][1] - to[1]) > 0.12) out.push(to); else if (out.length > 1) out[out.length - 1] = to; else out.push(to);
    return out;
  }
  // where a visitor stands next to somebody at x, z who looks towards ry
  beside(x, z, ry, from) {
    let best = null, bs = 1e9; const a = this.near(...from); if (!a) return from; const src = [this.X(a[0]), this.Z(a[1])];
    for (const r of [0.95, 1.2, 1.5]) for (let k = 0; k < 16; k++) { const y = (k / 16) * Math.PI * 2, px = x + Math.sin(y) * r, pz = z + Math.cos(y) * r; if (!this.free(px, pz)) continue; let d = Math.abs(y - ry) % (Math.PI * 2); if (d > Math.PI) d = Math.PI * 2 - d; const s = r * 2 + Math.abs(d - 1.35) * 0.9 + Math.hypot(px - src[0], pz - src[1]) * 0.12; if (s < bs) { bs = s; best = [px, pz]; } }
    if (best) return best; const n = this.near(x, z); return n ? [this.X(n[0]), this.Z(n[1])] : from;
  }
  // free places to stand, far from everything in list
  spots(n, list) {
    const out = [], ok = (x, z) => [...list, ...out].every((p) => Math.hypot(p.x - x, p.z - z) > 0.95);
    for (const edge of [1, 0]) for (let j = 4; j < this.nz - 3 && out.length < n; j += 3) for (let i = 4; i < this.nx - 3 && out.length < n; i += 3) { if (this.c[j * this.nx + i] !== edge) continue; const x = this.X(i), z = this.Z(j); if (ok(x, z)) out.push({ x, z }); }
    return out;
  }
}
// round the corners and measure the length
export function curve(pts, rad = 0.42) {
  const o = [pts[0]]; for (let i = 1; i < pts.length - 1; i++) { const p = pts[i - 1], q = pts[i], s = pts[i + 1], l = Math.hypot(q[0] - p[0], q[1] - p[1]), m = Math.hypot(s[0] - q[0], s[1] - q[1]), k = Math.min(rad, l * 0.48, m * 0.48); if (k < 0.03) { o.push(q); continue; } const a = [q[0] + ((p[0] - q[0]) * k) / l, q[1] + ((p[1] - q[1]) * k) / l], b = [q[0] + ((s[0] - q[0]) * k) / m, q[1] + ((s[1] - q[1]) * k) / m]; for (let t = 0; t <= 6; t++) { const u = t / 6, v = 1 - u; o.push([v * v * a[0] + 2 * u * v * q[0] + u * u * b[0], v * v * a[1] + 2 * u * v * q[1] + u * u * b[1]]); } }
  if (pts.length > 1) o.push(pts[pts.length - 1]); const L = [0]; for (let i = 1; i < o.length; i++) L.push(L[i - 1] + Math.hypot(o[i][0] - o[i - 1][0], o[i][1] - o[i - 1][1])); return { o, L, len: L[L.length - 1] };
}
export function at(c, s) { let i = 1; while (i < c.L.length - 1 && c.L[i] < s) i++; const l = c.L[i] - c.L[i - 1] || 1, k = Math.min(1, Math.max(0, (s - c.L[i - 1]) / l)), a = c.o[i - 1], b = c.o[i] || a; return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, Math.atan2(b[0] - a[0], b[1] - a[1])]; }
