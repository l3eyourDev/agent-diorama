// Small portraits, made from the real 3D characters on this page. Nothing is saved to a file.
import * as THREE from 'three';
import { clip } from './people.js';

const S = 256, OUT = 132, V = new THREE.Vector3();
export function studio(ren, main) {
  const sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(26, 1, 0.05, 10), key = new THREE.DirectionalLight(0xfff0dc, 2.6), rim = new THREE.DirectionalLight(0xcfe4ff, 1.6), q = [];
  key.position.set(1.2, 1.6, 2.2); rim.position.set(-2, 1.4, -1.2); sc.add(key, rim, new THREE.HemisphereLight(0xffffff, 0xcbb9a6, 0.9)); sc.background = new THREE.Color();
  const calm = {}; for (const g of ['f', 'm']) clip(g + '_idle_neutral_01').then((c) => { calm[g] = c; }).catch(() => {});       // every portrait uses the same calm pose
  const ok = (p) => p.ready && p.clips.length && calm[p.g] && [].concat(p.mesh.material).every((m) => !m.map || m.map.image?.complete !== false && m.map.image);
  function shot(p, hue) {
    const ms = [].concat(p.mesh.material), em = ms.map((m) => m.envMap); ms.forEach((m) => { m.envMap = null; });       // portraits always use daylight
    const r = p.root, up = r.parent, pos = r.position.clone(), ry = r.rotation.y, vis = r.visible, typ = p.typing, was = { clips: p.clips, ci: p.ci, t: p.t, ct: p.ct, ww: p.ww, rw: p.rw, hw: p.hw, up: p.up, snap: p.snap }, c0 = calm[p.g], ex = ren.toneMappingExposure, w = innerWidth, h = innerHeight, k = S / ren.getPixelRatio();
    sc.add(r); r.position.set(0, 0, 0); r.rotation.y = 0; r.visible = true; p.typing = 0; Object.assign(p, { clips: [{ c: c0, map: c0.bones.map((n) => p.by[n] || null) }], ci: 0, t: 1, ct: 0, ww: 0, rw: 0, hw: 0, up: 0, snap: null }); p.update(0); sc.environment = main.environment; sc.environmentRotation.copy(main.environmentRotation); sc.environmentIntensity = 0.8; sc.background.setHSL(hue / 360, 0.42, 0.74); sc.updateMatrixWorld(true);
    p.by.Bip01_Head.getWorldPosition(V); cam.position.set(V.x + 0.16, V.y + 0.1, V.z + 0.86); cam.lookAt(V.x, V.y + 0.055, V.z); cam.updateMatrixWorld();
    ren.toneMappingExposure = 1.05; ren.setRenderTarget(null); ren.setViewport(0, 0, k, k); ren.setScissor(0, 0, k, k); ren.setScissorTest(true); ren.render(sc, cam);
    const c = document.createElement('canvas'); c.width = c.height = OUT; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(ren.domElement, 0, ren.domElement.height - S, S, S, 0, 0, OUT, OUT);
    ren.setScissorTest(false); ren.setViewport(0, 0, w, h); ren.toneMappingExposure = ex; (up || main).add(r); r.position.copy(pos); r.rotation.y = ry; r.visible = vis; p.typing = typ; Object.assign(p, was); p.update(0); ms.forEach((m, i) => { m.envMap = em[i]; });
    return c.toDataURL('image/jpeg', 0.9);
  }
  return { ask(p, hue, done) { q.push({ p, hue, done }); }, drop(p) { for (let i = q.length; i--; ) if (q[i].p === p) q.splice(i, 1); }, step() { const i = q.findIndex((o) => ok(o.p)); if (i < 0) return; const [o] = q.splice(i, 1); try { o.done(shot(o.p, o.hue)); } catch (e) { console.error('portrait', e); } }, get left() { return q.length; } };
}
