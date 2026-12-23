// Time of day: day, night, or the clock of this PC.
// Night changes values only (no extra real lights), so it costs about the same as day.
import * as THREE from 'three';

const FROM = 6, TO = 18;       // day is 06:00 to 17:59 on the clock of this PC
export const nightNow = (d = new Date()) => d.getHours() < FROM || d.getHours() >= TO;

// [whole building, open floor] where the two views need other values
const LOOK = {
  day: { sun: [0xffe9c8, 5, 5], dir: [0.62, 0.72, 0.52], fill: [0xfff4e6, 0xd8c6ae, 0.35, 0.55], exp: [1.22, 1.08], fog: 0xc4d8ea, env: 1.15, sky: 1.35, lamp: 1.5, ceil: 0.34, sign: 0.25, scr: 0.9, bloom: 0.13 },
  night: { sun: [0xa9c2ff, 0.75, 1.1], dir: [0.5, 0.8, 0.6], fill: [0x8fa9dc, 0x2c3242, 0.3, 0.3], exp: [1.25, 1.15], fog: 0x16233c, env: 0.15, sky: 0.05, lamp: 2.4, ceil: 0.62, sign: 1.0, scr: 1.15, bloom: 0.2, room: 1.15, shell: 0.3 },
};

export function daytime({ ren, scene, sun, dir, fill, bloom, bld, rooms, crew, world, screens, size, changed, light, mode = 'auto' }) {
  const env = scene.environment, rot = scene.environmentRotation, own = new Map(); let night = null, office = null, extra = null, view = 0;

  // light of a lit room, used by the rooms and people at night: warm ceiling lamps, cream walls, wood floor
  function roomLight() {
    const [W, H] = size, px = new Float32Array(W * H * 4);
    for (let y = 0; y < H; y++) { const e = 90 - (y / H) * 180, up = Math.max(0, Math.min(1, (e + 8) / 45)), dn = Math.max(0, Math.min(1, (-e - 4) / 30)); for (let x = 0; x < W; x++) { const i = (y * W + x) * 4, lamp = e > 38 && e < 74 && (x / W * 12) % 1 < 0.3 ? 3.2 : 0, k = 0.62 + 0.5 * up - 0.34 * dn + lamp; px[i] = k; px[i + 1] = k * (0.87 - 0.1 * dn); px[i + 2] = k * (0.7 - 0.16 * dn); px[i + 3] = 1; } }
    const t = new THREE.DataTexture(px, W, H, THREE.RGBAFormat, THREE.FloatType); t.mapping = THREE.EquirectangularReflectionMapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
    const pm = new THREE.PMREMGenerator(ren), out = pm.fromEquirectangular(t).texture; pm.dispose(); t.dispose(); return out;
  }
  const mats = (o, f) => o.traverse((q) => { if (q.isMesh) for (const m of [].concat(q.material)) if (m.isMeshStandardMaterial) f(m); });
  function inside(o, k) { mats(o, (m) => { if (m.transparent && m.opacity < 0.5) return; if (!own.has(m)) own.set(m, m.envMapIntensity); m.envMap = office; m.envMapRotation.copy(rot); m.envMapIntensity = bld.glow.walls.includes(m) ? LOOK.night.room : k; }); }

  // things that only shine at night: windows of the city, street lamps, light on the ground, cars
  function glow() {
    const c = document.createElement('canvas'); c.width = c.height = 256; const q = c.getContext('2d'); q.fillStyle = '#000'; q.fillRect(0, 0, 256, 256); let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if (r() < 0.36) { q.fillStyle = `hsl(${30 + r() * 20},${40 + r() * 40}%,${38 + r() * 34}%)`; q.fillRect(x * 16 + 2, y * 16 + 4, 12, 10); }
    const win = new THREE.CanvasTexture(c); win.colorSpace = THREE.SRGBColorSpace; win.wrapS = win.wrapT = THREE.RepeatWrapping; win.repeat.set(1 / 48, 1 / 54); win.anisotropy = 4;
    const d = document.createElement('canvas'); d.width = d.height = 128; const g = d.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,205,135,.62)'); gr.addColorStop(0.35, 'rgba(255,190,115,.3)'); gr.addColorStop(1, 'rgba(255,180,100,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    const spot = new THREE.CanvasTexture(d); spot.colorSpace = THREE.SRGBColorSpace; const P = world.pools, pool = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: spot, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, polygonOffset: true, polygonOffsetFactor: -4 }), Math.max(1, P.length));
    pool.count = P.length; P.forEach(([x, y, z, w, e], i) => pool.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion(), new THREE.Vector3(w, 1, e)))); pool.renderOrder = 1; pool.computeBoundingSphere(); scene.add(pool);
    const lit = []; mats(world.g, (m) => { if (/street_lamp_01_(glass|bulb)/.test(m.name) && !lit.some((l) => l[0] === m)) lit.push([m, 0xffc983, m.name.endsWith('bulb') ? 6 : 1.3]); }); for (const [m, k] of world.shine) lit.push([m, m.emissive.getHex(), k]);
    return { win, pool, lit: lit.map(([m, h, k]) => ({ m, h, k, h0: m.emissive.getHex(), k0: m.emissiveIntensity })) };
  }

  function paint() {                                 // put the values of this time on the scene
    const L = LOOK[night ? 'night' : 'day'], f = view; sun.color.setHex(L.sun[0]); sun.intensity = L.sun[1 + f]; dir.set(...L.dir).normalize(); fill.color.setHex(L.fill[0]); fill.groundColor.setHex(L.fill[1]); fill.intensity = L.fill[2 + f]; ren.toneMappingExposure = L.exp[f];
    scene.fog.color.setHex(L.fog); scene.environmentIntensity = L.env; scene.backgroundIntensity = L.sky; const g = bld.glow; g.lamp.emissiveIntensity = L.lamp; g.ceil.emissiveIntensity = L.ceil; if (g.sign) g.sign.emissiveIntensity = L.sign; for (const m of screens()) m.emissiveIntensity = L.scr; if (bloom) bloom.strength = L.bloom;
    light?.({ sun: L.sun[1 + f], fill: L.fill[2 + f], env: L.env, exp: L.exp[f], haze: L.fog, night });                    // the weather works on top of these values
  }
  function swap() {
    if (night) { office ||= roomLight(); extra ||= glow(); inside(bld.root, LOOK.night.shell); rooms().forEach((o) => inside(o, LOOK.night.room)); inside(crew, LOOK.night.room); if (bld.car) inside(bld.car, LOOK.night.room); }
    else { for (const [m, k] of own) { m.envMap = null; m.envMapIntensity = k; } own.clear(); }
    if (!extra) return; extra.pool.visible = night; for (const m of world.city || []) { if ((m.emissiveMap === extra.win) !== night) { m.emissiveMap = night ? extra.win : null; m.needsUpdate = true; } m.emissive.setHex(night ? 0xffffff : 0); m.emissiveIntensity = night ? 0.9 : 1; }
    for (const l of extra.lit) { l.m.emissive.setHex(night ? l.h : l.h0); l.m.emissiveIntensity = night ? l.k : l.k0; }
  }
  const T = {
    get mode() { return mode; }, get night() { return night; },
    tick() { const n = mode === 'auto' ? nightNow() : mode === 'night'; if (n === night) return; const first = night === null; night = n; document.body.classList.toggle('night', n); if (n || !first) swap(); paint(); changed(); },
    set(m) { mode = m; T.tick(); },
    view(f) { view = f ? 1 : 0; if (night !== null) paint(); },           // 0 = whole building, 1 = one floor is open
    join(o) { if (night) inside(o, LOOK.night.room); },                      // a person who came later
  };
  return T;
}
