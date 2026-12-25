// Who looks after which station. The choice is kept with the places of the map (places.owners); the map file stays as it is.
// A station shows its owner: a nameplate above it, and lit screens while the owner sits or stands there.
// It only shows the agent. It does no work by itself and makes up no progress or results.
import * as THREE from 'three';
import { CAT, scr } from './cat.js';
import { places } from './cfg.js';
import { t, pick } from './i18n.js';
import { h } from './ui.js';
import { place, rectOf, RAD, FY } from './floor.js';
import { spots } from './use.js';

export const isStation = (type) => !!CAT[type]?.job;
export const ownerKey = (floorId, itemId) => `${floorId}__${itemId}`;
// words of the agent's job title and name that fit the station: the most words wins, then the first agent. No word = nobody.
export function suggest(type, agents) {
  const re = CAT[type]?.keys; if (!re) return ''; const all = new RegExp(re.source, 'gi'); let best = '', n = 0;
  for (const m of agents) { const k = (`${m.title || ''} ${m.full || m.short || ''}`.match(all) || []).length; if (k > n) { n = k; best = m.id; } }
  return best;
}
// how: 'set' = the user chose, 'auto' = suggested, '' = nobody (also after the user cleared it)
export function ownerOf(type, key, agents, P = places()) {
  const v = P.owners?.[key];
  if (v === undefined) { const id = suggest(type, agents); return { id, how: id ? 'auto' : '' }; }
  return v && agents.some((m) => m.id === v) ? { id: v, how: 'set' } : { id: '', how: '' };
}
export const stateOf = (m) => (m.wait ? 'ask' : m.trouble ? 'bad' : m.status === 'working' ? 'work' : m.status === 'paused' ? 'pause' : 'idle');
export const stateName = (m) => t({ ask: 'nAsk', bad: 'trouble', work: 'working', pause: 'paused', idle: 'idle' }[stateOf(m)]);

const tex = (w, hh, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = hh; draw(c.getContext('2d')); const x = new THREE.CanvasTexture(c); x.colorSpace = THREE.SRGBColorSpace; return x; };
let mats = null;
const glowMat = (kind) => {
  mats ||= {
    leds: new THREE.MeshBasicMaterial({ toneMapped: false, transparent: true, depthWrite: false, map: tex(64, 256, (g) => { for (let y = 8; y < 250; y += 9) for (let x = 6; x < 58; x += 8) { const r = (x * 31 + y * 17) % 23; if (r < 11) continue; g.fillStyle = r < 19 ? '#35e07a' : r < 21 ? '#ffb13b' : '#4aa8ff'; g.fillRect(x, y, 4, 3); } }) }),
    lamp: new THREE.MeshBasicMaterial({ color: 0xfff6dd, toneMapped: false }),
  };
  return kind === 'code' ? scr('code', 1) : kind === 'dash' ? scr('dash', 2) : mats[kind];
};

export function owners({ B, people, byId, H, at, map, data, focus, dress, labels, open }) {
  const list = new Map(), wrap = h('div', { class: 'plates' }); labels.append(wrap);      // list: key -> one station
  // runs with every new status: who owns what, and which station each agent of floor f goes to
  function assign(f, ids) {
    const floor = map().floors[f], P = places(), agents = data().agents, out = new Map(), seen = new Set(), mine = [];
    for (const item of floor.items) {
      if (!isStation(item.t)) continue; const key = ownerKey(floor.id, item.id), o = ownerOf(item.t, key, agents, P), m = o.id ? agents.find((x) => x.id === o.id) : null; seen.add(key);
      const sig = [item.t, item.x, item.z, item.r].join(); let s = list.get(key); if (s && s.sig !== sig) { drop(s); s = null; }
      if (!s) list.set(key, (s = { key, sig, f, plate: null, shown: '', glow: null, size: null }));
      Object.assign(s, { f, item, floorId: floor.id, id: o.id, how: o.how, m }); if (o.id && ids.has(o.id)) mine.push(s);
    }
    for (const s of [...list.values()]) if (s.f === f && !seen.has(s.key)) drop(s);
    mine.sort((a, b) => (b.how === 'set') - (a.how === 'set'));      // one agent, one station: the one the user gave comes first
    for (const s of mine) { if (out.has(s.id)) continue; const q = spots(B[f].fl).find((x) => x.key === s.item.id); if (!q) continue; out.set(s.id, { ...q, station: s.key, kind: 'station', desk: false, chair: undefined, cup: false, clips: q.clips || (q.sit ? undefined : ['idle_neutral_01', 'idle_look_around_01']), stand: q.at, sig: [q.key, q.x, q.z, q.ry, q.act].join() }); }
    return out;
  }
  function drop(s) { s.plate?.remove(); unlight(s); list.delete(s.key); }
  // ---------- screens and lamps, lit only while the owner is at the station
  const unlight = (s) => { if (!s.glow) return; s.glow.traverse((q) => q.geometry?.dispose()); s.glow.removeFromParent(); s.glow = null; };
  function light(s) {
    const g = new THREE.Group(); g.position.set(s.item.x, FY, s.item.z); g.rotation.y = (s.item.r || 0) * RAD;
    for (const [x, y, z, w, hh, ry = 0, kind] of CAT[s.item.t].glow || []) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, hh), glowMat(kind)), a = ry * RAD; m.position.set(x + Math.sin(a) * 0.002, y, z + Math.cos(a) * 0.002); m.rotation.y = a; g.add(m); }
    B[s.f].fl.g.add(g); s.glow = g;
  }
  const busy = (s) => { const a = s.id && byId.get(s.id); return !!a && a.home?.station === s.key && a.st === 'working' && a.at === s.f && !a.ride && Math.hypot(a.x - a.home.x, a.z - a.home.z) < 0.08; };
  // ---------- nameplates
  function plate(s) {
    const m = s.m, sig = m ? [m.id, m.short, stateOf(m)].join() : 'none'; if (s.plate && s.shown === sig) return s.plate; s.plate?.remove(); s.shown = sig; s.size = null;
    const name = pick(CAT[s.item.t].n), b = h('button', { type: 'button', class: 'plate' + (m ? '' : ' none'), title: name, 'aria-label': `${name}: ${m ? `${m.short}, ${stateName(m)}` : t('stNone')}`, hidden: true, onclick: () => open(s.f, s.item.id) });
    if (m) b.append(H.face(m.id, 'mini'), h('span', { text: m.short }), h('i', { class: 'sd ' + stateOf(m) })); else b.append(h('span', { text: t('stNone') }));
    wrap.append(b); return (s.plate = b);
  }
  const V = new THREE.Vector3();
  // after the labels of the people: a plate that would cover one of them, or another plate, stays away
  function label(put, done) {
    const f = focus(), all = [...list.values()].sort((a, b) => !!b.m - !!a.m);
    for (const s of all) {
      const on = f === s.f && !dress(); if (!on) { if (s.plate && !s.plate.hidden) s.plate.hidden = true; continue; }
      const e = plate(s), r = rectOf(s.item); V.set(at.x + s.item.x, B[f].y + r.h + 0.22, at.z + s.item.z); const q = put(e, V, 0, true); if (!q) continue;
      s.size ||= [e.offsetWidth, e.offsetHeight]; const [w, hh] = s.size, [x, y] = q;
      if (done.some((d) => Math.abs(d.x - x) < (d.w + w) / 2 + 2 && y > d.y - d.h - 2 && y - hh < d.y + 2)) { e.hidden = true; continue; }
      done.push({ x, y, w, h: hh }); e.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-100%)`;
    }
  }
  return {
    assign, label,
    tick() { for (const s of list.values()) { const on = busy(s); if (on && (!s.glow || s.glow.parent !== B[s.f].fl.g)) { unlight(s); light(s); } else if (!on && s.glow) unlight(s); } },
    get: (f, itemId) => [...list.values()].find((s) => s.f === f && s.item.id === itemId),
    busy, all: () => [...list.values()],
    // the station under the mouse on the open floor
    hit(ray) {
      const f = focus(); if (f < 0) return null; let best = null, bd = 1e9; const rr = new THREE.Ray(), inv = new THREE.Matrix4(), bx = new THREE.Box3(), p = new THREE.Vector3();
      for (const s of list.values()) { if (s.f !== f) continue; const r = rectOf(s.item); inv.makeRotationY(r.ry).setPosition(at.x + r.x, B[f].y, at.z + r.z).invert(); rr.copy(ray).applyMatrix4(inv); bx.min.set(-r.hw, 0, -r.hd); bx.max.set(r.hw, r.h, r.hd); if (!rr.intersectBox(bx, p)) continue; const d = rr.origin.distanceTo(p); if (d < bd) { bd = d; best = s; } }
      return best;
    },
    near(f, x, z, max) { let best = null; for (const s of list.values()) { if (s.f !== f) continue; const r = rectOf(s.item), d = Math.hypot(s.item.x - x, s.item.z - z) - Math.max(r.hw, r.hd); if (d < max) { max = d; best = s; } } return best; },
  };
}
