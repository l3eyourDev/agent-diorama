// Weather round the building. It is made up here and never read from the internet.
// It changes light, sky and distance haze, and lets rain or snow fall outside only: nothing falls in the building,
// and nothing is drawn between the camera and an open floor.
import * as THREE from 'three';
import { wind, snowy } from './world.js';
import { SKY } from './cfg.js';

// sun, fill, env, exp: factors on the light of day or night. sky: how much of the sky the clouds cover. top, low: colours of the clouds. near, far: haze.
const LOOK = {
  clear: { sun: 1, fill: 1, env: 1, exp: 1, sky: 0, top: 0xb4c0cb, low: 0xc4d8ea, near: 95, far: 520, rain: 0, snow: 0, white: 0 },
  cloudy: { sun: 0.42, fill: 1.7, env: 0.95, exp: 0.96, sky: 0.86, top: 0x93a1af, low: 0xc3cdd5, near: 80, far: 440, rain: 0, snow: 0, white: 0 },
  rain: { sun: 0.2, fill: 1.7, env: 0.82, exp: 0.92, sky: 1, top: 0x76838f, low: 0xa6b1b9, near: 50, far: 300, rain: 0.6, snow: 0, white: 0 },
  storm: { sun: 0.1, fill: 1.4, env: 0.62, exp: 0.88, sky: 1, top: 0x414b57, low: 0x77838d, near: 40, far: 240, rain: 1, snow: 0, white: 0 },
  fog: { sun: 0.22, fill: 1.9, env: 0.9, exp: 0.97, sky: 1, top: 0xb9c2c7, low: 0xcbd2d5, near: 0, far: 90, rain: 0, snow: 0, white: 0 },
  snow: { sun: 0.35, fill: 1.8, env: 0.95, exp: 0.95, sky: 1, top: 0xaeb8c2, low: 0xd6dde2, near: 40, far: 240, rain: 0, snow: 1, white: 1 },
};
const PART = 25 * 60000;                             // Auto: a new weather at most every 25 minutes, the same for every window
export function autoNow(d = new Date()) {
  let x = (Math.floor(d.getTime() / PART) * 2654435761) >>> 0; x ^= x >>> 15; x = Math.imul(x, 2246822519) >>> 0; x ^= x >>> 13;
  const r = (x >>> 0) % 100, cold = [10, 11, 0, 1].includes(d.getMonth()); return r < 42 ? 'clear' : r < 66 ? 'cloudy' : r < 82 ? 'rain' : r < 88 ? 'storm' : r < 94 ? 'fog' : cold ? 'snow' : 'clear';
}

const BOX = `uniform vec3 uA,uB,uO,uP;uniform float uIn;
bool dry(vec3 p){                                    // in the building, or in front of the open floor
  if(p.x>uA.x&&p.x<uB.x&&p.z>uA.z&&p.z<uB.z&&(uIn>.5||p.y<uB.y))return true; if(uIn<.5)return false;
  vec3 d=p-cameraPosition,a=(uO-p)/d,b=(uP-p)/d,lo=min(a,b),hi=max(a,b); return min(min(hi.x,hi.y),hi.z)>max(max(max(lo.x,lo.y),lo.z),0.); }`;
const PLACE = `uniform vec3 uC;uniform float uT,uH;attribute vec4 d; vec3 at(float fall,vec2 drift){vec3 p=vec3(d.x*84.,fract(d.y-uT*fall/uH)*uH-.1,d.z*84.);p.xz+=drift;p.xz=mod(p.xz-uC.xz+42.,84.)+uC.xz-42.;return p;}`;

export function weather({ scene, sun, fill, ren, cam, ctl, lite, size, view, near = 95, mode = 'auto', flash = true }) {
  const now = {}, c0 = new THREE.Color(), c1 = new THREE.Color(), top = new THREE.Color(), low = new THREE.Color(), base = { fill: 0, exp: 1, haze: new THREE.Color(), night: false };
  const A = new THREE.Vector3(...size.min), Bx = new THREE.Vector3(...size.max), H = Math.max(42, Bx.y + 16);
  mode = SKY.includes(mode) ? mode : 'auto'; const U = { uT: { value: 0 }, uC: { value: new THREE.Vector3() }, uH: { value: H }, uA: { value: A }, uB: { value: Bx }, uO: { value: new THREE.Vector3() }, uP: { value: new THREE.Vector3() }, uIn: { value: 0 }, uK: { value: 0 }, uL: { value: new THREE.Color() }, uS: { value: 1 } };
  const N = lite ? 4200 : 8000; let kind = null, moving = false, rain = null, snow = null, next = 8, blink = 0;
  const cover = { value: 0 }, uTop = { value: top }, uLow = { value: low }, dome = new THREE.Mesh(new THREE.SphereGeometry(900, 24, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, transparent: true, depthWrite: false, fog: false, uniforms: { uTop, uLow, uK: cover, uF: { value: 0 }, uT: wind },
    vertexShader: 'varying vec3 vD;void main(){vD=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform vec3 uTop,uLow;uniform float uK,uF,uT;varying vec3 vD;
      float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);} float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
      void main(){vec3 d=normalize(vD);float y=max(d.y,0.);vec2 q=d.xz/(y+.22)*1.6+uT*.006;float c=n(q)*.6+n(q*2.3)*.28+n(q*5.1)*.12;vec3 k=mix(uLow,uTop*(.82+.4*c),smoothstep(.02,.42,y));gl_FragColor=vec4(k*(1.+uF*(.5+c)),uK);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }` }));
  dome.renderOrder = -5; dome.frustumCulled = false; dome.visible = false; scene.add(dome);

  const geo = (n, two) => { const D = new Float32Array(n * (two ? 8 : 4)); let s = 11; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < n; i++) { const a = [r(), r(), r()]; D.set([...a, two ? 0 : r()], i * (two ? 8 : 4)); if (two) D.set([...a, 1], i * 8 + 4); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * (two ? 6 : 3)), 3)); g.setAttribute('d', new THREE.BufferAttribute(D, 4)); return g; };
  const mat = (v, f) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: U, vertexShader: `${PLACE}\n${BOX}\nuniform float uK,uS;varying float a;void main(){${v}}`, fragmentShader: `uniform vec3 uL;varying float a;void main(){${f}}` });
  const show = (o) => { o.frustumCulled = false; o.renderOrder = 4; scene.add(o); return o; };
  const makeRain = () => show(new THREE.LineSegments(geo(N, true), mat('vec3 p=at(24.+4.*fract(d.x*9.),vec2(0.));bool off=dry(p);p+=vec3(.05,-.62,.02)*d.w;vec4 mv=viewMatrix*vec4(p,1.);a=uK*(1.-smoothstep(30.,86.,-mv.z))*(1.-.75*d.w);gl_Position=off||p.y<-.12?vec4(2.,2.,2.,1.):projectionMatrix*mv;', 'gl_FragColor=vec4(uL,a);')));
  const makeSnow = () => show(new THREE.Points(geo(N, false), mat('float t=uT*(.5+.4*d.w)+d.w*40.;vec3 p=at(1.5+1.1*d.w,vec2(sin(t),cos(t*.8))*.7);vec4 mv=viewMatrix*vec4(p,1.);a=uK*(1.-smoothstep(38.,92.,-mv.z));gl_Position=dry(p)?vec4(2.,2.,2.,1.):projectionMatrix*mv;gl_PointSize=clamp(uS*(.075+.06*d.w)/-mv.z,1.8,14.);', 'float r=length(gl_PointCoord-.5);if(r>.5)discard;gl_FragColor=vec4(uL,a*(1.-smoothstep(.2,.5,r)));')));

  function put() {                                   // the values of this moment on the scene
    const n = base.night, f = view() >= 0 ? 0.6 : 1, m = (k) => 1 + (now[k] - 1) * f;
    for (const [c, x] of [[top, now.top], [low, now.low]]) { c.copy(x); if (n) c.multiply(c0.setRGB(0.055, 0.075, 0.135)); }
    scene.fog.color.copy(base.haze).lerp(low, now.sky); cover.value = now.sky; dome.visible = now.sky > 0.01;
    sun.intensity = base.sun * m('sun'); fill.intensity = base.fill * m('fill'); scene.environmentIntensity = base.env * m('env'); ren.toneMappingExposure = base.exp * m('exp');
    snowy.value = now.white * (n ? 0.8 : 1); U.uL.value.setHex(now.snow > now.rain ? (n ? 0x9fb0cc : 0xffffff) : n ? 0xa9bbd6 : 0xeaf1f6);
  }
  const W = {
    get mode() { return mode; }, get kind() { return kind; }, put,
    // the light of day or night, before the weather
    base(o) { Object.assign(base, { sun: o.sun, fill: o.fill, env: o.env, exp: o.exp, night: o.night }); base.haze.setHex(o.haze); if (kind) put(); },
    set(m) { mode = SKY.includes(m) ? m : 'auto'; return W.check(); },
    check() { const k = mode === 'auto' ? autoNow() : mode; if (k === kind) return false; const first = !kind; kind = k; moving = true; if (first) W.tick(0, true); return true; },
    tick(dt, snap) {                                 // snap: the picture rested, so go to the new weather at once
      if (moving) { const L = LOOK[kind], k = snap ? 1 : 1 - Math.exp(-dt * 1.4); let far = 0; for (const p in L) { if (p === 'top' || p === 'low') { c1.setHex(L[p]); now[p] = now[p] ? now[p].lerp(c1, k) : c1.clone(); continue; } now[p] = now[p] === undefined ? L[p] : now[p] + (L[p] - now[p]) * k; far = Math.max(far, Math.abs(now[p] - L[p]) / (Math.abs(L[p]) + 1)); } if (far < 0.004) { for (const p in L) if (p !== 'top' && p !== 'low') now[p] = L[p]; moving = false; } put(); }
      const d = cam.position.distanceTo(ctl.target), i = view(), q = now.near === undefined ? 0 : Math.max(0, 1 - now.near / 95); // haze begins behind what you look at, so an open floor stays clear
      scene.fog.near = Math.min(near, now.near) + (Math.max(now.near, d * (i >= 0 ? 1.25 : 0.72)) - now.near) * q; scene.fog.far = scene.fog.near + now.far - now.near; dome.position.copy(cam.position);
      const r = now.rain > 0.01, s = now.snow > 0.01; if (r) rain ||= makeRain(); if (s) snow ||= makeSnow(); if (rain) { rain.visible = r; if (r) rain.geometry.setDrawRange(0, Math.round(N * now.rain) * 2); } if (snow) snow.visible = s;
      if (r || s) { U.uT.value = (U.uT.value + dt) % 3600; U.uC.value.lerpVectors(cam.position, ctl.target, i >= 0 ? 0.8 : 0.62); U.uIn.value = i >= 0 ? 1 : 0; if (i >= 0) { U.uO.value.copy(A).setY(size.floor(i)); U.uP.value.copy(Bx).setY(size.floor(i) + size.fh); } U.uK.value = s ? now.snow * 0.95 : (lite ? 0.55 : 0.6) * Math.min(1, now.rain * 1.6); U.uS.value = ren.domElement.height / (2 * Math.tan(cam.fov * Math.PI / 360)); }
      let b = 0; if (flash && kind === 'storm' && now.rain > 0.9) { next -= dt; if (next <= 0) { blink = 0.7; next = 9 + ((wind.value * 7919) % 11); } if (blink > 0) { blink -= dt; b = blink > 0.5 ? 0.9 : blink > 0.4 ? 0.25 : Math.max(0, blink) * 1.6; } }    // a soft light, at most one every 9 seconds
      if (b || dome.material.uniforms.uF.value) { dome.material.uniforms.uF.value = b * (base.night ? 6 : 1); fill.intensity = base.fill * (1 + (now.fill - 1) * (i >= 0 ? 0.6 : 1)) + b * (i >= 0 ? 0.25 : 0.8); }
    },
  };
  return W;
}
