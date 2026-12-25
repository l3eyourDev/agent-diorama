// Agent Diorama: renderer, camera, the building, agents, handoffs and the live data (read only).
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { manager, C, cyl, rbox, mtx } from './kit.js';
import { makeWorld, wind } from './world.js';
import { building, setShell, wallMat, AT, FH, W, D } from './building.js';
import { engine, yOf } from './handoff.js';
import { life } from './life.js';
import { CAT, DESK_Y, SCR, addPacks } from './cat.js';
import { Floor } from './floor.js';
import { Person, clip } from './people.js';
import { studio } from './faces.js';
import { owners } from './owners.js';
import { cards } from './card.js';
import { menu } from './menu.js';
import { edges, spend } from './ui.js';
import { hud, spark, orders, badge, el as mkEl } from './hud.js';
import { daytime } from './time.js';
import { weather } from './weather.js';
import { t, loc, pick } from './i18n.js';
import { cfg, set, call, status, places, theMap, looks, src } from './cfg.js';
import { floorOf, floorNames, mapName } from './maps.js';

const $ = (id) => document.getElementById(id), Q = new URLSearchParams(location.search);
const COL = { working: 0x22d46a, idle: 0x9aa4b5, paused: 0xffab00 }, DOT = { working: 'work', idle: 'idle', paused: 'pause' };

// ---------- renderer
const ren = new THREE.WebGLRenderer({ antialias: window.office.light, powerPreference: window.office.light ? 'default' : 'high-performance' });
const { light: lite, gpu } = window.office; const T0 = performance.now(), marks = [], mark = (n) => marks.push(n + ' ' + ((performance.now()) / 1000).toFixed(1));
let dpr = lite ? Math.min(devicePixelRatio, 1) : Math.min(devicePixelRatio, 1.5); ren.setPixelRatio(dpr); ren.setSize(innerWidth, innerHeight);
ren.shadowMap.enabled = true; ren.shadowMap.type = lite ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap; ren.shadowMap.autoUpdate = false;
ren.toneMapping = { agx: THREE.AgXToneMapping, aces: THREE.ACESFilmicToneMapping }[Q.get('tone')] || THREE.NeutralToneMapping;
ren.debug.checkShaderErrors = Q.has('stats'); $('stage').append(ren.domElement);
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(38, innerWidth / innerHeight, 0.3, 1500);
const sun = new THREE.DirectionalLight(0xffe9c8, 5), SD = new THREE.Vector3(0.62, 0.72, 0.52).normalize(); sun.castShadow = true; sun.shadow.mapSize.setScalar(lite ? 2048 : 4096); sun.shadow.bias = -0.0002; sun.shadow.normalBias = 0.035; sun.shadow.radius = 2.2; scene.add(sun, sun.target);
const fill = new THREE.HemisphereLight(0xfff4e6, 0xd8c6ae, 0); scene.add(fill);
scene.fog = new THREE.Fog(0xc4d8ea, 95, 520);

const ctl = new OrbitControls(cam, ren.domElement); Object.assign(ctl, { enableDamping: true, dampingFactor: 0.08, zoomToCursor: true, maxPolarAngle: 1.45, minDistance: 1.4, maxDistance: 110, zoomSpeed: 1.1, screenSpacePanning: false });
const HOME = { p: new THREE.Vector3(-17, 22.5, 32), t: new THREE.Vector3(1.3, 11.3, -21) };
cam.position.copy(HOME.p); ctl.target.copy(HOME.t);

let comp, ao, bloom;
if (!lite) {
  const [{ EffectComposer }, { UnrealBloomPass }, { SMAAPass }, { OutputPass }, { N8AOPass }] = await Promise.all([import('three/addons/postprocessing/EffectComposer.js'), import('three/addons/postprocessing/UnrealBloomPass.js'), import('three/addons/postprocessing/SMAAPass.js'), import('three/addons/postprocessing/OutputPass.js'), import('n8ao')]);
  comp = new EffectComposer(ren, new THREE.WebGLRenderTarget(innerWidth, innerHeight, { type: THREE.HalfFloatType }));
  ao = new N8AOPass(scene, cam, innerWidth, innerHeight); Object.assign(ao.configuration, { aoRadius: 1.1, distanceFalloff: 0.7, intensity: 2.6, halfRes: true, gammaCorrection: false, aoSamples: 16, denoiseSamples: 8 }); ao.configuration.color = new THREE.Color(0x1a1512);
  bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), 0.13, 0.6, 0.95);
  comp.addPass(ao); comp.addPass(bloom); comp.addPass(new OutputPass()); comp.addPass(new SMAAPass(innerWidth, innerHeight)); comp.setPixelRatio(dpr); comp.setSize(innerWidth, innerHeight);
}

// ---------- state
const B = [], people = new Map(), byId = new Map(); let map = null, one = false, tall = 20, dress = null, focus = -1, sel = null, fly = null, shadowDue = 0, bld = null, E = null, follow = null, H = null, cams = null, T = null, K = null, M = null, S = null, F = null, woke = true, walker = null, L = null; const crew = new THREE.Group();
const state = { data: null, at: AT, get focus() { return focus; }, get follow() { return follow?.a.m.short; }, get sel() { return sel?.m.short; }, people, B, cam, ctl, scene, ren, lite, gpu, get map() { return map; }, get rate() { return rate(); }, get time() { return T; }, get sky() { return S; }, get E() { return E; }, get lift() { return bld.lift; }, get F() { return F; }, get walker() { return walker; } };
window.diorama = state;

function fitShadow() {
  const f = focus >= 0, c = f ? B[focus].pos : new THREE.Vector3(0, tall / 2 - 2, AT.z + 5), s = f ? Math.hypot(W, D) * 0.7 : 46, S = sun.shadow.camera;
  sun.target.position.copy(c); sun.position.copy(c).addScaledVector(SD, 130); Object.assign(S, { left: -s, right: s, top: s, bottom: -s, near: 40, far: 240 }); S.updateProjectionMatrix(); sun.target.updateMatrixWorld(); sun.shadow.normalBias = f ? 0.02 : 0.04; ren.shadowMap.needsUpdate = true;
}
const ease = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
function go(p, t, d = 1.5, done) { ctl.enabled = false; fly = { p0: cam.position.clone(), t0: ctl.target.clone(), p, t, d, k: 0, done }; if (Q.has('jump')) fly.d = 0.001; }
function show(i) {                                  // which floor is open, -1 = the whole building
  if (one) i = 0; focus = i; B.forEach((b, k) => { b.g.visible = i < 0 || k <= i; b.inside.visible = i < 0 || k === i; b.fine.visible = k === i; const open = i < 0 || k === i; b.glass.opacity = open ? 0.24 : 0.94; b.glass.color.set(open ? 0xcfe2ea : 0x4d6272); b.sides.forEach((s) => { s.full.visible = true; s.low.visible = false; }); }); bld.roof.visible = i < 0; document.querySelectorAll('#floors button').forEach((e) => e.classList.toggle('on', +e.dataset.f === i));
  $('backBtn').hidden = one || i < 0; T.view(i >= 0); ctl.maxDistance = i < 0 ? 110 : 60; ctl.minDistance = i < 0 ? 5 : 1.2; hint(); fitShadow(); areas();
}
const hint = () => { $('hint').textContent = dress ? t('edHint') : walker ? t(one ? 'yHint1' : 'yHint') : follow ? t('hFollow', follow.a.m.short) : t(focus < 0 ? 'hAll' : one ? 'hOne' : 'hIn'); $('backBtn').textContent = t(one ? 'backRoom' : 'backAll'); };
// ---- room names, shown while a floor is open
let tags = []; function areas() { tags.forEach((e) => e.e.remove()); tags = []; if (focus < 0 || cfg.settings.roomNames === false) return; for (const q of B[focus].fl.data.rooms) if (q.name) { const e = mkEl('div', 'area', q.name); labels.append(e); tags.push({ e, p: new THREE.Vector3(AT.x + q.x, B[focus].y + 0.05, AT.z + q.z + q.d / 2 - 0.35) }); } }
// the view of one floor, in the middle of the part of the window that no panel covers
const inP = (i) => {
  const [l, r] = dress ? [12, 12] : edges(), z = dress ? Math.min(2.2, Math.max(1, 1.4 * innerHeight / Math.max(300, innerWidth - 24), 0.86 * innerHeight / Math.max(150, innerHeight - 78 - dress.low))) : Math.min(document.body.classList.contains('menu-open') ? 1.9 : 1.42, Math.max(document.body.classList.contains('placing') ? 1.1 : 1, 1.4 * innerHeight / Math.max(300, innerWidth - l - r)));
  const k = Math.max(W / 20, D / 14, 0.62), p = B[i].pos, a = new THREE.Vector3(-7.7, 17.3, 19.4).multiplyScalar(k * z), b = new THREE.Vector3(p.x + 1.2 * k, p.y + 0.2, p.z + 0.6 * k), side = new THREE.Vector3(-a.z, 0, a.x).normalize().multiplyScalar(((l - r + 2 * baseX()) / innerHeight) * a.length() * Math.tan(cam.fov * Math.PI / 360));
  b.add(side); inP.last = a.add(b); return [a, b];
};
function enter(i) { if (walker) return walker.floor(i); const had = follow || sel; stop(); unsel(); if (i === focus && !had) return; if (focus !== i) { const id = i, inside = focus >= 0; setTimeout(() => { if (fly && fly.id === id) show(id); }, Q.has('jump') || inside ? 0 : 620); } go(...inP(i), 1.5, () => { if (focus !== i) show(i); }); fly.id = i; $('backBtn').hidden = one; }
function leave() { if (walker) return walkOn(false); stop(); unsel(); if (one) { go(...inP(0), 1.2); $('backBtn').hidden = true; return; } go(HOME.p.clone(), HOME.t.clone(), 1.5); if (focus >= 0) show(-1); $('backBtn').hidden = true; }
function back() {
  if (M?.esc() || K?.esc()) return; if (walker) return walker.esc() || (sel ? unsel() : walkOn(false));
  if (follow) { const keep = follow.keep, on = follow.a.at; stop(); unsel(); if (keep && focus < 0 && !follow) { enter(on); return; } hint(); $('backBtn').hidden = focus < 0; if (focus < 0) go(HOME.p.clone(), HOME.t.clone(), 1.3); else if (keep) go(...inP(focus), 1.1); return; }
  if (sel) { unsel(); if (focus >= 0) go(...inP(focus), 1.1); else leave(); } else if (dress) dress.close(); else if (focus >= 0 || fly) leave(); else if (cam.position.distanceTo(HOME.p) > 1) leave();
}
// ---------- choose a person (portrait or 3D figure): open the floor, go there and stay with the person
function unsel() { if (!sel) return; sel = null; H?.pick(); M?.pick(null); }
function select(a) { if (!a) return; if (walker) return walker.goTo(a); if (sel !== a) { sel = a; H?.pick(); } watch(a, true); K?.person(a); M?.pick(a); }
// ---------- follow: only after a press on a portrait, a person or the button; the user can still turn and zoom
function stop() { if (!follow) return; follow = null; ctl.enabled = true; rows(); H?.who(); }
function watch(a, keep) { if (walker) return walker.goTo(a); if (fly) fly = null; follow = { a, keep, mode: null, t: new THREE.Vector3(), k: 1 }; ctl.enabled = true; $('backBtn').hidden = false; rows(); hint(); H?.who(); }
// ---------- walk mode: the user's own character (walk.js). The camera stays behind it until the user goes back to the team view
async function walkOn(v, at) {
  if (!v) { if (!walker) return; const f = focus, w = walker; walker = null; unsel(); w.free(); document.body.classList.remove('walking'); { const s = $('walkBtn').querySelector('span'); (s || $('walkBtn')).textContent = t('yOn'); } again(); if (one || f < 0) leave(); else { show(f); go(...inP(f), 1.1); $('backBtn').hidden = false; } return; }
  if (walker || walkOn.busy || !up || F) return; walkOn.busy = true;
  try {
    const { walk } = await import('./walk.js'); if (dress) dress.close(); if (dress) return; K.esc(); stop(); unsel(); fly = null;
    walker = walk({ B, E, cam, ctl, crew, people, byId, lift: bld.lift, labels, state, el, ray, aim, hitA, focus: () => focus, show, sel: () => sel, drop: unsel, talking: () => K.open || !!K.placing || !!M.open, touch: () => api.touch(), join: (o) => T.join(o), station: { open: (f, id) => K.station(f, id), close: () => K.close(), hit: (r) => O.hit(r), near: (...q) => O.near(...q), card: (s) => (s.card ||= { card: { f: s.f, item: s.item } }) }, meet: (a) => { if (sel !== a) { sel = a; H.pick(); } K.person(a); M.pick(a); } }, at);
    document.body.classList.add('walking'); { const s = $('walkBtn').querySelector('span'); (s || $('walkBtn')).textContent = t('yOff'); } again(); hint(); api.touch();
  } finally { walkOn.busy = false; }
}
const again = () => { for (const a of people.values()) a.sz = null; };          // the name tags have another size in the two views
function followTick(dt) {
  const f = follow, a = f.a, out = a.ride, sit = f.keep && a.seated && !a.active(), mode = out ? 'lift' : (sit ? 'sit' : 'in') + a.at; if (!a.active() && !f.keep) { f.end = (f.end || 0) + dt; if (f.end > 2.5) { stop(); hint(); $('backBtn').hidden = focus < 0; return; } } else f.end = 0;
  V.copy(a.pos()); V.y += out ? 1.3 : sit ? 1.24 : 1.05; if (mode !== f.mode) { f.mode = mode; const to = out ? -1 : a.at; if (focus < 0 && to >= 0 && cam.position.distanceTo(V) > 22) f.due = to; else { f.due = null; if (focus !== to) show(to); } $('backBtn').hidden = false; hint(); f.d = Math.min(1.6, 0.9 + cam.position.distanceTo(V) / 40); f.off0 = cam.position.clone().sub(ctl.target); f.t0 = ctl.target.clone(); const y = a.face + (a.st === 'working' ? 0.95 : 0.35); f.off1 = out ? new THREE.Vector3(6.4, 1.6, 9.4) : sit ? new THREE.Vector3(Math.sin(y) * 2.6, 0.85, Math.cos(y) * 2.6) : new THREE.Vector3(-3.4, 4.2, 5.8); f.k = 0; }
  if (f.k < 1) { f.k = Math.min(1, f.k + dt / f.d); const e = ease(f.k); if (f.due != null && f.k > 0.35) { show(f.due); f.due = null; hint(); } ctl.target.lerpVectors(f.t0, V, e); cam.position.copy(ctl.target).add(V2.lerpVectors(f.off0, f.off1, e)); } else { V2.subVectors(V, ctl.target).multiplyScalar(Math.min(1, dt * 7)); ctl.target.add(V2); cam.position.add(V2); }
}

// ---------- agents
const labels = $('labels'), ringG = new THREE.RingGeometry(0.36, 0.44, 48).rotateX(-Math.PI / 2), discG = new THREE.CircleGeometry(0.36, 40).rotateX(-Math.PI / 2);
const mk = (o) => new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, ...o });
const RM = Object.fromEntries(Object.entries(COL).map(([k, c]) => [k, [mk({ color: c, opacity: 0.95 }), mk({ color: c, opacity: 0.2 })]]));
const V = new THREE.Vector3(), V2 = new THREE.Vector3();
const mark1 = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.56, 56).rotateX(-Math.PI / 2), mk({ color: 0xffffff, opacity: 0.95 })); mark1.renderOrder = 3; crew.add(mark1);
const FOLD = [0x2f6fb3, 0xd98a2b, 0x3f8f6b, 0xb5483f];
class Agent {
  constructor(m, f, i, look, spot, station) {
    this.spot = spot; this.station = station;
    this.f = this.at = f; this.i = i; this.seed = (f * 11 + i) * 0.37 + 0.2;
    this.p = new Person(this.look = look, this.seed); this.p.walkClip(i % 2 ? 'walk_neutral' : 'walk_neutral_02'); this.ring = new THREE.Group(); this.r1 = new THREE.Mesh(ringG, RM.idle[0]); this.r2 = new THREE.Mesh(discG, RM.idle[1]); this.ring.add(this.r1, this.r2); this.r1.renderOrder = this.r2.renderOrder = 2; crew.add(this.p.root, this.ring);
    this.cup = new THREE.Mesh(cyl(0.036, 0.03, 0.09, 16), C(0xffffff, 0.35)); this.cup.visible = false; this.fold = new THREE.Group(); { const k = new THREE.Mesh(rbox(0.3, 0.012, 0.22, 0.004), C(FOLD[i % 4], 0.6)), w = new THREE.Mesh(rbox(0.28, 0.008, 0.21, 0.002), C(0xffffff, 0.8)); w.position.set(0, 0.002, -0.012); k.castShadow = true; this.fold.add(k, w); } this.fold.visible = false;
    const g = this.tag = mkEl('div', 'lab'), n = this.pill = mkEl('div', 'tag'); this.dot = mkEl('i'); this.nm = mkEl('span'); this.bub = mkEl('em'); this.act = mkEl('div', 'act'); this.txt = mkEl('span'); this.act.append(spark(), this.txt); this.flag = mkEl('div', 'flag'); this.flag.hidden = true; this.bub.hidden = this.act.hidden = true; n.append(this.dot, spark(), this.nm); g.append(this.bub, this.act, this.flag, n); labels.append(g); cams.ask(this.p, m.hue ?? 210, (u) => H.pic(this.m.id, u));
    this.p.loading.then(() => { const p = this.p, h = p.by.Bip01_R_Hand, l = p.by.Bip01_L_Hand; h.add(this.cup); this.cup.position.copy(p.by.Bip01_R_Finger2.position).multiplyScalar(0.9).addScaledVector(p.hands[1].th, 0.03); const q = p.by.Bip01_L_Finger2.position.clone().normalize(), th = p.hands[0].th; l.add(this.fold); this.fold.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(th, new THREE.Vector3().crossVectors(q, th), q)); this.fold.position.copy(q).multiplyScalar(0.19).addScaledVector(th, 0.02); T.join(p.root); });
    this.set(m);
  }
  set(m) {
    const st = COL[m.status] ? m.status : 'idle', first = !this.m, ch = st !== this.st || first; this.m = m; this.nm.textContent = m.short; this.tell(st); this.care(); if (!ch) return; this.st = st; this.pill.className = 'tag ' + st; this.pill.dataset.s = t(st); this.dot.className = 'd ' + DOT[st]; [this.r1.material, this.r2.material] = RM[st];
    if (first || !E) return this.reset(); if (E.busy(this)) { this.dirty = true; return; } this.settle();
  }
  tell(st) {                                         // the latest progress line, only while the person works
    const x = st !== 'working' ? '' : this.m.private ? t('secret') : this.m.now?.text || (state.data?.text === false ? '' : t('started')); if (x === this.line) return; this.line = x; this.txt.textContent = x; this.act.classList.toggle('dim', !this.m.now?.text); this.sz = null; if (x) { this.act.classList.remove('new'); void this.act.offsetWidth; this.act.classList.add('new'); }
  }
  care() {                                           // the badge: waits for the user (first), or has a problem
    const k = this.m.wait ? this.m.wait.kind : this.m.trouble ? 'bad' : ''; if (k) E?.recall(this); if (k === this.ck) return; this.ck = k; this.sz = null; this.flag.hidden = !k; this.flag.className = 'flag ' + (this.m.wait ? 'ask' : 'bad'); this.flag.replaceChildren(...(k ? [badge(!!this.m.wait), t(k === 'bad' ? 'trouble' : k === 'approve' ? 'askApprove' : 'askYou')] : []));
  }
  settle() { if (E.away(this)) { this.dirty = true; E.recall(this); return; } this.dirty = false; if (this.pick() === this.home) this.pose(0.8); else if (!awake()) this.reset(); else E.move(this); }
  done() { if (this.dirty) this.settle(); }
  pick() { if (this.station && this.st === 'working' && !this.m.wait && !this.m.trouble) return this.station; const { own, rest } = this.spot; return this.st !== 'idle' || !rest ? own : rest; }
  replan(now) { if (now) { this.home = this.pick(); this.dirty = false; } }
  pose(fade) {                                       // what the body does at its own place
    const h = this.home, p = this.p, desk = !!h.desk || (!!h.station && h.act === 'desk'); this.seated = desk || !!h.sit; p.typing = desk && this.st === 'working' ? 1 : 0; p.deskY = DESK_Y + 0.012; p.keyZ = 0.38; p.lift = h.lift || 0; this.cup.visible = !!h.cup;
    p.play(!desk ? h.clips || ['sit_chair_idle_neutral_01', 'sit_chair_breathe_01', 'sit_chair_idle_relaxed_01'] : this.st === 'working' ? ['sit_table_idle_neutral_01', 'sit_table_breathe_01'] : this.st === 'paused' ? ['sit_table_gestic_thoughtful', 'sit_table_breathe_01'] : ['sit_table_idle_relaxed_01', 'sit_table_breathe_01', 'sit_table_idle_look_around'], fade);
  }
  reset() { E?.unplay(this); this.seated = false; this.home = this.pick(); this.dirty = false; this.at = this.f; this.ride = false; this.x = this.home.x; this.z = this.home.z; this.face = this.home.ry; this.p.wt = this.p.ww = 0; if (this.home.chair !== undefined) B[this.f].chairs.set(this.home.chair); this.pose(0); this.folder(false); this.sync(); }
  sync() { const y = this.y = this.ride ? bld.lift.y + 0.035 : yOf(this.at); this.p.root.position.set(this.x, y, this.z); this.p.root.rotation.y = this.face; this.ring.position.set(this.x, y + 0.016, this.z); }
  swing(roll, yaw) { const h = this.home; this.face = h.ry + yaw; this.x = h.x - Math.sin(h.ry) * roll; this.z = h.z - Math.cos(h.ry) * roll; B[this.f].chairs.set(h.chair, roll, yaw); this.sync(); }
  folder(on) { this.fold.visible = on; }
  say(x, s, sub) { this.bub.textContent = x; if (sub) this.bub.append(mkEl('small', '', sub)); this.bub.hidden = false; clearTimeout(this.bt); this.bt = setTimeout(() => { this.bub.hidden = true; }, s * 1000); }
  active() { return !!E.of(this); }
  pos() { return this.p.root.getWorldPosition(new THREE.Vector3()); }
  drop() { E?.drop(this); clearTimeout(this.bt); if (follow?.a === this) stop(); if (sel === this) unsel(); this.tag.remove(); cams.drop(this.p); this.p.free(); this.ring.removeFromParent(); }
}
let known = null, faceOf = new Map(), O = null;
// who is on which floor, in the order of the sections
function crews(d) { const L = map.floors.map(() => []), P = places(); d.groups.forEach((g, k) => { const f = floorOf(map.floors, k, g.id, P); for (const m of g.m) { const own = P.agents[m.id], i = map.floors.findIndex((x) => x.id === own?.floor), n = i >= 0 ? i : f, keep = own?.keep || ''; L[n].push({ m, seat: !keep || keep === map.floors[n].id ? own?.seat : undefined, keep: !!keep }); } }); return L; }   // keep: a seat that counts only on that floor
function seat(f, list, was) {                             // gives everybody on a floor a place; true when somebody has to move
  const key = JSON.stringify(list.map((x) => [x.m.id, x.seat, x.keep])); if (B[f].key === key) return; B[f].key = key; const old = new Map([...(B[f].spots || [])].map(([i, s]) => [i, s.rest?.key])); for (const [i, k] of was || []) old.set(i, k); B[f].spots = B[f].fl.allot(list.map((x) => ({ id: x.m.id, seat: x.seat, keep: x.keep })), old);
}
function apply(d, all, was) {                             // update only what changed, the camera never moves
  state.data = d; const seen = new Set(), n = { working: 0, idle: 0, paused: 0 }; faceOf = looks(d.agents); for (const a of d.agents) n[COL[a.status] ? a.status : 'idle']++; $('cWork').textContent = n.working; $('cIdle').textContent = n.idle; $('cPaused').textContent = n.paused; $('cTotal').textContent = d.agents.length;
  crews(d).forEach((list, f) => { if (all) B[f].key = ''; seat(f, list, was); const at = O?.assign(f, new Set(list.map((x) => x.m.id))); list.forEach(({ m }, i) => { seen.add(m.id); const st = at?.get(m.id) || null, spot = B[f].spots.get(m.id), lk = faceOf.get(m.id); let a = people.get(m.id); if (a && (a.f !== f || a.look !== lk)) { a.drop(); a = null; } if (a) { a.i = i; if (a.station?.sig !== st?.sig || a.station?.station !== st?.station) a.station = st; if (all || a.spot.own.key !== spot.own.key || a.spot.rest?.key !== spot.rest?.key) { a.spot = spot; if (all) { E?.drop(a); a.m = m; a.st = COL[m.status] ? m.status : 'idle'; a.reset(); } else if (E?.busy(a)) a.dirty = true; else if (was) a.settle(); else a.reset(); } a.set(m); if (E && a.home !== a.pick()) { if (E.busy(a)) a.dirty = true; else a.settle(); } } else people.set(m.id, a = new Agent(m, f, i, lk, spot, st)); byId.set(m.id, a); }); const w = list.filter((x) => x.m.status === 'working').length; if (B[f].cnt) B[f].cnt.textContent = t('count', list.length, w); });
  for (const [k, a] of people) if (!seen.has(k)) { a.drop(); people.delete(k); byId.delete(k); }
  floorNames(map, d.groups, places()).forEach((x, f) => { if (B[f].label === x) return; B[f].label = x; B[f].name(x); if (B[f].btnT) B[f].btnT.nodeValue = x; }); notice(d);
  const hs = d.handoffs || [], fresh = known ? hs.filter((h) => !known.has(h.id)).reverse() : []; known = known || new Set(); hs.forEach((h) => known.add(h.id));
  if (E && !dress && fresh.length <= E.BIG && awake()) for (const h of fresh) { const a = byId.get(h.from), b = byId.get(h.to); if (a && b && a !== b) E.add({ id: h.id, a, b, at: h.at, h }); }   // a big burst is only listed
  closeLook(); T?.tick(); S?.check(); rows(); H?.live(); K?.live(); M?.live(); spend(d.today); if (!lite) ren.shadowMap.needsUpdate = true; wake();
}
function notice(d) {                                 // demo label, and a clear message when the OpenBot data cannot be read
  $('demoTag').hidden = !d.demo; const bad = src.state !== 'ok', k = src.state + (src.missing || '') + (d.missing || []).join(); if (notice.k === k) return; notice.k = k; const part = !bad && d.missing?.length; $('srcBox').hidden = !bad && !part; if (!bad && !part) return;
  $('srcTitle').textContent = bad ? t('src.' + src.state) : t('partial', d.missing.join(', ')); $('srcText').textContent = bad ? [src.state === 'missing' ? t('srcMissHelp') : '', src.missing?.length ? t('schemaMiss', [].concat(src.missing).join(', ')) : '', t('srcHelp')].filter(Boolean).join(' ') : ''; $('srcPick').hidden = $('srcRetry').hidden = !bad;
}
// ---------- list of recent handoffs
const no = (f) => f + 1; let sig = '';
function rows() {
  if (!E || !state.data) return; const js = new Map(E.jobs.map((j) => [j.id, j])), L = [];
  for (const h of state.data.handoffs || []) { const a = byId.get(h.from), b = byId.get(h.to); if (a && b) L.push({ t: Date.parse(h.at), a, b, h, id: h.id, j: js.get(h.id) }); }
  L.sort((x, y) => y.t - x.t); const live = L.filter((r) => r.j && !['sent', 'cancel'].includes(r.j.state)), rest = L.filter((r) => !live.includes(r)), S = [...live.slice(0, 5), ...rest.slice(0, Math.max(2, 7 - live.length))].sort((x, y) => y.t - x.t);
  const now = S.map((r) => [r.id, r.a.m.short, r.b.m.short, r.j?.state, r.h?.src, follow?.a === r.a]).join('|'); if (now === sig) return; sig = now;
  $('list').replaceChildren(...S.map((r) => { const e = document.createElement('li'), mk = (n, x, k) => { const q = document.createElement(n); q.textContent = x; if (k) q.className = k; return q; }, st = r.j?.state, on = st && !['sent', 'cancel', 'wait'].includes(st); if (on) e.classList.add('on');
    const h = mk('div', '', 'r1'); h.append(mk('b', `${r.a.m.short} → ${r.b.m.short}`), mk('time', new Date(r.t).toLocaleTimeString(loc(), { hour: '2-digit', minute: '2-digit' }))); const l = mk('div', '', 'r2'); l.append(mk('span', one ? '' : r.a.f === r.b.f ? t('floor', no(r.a.f)) : `${t('floor', no(r.a.f))} → ${no(r.b.f)}`), mk('span', t(st || 'sent'), 'st')); e.append(h, l, orders(r.h, r.id));
    if (on) { const w = mk('button', follow?.a === r.a ? t('unfollow') : t('follow')); w.onclick = () => (follow?.a === r.a ? back() : watch(r.a)); l.append(w); } return e; }));
}
let pollT = 0, polled = 0; async function poll() { clearTimeout(pollT); if (document.hidden) return; polled = performance.now(); try { const d = await status(); apply(d); $('live').textContent = t('live', d.stamp); $('live').classList.remove('bad'); } catch (e) { $('live').textContent = t('lost'); $('live').classList.add('bad'); } clearTimeout(pollT); pollT = setTimeout(poll, 10000); }

// ---------- picking
const ray = new THREE.Raycaster(), ptr = new THREE.Vector2(), bx = new THREE.Box3();
const aim = (e) => { ptr.set((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2); ray.setFromCamera(ptr, cam); };
function hitB() { let best = -1, bd = 1e9; B.forEach((b, i) => { if (focus >= 0 && i > focus) return; const p = ray.ray.intersectBox(b.box, V); if (p) { const d = p.distanceTo(cam.position); if (d < bd) { bd = d; best = i; } } }); return [best, bd]; }
function hitA() { let best = null, bd = 1e9; for (const a of people.values()) { if (!vis(a)) continue; const p = a.pos(); bx.min.set(p.x - 0.35, p.y, p.z - 0.35); bx.max.set(p.x + 0.35, p.y + (a.seated ? 1.35 : 1.8), p.z + 0.35); const q = ray.ray.intersectBox(bx, V); if (q && q.distanceTo(cam.position) < bd) { bd = q.distanceTo(cam.position); best = a; } } return best; }
const vis = (a) => focus < 0 || (a.ride ? bld.lift.y <= B[focus].y + 0.3 : a.at === focus);
const hot = (i) => document.querySelectorAll('#floors button').forEach((e) => e.classList.toggle('hot', +e.dataset.f === i));
const wh = { i: -1, n: 0, t: 0 }; let dn = null; const el = ren.domElement;
el.addEventListener('pointerdown', (e) => { dn = [e.clientX, e.clientY, e.button]; });
el.addEventListener('pointerup', (e) => { if (!dn || dn[2] !== 0 || Math.hypot(e.clientX - dn[0], e.clientY - dn[1]) > 6 || fly || dress || (follow && !follow.keep)) return; if (walker) return walker.click(e); aim(e); const a = hitA(); if (K?.click(ray.ray, a)) return; if (focus >= 0) { if (a) return select(a); const [i] = hitB(); if (i >= 0 && i !== focus) enter(i); } else { const [i] = hitB(); if (i >= 0) enter(i); } });
el.addEventListener('pointermove', (e) => { if (e.buttons || fly || dress || (follow && !follow.keep)) return; aim(e); if (walker) { el.style.cursor = hitA() || walker.hit(ray.ray) || O?.hit(ray.ray) ? 'pointer' : 'default'; return; } if (focus < 0) { const [i] = hitB(); el.style.cursor = i >= 0 ? 'pointer' : 'grab'; hot(i); } else { const a = hitA(), s = a ? null : K?.hit(ray.ray); K?.hover(s); el.style.cursor = a || s || O?.hit(ray.ray) ? 'pointer' : 'grab'; } });
el.addEventListener('pointerleave', () => K?.hover(null));
el.addEventListener('wheel', (e) => { e.preventDefault(); if (walker) return; if (follow?.keep && follow.k >= 1 && e.deltaY > 0 && focus >= 0 && cam.position.distanceTo(ctl.target) > 12) return back(); if (fly || follow || one || dress) return; aim(e); if (focus < 0 && e.deltaY < 0) { let [i, d] = hitB(); const now = performance.now(); if (now - wh.t > 4000) { wh.n = 0; wh.i = i; } wh.t = now; wh.n -= e.deltaMode ? e.deltaY * 33 : e.deltaY; if (i >= 0) wh.i = i; if (wh.i >= 0 && wh.n >= 290) i = wh.i; else if (!(i >= 0 && d < 26)) i = -1; if (i >= 0) { wh.n = 0; wh.i = -1; enter(i); } } else if (focus >= 0 && e.deltaY > 0 && cam.position.distanceTo(ctl.target) > 36 * Math.max(W / 20, D / 14, 1)) leave(); }, { passive: false });
addEventListener('keydown', (e) => { if (!F && e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('dialog[open]')) back(); }); $('backBtn').onclick = () => leave(); $('sky').onchange = (e) => { S?.set(e.target.value); set({ weather: e.target.value }).catch(() => {}); e.target.blur(); }; $('time').onchange = (e) => { T?.set(e.target.value); set({ time: e.target.value }).catch(() => {}); e.target.blur(); };
addEventListener('resize', size); let lean = 0, leanY = 0; function size() { F?.ui && setTimeout(() => F?.ui?.size()); cam.aspect = innerWidth / innerHeight; frame0(); ren.setSize(innerWidth, innerHeight); comp?.setSize(innerWidth, innerHeight); wake(); }

// the picture centre is the free space between the panels
function baseX() { if (dress || innerWidth <= 1000) return 0; const [l, r] = edges(); return Math.round((r - l) / 2); }
const baseY = () => (dress ? Math.round((dress.low - 74) / 2) : innerHeight > 600 ? 40 : 0);
function shift(x, y) { const w = innerWidth, h = innerHeight; lean = x; leanY = y; cam.setViewOffset(w, h, Math.round(x), Math.round(y), w, h); cam.updateProjectionMatrix(); }
function frame0() { shift(baseX(), baseY()); }
frame0();
// ---------- labels
function put(e, p, dy, show, sc = 1) { V.copy(p).project(cam); const on = show && V.z < 1 && Math.abs(V.x) < 1.1 && Math.abs(V.y) < 1.1; if (e.hidden === on) e.hidden = !on; return on ? [(V.x + 1) * innerWidth / 2, (1 - V.y) * innerHeight / 2 + dy] : null; }
function drawLabels() {
  const L = [], far = focus < 0; for (const q of tags) { const p = put(q.e, q.p, 0, !dress && !follow); if (p) q.e.style.transform = `translate(${p[0].toFixed(1)}px,${p[1].toFixed(1)}px) translate(-50%,-50%)`; }
  for (const a of people.values()) {
    const me = sel === a, talk = !a.bub.hidden, s = !dress && vis(a) && (!far || a.trip || talk || me || a.st === 'working' || !!a.ck) && a.p.ready; if (s) { a.p.root.getWorldPosition(V2); V2.y += a.seated ? 1.52 : 1.95; }
    const q = put(a.tag, V2, 0, s && !(sel && !me && follow?.keep && V2.distanceTo(cam.position) < 1.9)); if (!q) continue;
    const want = !!a.line && !talk && (!far || me), k = (far ? 'far' : 'in') + (me ? ' me' : '') + (want ? ' b' : ''); if (a.lk !== k) { a.lk = k; a.sz = null; a.mini = false; a.tag.className = 'lab ' + k; a.act.hidden = !want; }
    if (!a.sz) { a.act.hidden = !want; const w = a.tag.offsetWidth, h = a.tag.offsetHeight; a.sz = [w, h, Math.max(a.pill.offsetWidth, a.flag.offsetWidth), a.pill.offsetHeight + (a.ck ? a.flag.offsetHeight + 5 : 0)]; a.act.hidden = !want || a.mini; }
    L.push({ a, x: q[0], y: q[1], y0: q[1], w: a.sz[0], h: a.sz[1], want, me });
  }
  L.sort((p, q) => q.me - p.me || q.y - p.y); const done = walker ? walker.label(put) : [];     // nearest first; the others move up, and a bubble that has no room becomes a small icon
  const lift = (r, w, h) => { let y = r.y0; for (let n = 0; n < 14; n++) { const o = done.find((d) => Math.abs(d.x - r.x) < (d.w + w) / 2 + 4 && y > d.y - d.h - 3 && y - h < d.y + 3); if (!o) break; y = o.y - o.h - 4; } return y; };
  for (const r of L) { const a = r.a; let y = lift(r, r.w, r.h); if (r.want && !r.me) { const up = r.y0 - y, m = up > (a.mini ? 60 : 110) || y - r.h < 60; if (m !== a.mini) { a.mini = m; a.act.hidden = m; a.tag.classList.toggle('mini', m); } if (m) { r.w = a.sz[2]; r.h = a.sz[3]; y = lift(r, r.w, r.h); } } if (r.me) y = Math.max(y, r.h + (r.x - r.w / 2 < 660 ? 74 : 14)); r.y = y; done.push(r); a.tag.style.transform = `translate(${r.x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-100%)`; }
  O?.label(put, done);
}

// ---------- loop
const clk = new THREE.Clock(); let fN = 0, fT = 0, fps = 0, slow = 0, frame = 0;
const sim = (dt) => { if (dress) return; E?.update(dt); L?.tick(dt); walker?.update(dt); bld.lift?.update(dt); for (const b of B) for (const r of b.fl.roam || []) { const t = (performance.now() / 9000 + r.t * 7) % (Math.PI * 2); r.o.position.set(Math.sin(t) * 0.55, 0, Math.sin(t * 2) * 0.35); } for (const r of E.run) if (r.a.ride) r.a.sync(); };
state.skip = async (s, each) => { for (let dt = 1 / 30, n = 0; s > 0; s -= dt) { each?.(); if (++n % 200 === 0) await new Promise((r) => setTimeout(r)); else { await 0; await 0; await 0; } if (follow) followTick(dt); sim(dt); for (const a of people.values()) if (E.busy(a) || E.away(a)) a.p.update(dt); } }; // tests: run the walk ahead without drawing
// Light on the PC: draw only as often as the picture needs, and stop when nobody looks.
//   light mode : 30 a second while the camera moves or somebody walks, 12 when calm, 0 after a rest time without the mouse, 0 when another window has the focus.
//   pretty mode: 60 / 30 / 15, and it goes on slowly next to another window. Both modes: 0 when the tab is hidden. A new status draws one picture.
let busyT = performance.now(), seenT = busyT, lastT = 0, due = 0, on = false, up = 0; const REST = { all: 120000, floor: 180000 };      // long enough to watch the office live
let small = false; const away = () => small || document.hidden; state.tube = (x) => F?.side?.news(x); state.small = (v) => { small = !!v; if (v) F?.side?.away(); if (!v) { seenT = performance.now(); wake(); } };      // small: the program says that its window is minimised
const awake = () => !F && !away() && (document.hasFocus() || Q.has('awake')), eco = !Q.has('nolimit');
function rate() {
  if (F) return away() ? 0 : 30;                                                   // the close view goes on without the mouse
  const now = performance.now(), hot = fly || (follow && follow.k < 1) || now - busyT < 1200, trip = (E.run.length > 0 || E.jobs.some((j) => j.state === 'wait')) && !(state.data?.demo && now - seenT > 120000), pics = cams.left && now - up < 60000; if (!eco) return 999; if (away()) return 0;
  if (!awake()) return !lite && trip ? 24 : pics ? 8 : 0; if (hot) return lite ? 30 : 60; if (trip) return 30; if (now - seenT > (focus < 0 ? REST.all : REST.floor) * (lite ? 1 : 5)) return pics ? 8 : 0; if (E.play.length) return lite ? 24 : 30; return lite ? 12 : focus >= 0 || follow ? 30 : 15;
}
function next() { const r = rate(), el = $('rest'); if (el.hidden !== r > 0) el.hidden = r > 0; if (!r) { if (Q.has('stats')) el.textContent = `rest: hidden=${document.hidden} focus=${document.hasFocus()} calm=${((performance.now() - seenT) / 1000).toFixed(1)}s portraits=${cams.left}`; on = false; state.fps = 0; return; } const now = performance.now(); due = Math.max(due + 1000 / r, now - 1000 / r); const w = F ? due - now - 4 : 1000 / r - (now - lastT) - 5; if (w > 4) setTimeout(() => requestAnimationFrame(tick), w); else requestAnimationFrame(tick); }
function wake() { if (on || !up || away()) return; on = woke = true; clk.getDelta(); requestAnimationFrame(tick); }          // one picture, then next() decides
const touch = (e) => { seenT = performance.now(); if (e.type !== 'pointermove' || e.buttons) busyT = seenT; wake(); };
for (const n of ['pointermove', 'pointerdown', 'pointerup', 'wheel', 'keydown', 'click']) addEventListener(n, touch, { passive: true, capture: true });
addEventListener('focus', () => { seenT = performance.now(); wake(); }); addEventListener('pagehide', () => ren.forceContextLoss()); addEventListener('pageshow', (e) => { if (e.persisted) location.reload(); });      // give the graphics memory back at once
document.addEventListener('visibilitychange', () => { if (document.hidden || !up) return; seenT = performance.now(); wake(); if (seenT - polled > 9000) poll(); });
function tick() {
  lastT = performance.now(); const raw = clk.getDelta(), dt = Math.min(raw, 0.15); wind.value += dt; frame++; const snap = woke; woke = false;
  if (F) { F.ui?.frame(dt); fN++; fT += raw; if (fT > 1) { state.fps = fN / fT; fN = fT = 0; } return next(); }
  if (fly) { fly.k += dt / fly.d; const k = ease(Math.min(1, fly.k)); cam.position.lerpVectors(fly.p0, fly.p, k); ctl.target.lerpVectors(fly.t0, fly.t, k); cam.lookAt(ctl.target); if (fly.k >= 1) { const d = fly.done; fly = null; ctl.enabled = true; d?.(); ctl.update(); } }
  else { if (walker) walker.camera(dt); else if (follow) followTick(dt); ctl.target.x = Math.max(-60, Math.min(60, ctl.target.x)); ctl.target.z = Math.max(-50, Math.min(50, ctl.target.z)); ctl.target.y = Math.max(-0.1, Math.min(tall + 6, ctl.target.y)); ctl.update(); if (cam.position.y < 0.5) cam.position.y = 0.5; }
  const near = cam.position.distanceTo(ctl.target) < 6 ? 0.1 : 0.4; if (cam.near !== near) { cam.near = near; cam.updateProjectionMatrix(); }
  const want = (walker ? sel && !walker.plan : follow?.keep) && K?.lean() || baseX(), wy = baseY(); if (lean !== want || leanY !== wy) { const k = Math.min(1, dt * 6), x = lean + (want - lean) * k, y = leanY + (wy - leanY) * k; shift(Math.abs(want - x) < 1 ? want : x, Math.abs(wy - y) < 1 ? wy : y); busyT = performance.now(); }      // room for the card next to the person
  if (!Q.has('hold')) sim(dt); B.forEach((b, i) => { if (b.btn) b.btn.emissiveIntensity += ((E.calls[i] ? 3.2 : 0) - b.btn.emissiveIntensity) * 0.2; });
  { const b = B[Math.max(0, focus)]; V.copy(cam.position).sub(b.pos); const far = focus < 0; B.forEach((b, i) => { if (!far && i !== focus) return; b.sides.forEach((s, k) => { const low = V.dot(s.n) > (far ? [D / 2 - 0.5, W / 2 + 20, D / 2 - 0.5, W / 2 + 16][k] : k % 2 ? W / 2 - 0.5 : D / 2 - 0.5); if (s.low.visible !== low) { s.low.visible = low; s.full.visible = !low; ren.shadowMap.needsUpdate = true; } }); }); }
  mark1.visible = !dress && !!sel && sel.p.ready && vis(sel); if (mark1.visible) { mark1.position.copy(sel.ring.position); const k = 1 + 0.07 * Math.sin(clk.elapsedTime * 3.2); mark1.scale.set(k, 1, k); }
  if (bld.car) bld.car.visible = focus < 0 || bld.lift.y <= B[focus].y + 0.3; let ai = 0; for (const a of people.values()) { const v = !dress && vis(a), busy = E.busy(a), out = E.away(a); a.p.root.visible = a.ring.visible = v; ai++; if (!v) continue; a.p.up = a.m.wait && !busy && !out ? 1 : 0; if (snap && a.p.hw !== a.p.up) { a.p.hw = a.p.up; a.p.update(dt); } if (a.home.cup && !busy && !out) a.cup.visible = a.p.hw < 0.15; if (focus >= 0 || busy || out) a.p.update(dt); else if ((frame + ai) % 4 === 0) a.p.update(dt * 4); }
  S?.tick(dt, snap); dress?.tick(dt); if (!lite) world?.update(cam.position); shadowDue += dt; if (!lite && shadowDue > (focus >= 0 ? 0.03 : 0.12)) { shadowDue = 0; ren.shadowMap.needsUpdate = true; }
  ren.info.autoReset = false; if (cams.left) cams.step(); ren.info.reset(); comp ? comp.render(dt) : ren.render(scene, cam); drawLabels(); K?.tick(); O?.tick();
  fN++; fT += raw; if (fT > 1) { fps = fN / fT; fN = fT = 0; state.fps = fps; if (Q.has('stats')) { $('stats').hidden = false; $('stats').textContent = `${fps.toFixed(0)} FPS  ${(ren.info.render.triangles / 1e6).toFixed(2)} M tris  ${ren.info.render.calls} calls\n${gpu.replace(/ANGLE \(|\)$/g, '').slice(0, 60)}\n${marks.join('  ')}`; }
    if (!lite && !document.hidden && !Q.has('fix')) { slow = document.hasFocus() && fps < Math.min(28, rate() * 0.65) ? slow + 1 : 0; if (slow > 4 && dpr > 0.7) { slow = 0; dpr = Math.max(0.7, dpr * 0.8); ren.setPixelRatio(dpr); comp.setPixelRatio(dpr); size(); } } }
  next();
}

function heavy() {                                   // stats only: what costs the most triangles now
  const m = new Map(); scene.traverseVisible((o) => { if (!o.isMesh) return; const g = o.geometry, t = ((g.index ? g.index.count : g.attributes.position.count) / 3) * (o.isInstancedMesh ? o.count : 1); let p = o; while (p.parent && p.parent !== scene && !p.name) p = p.parent; const k = [].concat(o.material)[0].name || (o.isSkinnedMesh ? 'people' : (o.isInstancedMesh ? 'x' + o.count + ' ' : 'mesh ') + ([].concat(o.material)[0].map?.image?.src || '').split('/').slice(-2)[0]); const e = m.get(k) || [0, 0]; e[0] += t; e[1]++; m.set(k, e); });
  console.warn([...m].sort((a, b) => b[1][0] - a[1][0]).slice(0, 16).map(([k, [t, n]]) => `${(t / 1e6).toFixed(2)}M ${n}x ${k}`).join(' | '));
}
// ---------- start
let world; const prog = (t, k) => { if (!$('bar')) return; $('loadMsg').textContent = t; if (k) $('bar').style.width = k + '%'; };
manager.onProgress = (_, a, n) => { if ($('bar')) $('bar').style.width = 8 + 78 * (a / Math.max(n, 260)) + '%'; };
async function start() {
  const hdr = await new RGBELoader(manager).setDataType(THREE.FloatType).loadAsync('/assets/ph/hdri/sky.hdr'); hdr.mapping = THREE.EquirectangularReflectionMapping;
  mark('sky'); const px = hdr.image.data, iw = hdr.image.width, Hh = hdr.image.height; // take the sun disc out (the lamp above gives it) and use grass light from below
  for (let y = 0; y < Hh; y++) for (let x = 0; x < iw; x++) { const i = (y * iw + x) * 4, m = Math.max(px[i], px[i + 1], px[i + 2]); if (m > 6) { const k = 6 / m; px[i] *= k; px[i + 1] *= k; px[i + 2] *= k; } if (y > Hh * 0.52) { const k = Math.min(1, (y - Hh * 0.52) / 60); px[i] += (0.2 - px[i]) * k; px[i + 1] += (0.21 - px[i + 1]) * k; px[i + 2] += (0.13 - px[i + 2]) * k; } }
  hdr.needsUpdate = true; scene.background = hdr; const pm = new THREE.PMREMGenerator(ren); scene.environment = pm.fromEquirectangular(hdr).texture; const rot = +(Q.get('rot') || 2); scene.backgroundRotation.y = scene.environmentRotation.y = rot;
  prog(t('l1')); const d = await status(); map = theMap(d.groups); setShell(map); addPacks(cfg.packs.filter((p) => !p.error)); one = map.floors.length === 1; tall = map.floors.length * FH + (one ? 0 : 2);
  { const k = Math.max((tall + 8) / 32.2, (Math.max(W, D * 1.3) + 8) / 28); HOME.t.set(W * 0.065, tall / 2 - 0.4, AT.z + 1); HOME.p.set(-18.3, 11.2, 53).multiplyScalar(k).add(HOME.t); }
  world = await makeWorld(scene, lite, { kind: map.scene, w: W, lift: !one }); mark('grounds');
  prog(t('l2')); const names = floorNames(map, d.groups, places()); bld = await building(scene, map, names); bld.root.add(crew); mark('building');
  await Promise.all(map.floors.map(async (x, i) => { const f = bld.floors[i], fl = new Floor(x), pos = new THREE.Vector3(AT.x, f.y, AT.z); await fl.build(); f.inside.add(fl.g); B[i] = Object.assign(f, { fl, pos, label: names[i], box: new THREE.Box3(new THREE.Vector3(pos.x - W / 2, f.y, pos.z - D / 2), new THREE.Vector3(pos.x + W / 2 + (one ? 0 : 2.7), f.y + FH, pos.z + D / 2)) }); Object.defineProperties(f, { nav: { get: () => fl.nav }, chairs: { get: () => fl.chairs }, fine: { get: () => fl.fine } }); }));
  if (!one) { const panel = $('floors'), all = document.createElement('button'); panel.hidden = false; all.textContent = t('whole'); all.dataset.f = -1; all.onclick = () => leave(); panel.append(all); [...B.keys()].reverse().forEach((i) => { const b = B[i], e = document.createElement('button'), n = document.createElement('b'), x = document.createElement('span'); e.dataset.f = i; n.textContent = i + 1; b.btnT = document.createTextNode(b.label); b.cnt = document.createElement('small'); x.append(b.btnT, b.cnt); e.append(n, x); e.onclick = () => (dress ? dress.go(i) : enter(i)); panel.append(e); }); }
  mark('rooms'); T = daytime({ ren, scene, sun, dir: SD, fill, bloom, bld, rooms: () => B.map((b) => b.inside), crew, world, screens: () => Object.values(SCR), size: [iw, Hh], light: (o) => S?.base(o), changed: () => { fitShadow(); wake(); }, mode: ['day', 'night'].includes(cfg.settings.time) ? cfg.settings.time : 'auto' }); $('time').value = T.mode;
  S = weather({ scene, sun, fill, ren, cam, ctl, lite, view: () => focus, mode: cfg.settings.weather, near: one ? 60 : 95, flash: !matchMedia('(prefers-reduced-motion:reduce)').matches, size: { min: [AT.x - W / 2 - 0.4, -1, AT.z - D / 2 - 0.4], max: [AT.x + W / 2 + (one ? 0 : 2.7) + 0.4, tall + 0.4, AT.z + D / 2 + 0.4], floor: (i) => B[i].pos.y, fh: FH } }); $('sky').value = S.mode;
  E = engine({ B, lift: bld.lift, changed: () => rows() });
  L = state.life = life({ E, B, people, held: (a) => sel === a, on: () => cfg.settings.life !== false });
  cams = studio(ren, scene); H = hud({ people, byId, select, watch, back, sel: () => sel, following: (a) => follow?.a === a, floorName: (f) => (one ? mapName(map) : B[f].label) }); state.H = H;
  K = state.K = cards({ O: () => O, B, byId, people, H, cam, labels, crew, at: AT, map: () => map, data: () => state.data, focus: () => focus, dress: () => dress, sel: () => sel, look: (i) => faceOf.get(i), chat: (id) => M.chat(id), focusOn: (id) => openLook(id), wake: () => api.touch(), overview: (i) => { if (walker) walkOn(false); stop(); if (fly) fly = null; if (focus !== i) show(i); else hint(); go(...inP(i), 1.1); },
    refresh: async (was, again) => { const s = sel?.m.id, w = follow?.keep && follow, f = w && w.a.m.id; if (again) await poll(); apply(state.data, false, was || new Map()); const a = byId.get(s); if (a && sel !== a) { sel = a; H.pick(); } const b = byId.get(f); if (b && follow?.a !== b) { watch(b, true); Object.assign(follow, w, { a: b }); } } });
  O = state.O = owners({ B, people, byId, H, at: AT, map: () => map, data: () => state.data, focus: () => focus, dress: () => dress, labels, open: (f, id) => (walker || !K.placing) && K.station(f, id) });
  M = state.M = menu({ byId, H, select, sel: () => sel, data: () => state.data, settings: (tab) => openSet(tab), touch: () => api.touch(),
    move: (fn) => { const at = focus >= 0 && !follow && !sel && !dress && !fly && cam.position.distanceTo(inP(focus)[0]) < 0.6; fn(); if (at) go(...inP(focus), 0.5); } });      // the open floor moves out from under the panel, unless the user turned the view
  prog(t('l3'), 90); apply(d); H.open('team'); $('live').textContent = t('live', d.stamp); show(-1); await Promise.all([...people.values()].map((a) => a.p.loading)); mark('people'); show(-1);
  { const [p, q] = one ? inP(0) : [HOME.p, HOME.t]; cam.position.copy(p); ctl.target.copy(q); }
  const f = Q.get('focus'); if (f !== null) { show(+f); const [p, t] = inP(+f); cam.position.copy(p); ctl.target.copy(t); }
  if (Q.get('cam')) { const v = Q.get('cam').split(',').map(Number); cam.position.fromArray(v); ctl.target.fromArray(v, 3); }
  const ag = Q.get('agent'); if (ag) { const a = [...people.values()].find((x) => x.m.short === ag || x.m.id === ag); if (a) select(a); }
  const load = () => Promise.all(['f', 'm'].flatMap((g) => ['idle_neutral_01', 'gestic_talk_neutral_01', 'gestic_listen_neutral_01', 'sit_chair_idle_neutral_01'].map((n) => clip(`${g}_${n}`)))).catch(() => {});
  ctl.update(); up = busyT = seenT = performance.now(); on = true; tick(); mark('first frame'); if (Q.has('stats')) setTimeout(heavy, 3000); setTimeout(() => { $('load').style.opacity = 0; $('load').style.pointerEvents = 'none'; setTimeout(() => $('load').remove(), 700); document.body.dataset.ready = 1; after(); }, 300); setTimeout(poll, 10000); setTimeout(load, 1500);
  if (!lite) { const tx = new Set(); scene.traverse((o) => { for (const m of [].concat(o.material || [])) for (const k of ['map', 'normalMap', 'roughnessMap', 'emissiveMap', 'metalnessMap']) if (m[k]?.image) tx.add(m[k]); }); const q = [...tx], step = () => { const t = q.pop(); if (t) { try { ren.initTexture(t); } catch {} setTimeout(step, 6); } }; setTimeout(step, 800); }
}
start().catch((e) => { console.error(e); prog(t('lErr', e.message)); });

// ---------- the close view: one person at work, only a small card. The office stays as it is and is not drawn meanwhile
const doing = (m) => (m.wait ? 'ask' : m.trouble ? 'bad' : m.status === 'working' ? 'working' : 'idle');
async function openLook(id) {
  const a = byId.get(id), box = $('fx'); if (!a || F || dress) return; const me = F = { id, ui: null, full: false }; box.className = ''; box.hidden = false; void box.offsetWidth; box.className = 'on'; document.body.classList.add('focusing'); document.activeElement?.blur?.(); addEventListener('keydown', lookKeys, true); wake();
  try {
    const [{ focusMode }] = await Promise.all([import('./focus.js'), new Promise((r) => setTimeout(r, 420))]), { side } = await import('./side.js'); if (F !== me) return; const o = cfg.settings.focus || {}, keep = (x) => set({ focus: { ...cfg.settings.focus, ...x } }).catch(() => {});
    const v = await focusMode({ ren, lite, host: box, look: a.look, seed: a.seed, hue: a.m.hue ?? 210, kind: doing(byId.get(id)?.m || a.m), scene: Q.get('scene') || o.scene, sound: o.sound !== false, vol: Number.isFinite(o.vol) ? Math.min(1, Math.max(0, o.vol)) : 0.5, save: (x) => keep(x), exit: () => shutLook() });
    if (F !== me) return v.free(); me.ui = v; me.side = side({ ui: box, bar: v.bar, v, keep, kept: o }); v.heard = me.side.vol; me.k = ''; closeLook(); wake();
  } catch (e) { console.error(e); if (F === me) shutLook(); }
}
state.closeUp = openLook;
function closeLook() { if (!F) return; const m = byId.get(F.id)?.m; if (!m) return shutLook(); const k = doing(m); if (F.ui && k !== F.k) F.ui.set(F.k = k); F.side?.info(m); }
function shutLook() {
  if (!F) return; const f = F, box = $('fx'); F = null; removeEventListener('keydown', lookKeys, true); if (f.full) call('/api/full', { on: false }).catch(() => {}); f.side?.free(); if (f.ui) f.ui.free(); else { box.hidden = true; box.className = ''; box.replaceChildren(); }
  document.body.classList.remove('focusing'); ren.shadowMap.needsUpdate = true; for (const a of people.values()) if (a.dirty) a.reset(); size(); hint(); api.touch();
}
function lookKeys(e) {                               // Esc leaves, F11 is the full screen, M is the sound, H is the card; no other key reaches the office
  const k = e.key; if (k === 'Tab' || ((k === ' ' || k === 'Enter' || k.startsWith('Arrow')) && $('fx').contains(e.target))) return; e.stopImmediatePropagation(); if (e.target.matches?.('input:not([type=range])') && k !== 'Escape' && k !== 'F11') return; if (k === 'Escape' || k === 'F11' || /^m$/i.test(k) || e.code === 'KeyM') e.preventDefault(); if (e.repeat) return;
  if (k === 'Escape') F?.side?.open ? F.side.shut() : shutLook(); else if (e.code === 'KeyH' && !e.ctrlKey && !e.altKey && !e.metaKey) F?.side?.flip(); else if (k === 'F11' && F) call('/api/full', { on: (F.full = !F.full) }).catch(() => {}); else if (e.code === 'KeyM' && !e.ctrlKey && !e.altKey && !e.metaKey) F?.ui?.mute();
}

// ---------- settings and decorating load only when they are opened
const api = { get menu() { return M; }, state, B, cam, ctl, el, scene, ren, lite, ray, aim, wake, rows, hint, touch: () => { busyT = seenT = performance.now(); wake(); }, get map() { return map; }, get focus() { return focus; }, get one() { return one; }, get people() { return people; }, look: (i) => faceOf.get(i), face: (i) => H?.face(i), nameOf: (ty) => (CAT[ty] ? pick(CAT[ty].n) : ty), select, enter: (i) => { show(i); go(...inP(i), 0.8); }, wall: (i, w) => { const m = B[i].wall, e = m.emissive.clone(), { emissiveIntensity, envMap, envMapIntensity } = m, r = m.envMapRotation.clone(); m.copy(wallMat(w, true)); m.emissive.copy(e); m.envMapRotation.copy(r); Object.assign(m, { emissiveIntensity, envMap, envMapIntensity }); m.needsUpdate = true; }, shadow: () => { ren.shadowMap.needsUpdate = true; }, areas, apply: (all) => apply(state.data, all), poll, crews: () => crews(state.data), show, crew, idle: () => !F && !dress && !fly && !walker?.moving && !document.querySelector('dialog[open]') && !!state.data, agent: async (on) => { const x = await import('./agentmap.js'); on ? x.startAgent(api) : x.stopAgent(); }, walk: (v, at) => walkOn(v, at), dress: (o) => { if (o) E.calm(); dress = o; document.body.classList.toggle('editing', !!o); hint(); areas(); ren.shadowMap.needsUpdate = true; wake(); if (!o && focus >= 0) go(...inP(focus), 0.8); }, stop: () => { stop(); unsel(); }, get cards() { return K; }, reframe: () => { const p = inP.last; if (dress && focus >= 0 && p && cam.position.distanceTo(p) < 0.6) go(...inP(focus), 0.45); } };
state.api = api; const openSet = async (tab) => { const { settings } = await import('./settings.js'); return settings(api, tab); }, openEd = async (i) => { if (walker) walkOn(false); const { editor } = await import('./editor.js'); return editor(api, i ?? (focus >= 0 ? focus : B.length - 1)); }; api.decorate = openEd;
const wb = $('walkBtn'); wb.onclick = () => { wb.blur(); walkOn(!walker).catch((e) => { console.error(e); walkOn(false); }); }; addEventListener('pagehide', () => { if (walker) sessionStorage.setItem('walk', JSON.stringify(walker.at)); });
$('setBtn').onclick = () => openSet(); $('decBtn').onclick = () => (dress ? dress.close() : openEd()); $('srcSet').onclick = () => openSet('data'); $('srcRetry').onclick = () => { notice.k = ''; poll(); }; $('srcPick').onclick = async () => { const { chooseDb } = await import('./settings.js'); if (await chooseDb()) location.reload(); }; $('srcHide').onclick = () => { $('srcBox').hidden = true; };
function after() { let x = null; try { x = JSON.parse(sessionStorage.getItem('back') || 'null'); sessionStorage.removeItem('back'); } catch { /* storage is off */ } if (cfg.settings.agentMaps === true) api.agent(true);
  let w = null; try { w = JSON.parse(sessionStorage.getItem('walk') || 'null'); sessionStorage.removeItem('walk'); } catch { /* storage is off */ } if (w && !x) walkOn(true, w).catch(console.error);      // a map change loads the page again: go on at the same place
  if (x?.edit !== undefined && B[x.edit]) openEd(x.edit); else if (x?.tab) openSet(x.tab); }
