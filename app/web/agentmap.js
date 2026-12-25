// Map edits by an agent on this computer: watch one folder, check, back up, use, and write a picture back.
// Runs only while the user has this switched on in the settings.
import * as THREE from 'three';
import { cfg, call, set, mapId, theMap, setMap } from './cfg.js';
import { t, pick } from './i18n.js';
import { toast, fail } from './ui.js';
import { CAT } from './cat.js';
import { FLOORS, rectOf } from './floor.js';
import { WALLS, W, D } from './building.js';
import { cleanMap } from './maps.js';
import { checkMap } from './mapcheck.js';

let timer = 0, sent = '', busy = false;
const known = () => ({ items: new Set(Object.keys(CAT)), floors: FLOORS, walls: WALLS });
const catalog = () => ({ items: Object.entries(CAT).map(([id, c]) => ({ t: id, name: pick(c.n), group: c.cat, width: c.s?.[0], height: c.s?.[1], depth: c.s?.[2], onWall: !!c.wall, onTable: !!c.on })), floorMaterials: FLOORS, wallMaterials: WALLS });

// every floor from above, with item names and a grid in metres
function picture(api) {
  const { ren, scene } = api, floors = api.B.length, mx = W / 2 + 1.5, mz = D / 2 + 1, w = 1100, h = Math.round((w * mz) / mx), out = document.createElement('canvas'), g = out.getContext('2d');
  out.width = w; out.height = h * floors;
  const eye = new THREE.OrthographicCamera(-mx, mx, mz, -mz, 1, 200), size = ren.getSize(new THREE.Vector2()), dpr = ren.getPixelRatio(), was = api.focus, crew = api.crew.visible;
  ren.setPixelRatio(1); ren.setSize(w, h, false); api.crew.visible = false; eye.up.set(0, 0, -1);
  try { for (let k = 0; k < floors; k++) {
    api.show(k); const { near, far } = scene.fog; Object.assign(scene.fog, { near: 1e5, far: 2e5 }); const b = api.B[floors === 1 ? 0 : k], y = b.pos.y; b.sides.forEach((s) => { s.full.visible = false; s.low.visible = true; });
    eye.position.set(b.pos.x, y + 60, b.pos.z); eye.lookAt(b.pos.x, y, b.pos.z); ren.shadowMap.needsUpdate = true; ren.render(scene, eye); Object.assign(scene.fog, { near, far });
    const top = (floors - 1 - k) * h, px = (x) => ((x + mx) / (2 * mx)) * w, pz = (z) => top + ((z + mz) / (2 * mz)) * h; g.drawImage(ren.domElement, 0, top, w, h);
    g.strokeStyle = 'rgba(0,0,0,.22)'; g.fillStyle = '#000'; g.font = '12px sans-serif'; g.textAlign = 'center'; g.lineWidth = 1;
    for (let x = Math.ceil(-W / 4) * 2; x <= W / 2; x += 2) { g.beginPath(); g.moveTo(px(x), pz(-D / 2)); g.lineTo(px(x), pz(D / 2)); g.stroke(); g.fillText(String(x), px(x), pz(D / 2) + 14); }
    for (let z = Math.ceil(-D / 4) * 2; z <= D / 2; z += 2) { g.beginPath(); g.moveTo(px(-W / 2), pz(z)); g.lineTo(px(W / 2), pz(z)); g.stroke(); g.fillText(String(z), px(-W / 2) - 14, pz(z) + 4); }
    g.lineWidth = 3; g.strokeStyle = '#fff';
    for (const i of api.map.floors[k].items) { const r = rectOf(i), x = px(r.x), z = pz(r.z); g.strokeText(i.t, x, z); g.fillText(i.t, x, z); }
    g.textAlign = 'left'; g.font = 'bold 18px sans-serif'; g.strokeText(`floors[${k}]`, 8, top + 22); g.fillText(`floors[${k}]`, 8, top + 22);
  } } finally { ren.setPixelRatio(dpr); ren.setSize(size.x, size.y, false); api.crew.visible = crew; api.show(was); ren.shadowMap.needsUpdate = true; api.wake(); }
  return out.toDataURL('image/png');
}

const reload = (why) => { sessionStorage.setItem('agent', why); location.href = '/'; };
export async function undoAgent() {
  const x = await call('/api/agent', { do: 'undo' }); if (x.none || !x.id) return false;
  const old = x.map && cleanMap(x.map, x.id); await setMap(old || null, x.id); await set({ map: x.id }); return true;
}

async function look(api) {
  if (busy || !api.idle()) return; busy = true;
  try {
    const s = await call('/api/agent'); if (!s.on) return stopAgent();
    const groups = api.state.data.groups, id = mapId(), now = cleanMap(theMap(groups), id), key = JSON.stringify(now);
    if (key !== sent && JSON.stringify(cleanMap(api.map, id)) === key) { sent = key; await call('/api/agent', { do: 'state', current: now, catalog: catalog(), picture: picture(api) }); }
    if (s.edit === undefined && !s.tooBig) return;
    const r = s.tooBig ? { error: 'edit.json is larger than 1 MB' } : checkMap(s.edit, id, known()), done = (ok, message) => call('/api/agent', { do: 'done', ok, message });
    if (r.error) { await done(false, r.error); toast(t('agBad', r.error)); return; }
    if (r.undo) { const ok = await undoAgent(); await done(ok, ok ? 'the last change was undone' : 'there is nothing to undo'); if (ok) reload('undone'); return; }
    await call('/api/agent', { do: 'backup', id, map: cfg.maps[id] || null }); await setMap(r.map, id); await set({ map: id }); await done(true, 'the new map is in use'); reload('done');
  } catch (e) { console.error('agent map', e); } finally { busy = false; }
}

export function stopAgent() { clearInterval(timer); timer = 0; sent = ''; }
export function startAgent(api) {
  if (timer) return; timer = setInterval(() => look(api), 2000); look(api);
  const why = sessionStorage.getItem('agent'); sessionStorage.removeItem('agent');
  if (why === 'done') toast(t('agDone'), [t('undo'), () => undoAgent().then((ok) => ok && reload('undone'), fail)]); else if (why === 'undone') toast(t('agUndone'));
}
export const agentUndoNow = () => undoAgent().then((ok) => (ok ? reload('undone') : toast(t('agNone'))), fail);
