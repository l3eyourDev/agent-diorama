// The window glass: rain drops that sit, grow, join and run down, a misty pane that they wipe clear, and the blurred world behind it.
import * as THREE from 'three';
import { rnd } from './kit.js';

const HALF = new THREE.Color().setRGB(0.5, 0.5, 0), R = Math.random, rr = (a, b) => a + (b - a) * R(), VIEW = [-1.35, -0.32, 2.05, 1.025];      // the part of the outside in the picture: left, bottom, width, height (tangents)

// ---- our own drawings of the outside, one sharp and one far out of focus
function paint(kind) {
  const W = 1024, H = 512, r = rnd({ rain: 5, blue: 9, winter: 14 }[kind]), cv = () => Object.assign(document.createElement('canvas'), { width: W, height: H }), a = cv(), c = a.getContext('2d'), hz = H * (1 + VIEW[1] / VIEW[3]), dots = [], halo = [];
  const grad = (y0, y1, ...s) => { const g = c.createLinearGradient(0, y0, 0, y1); s.forEach(([k, x]) => g.addColorStop(k, x)); return g; }, dot = (x, y, s, col, al) => dots.push([x, y, s, col, al]);
  if (kind === 'rain') {
    c.fillStyle = grad(0, H, [0, '#070d1c'], [0.45, '#131a33'], [0.68, '#33263f'], [0.72, '#1a1626']); c.fillRect(0, 0, W, H);
    for (const [n, h0, h1, col, on] of [[26, 90, 250, '#1a1f38', 0.2], [18, 60, 210, '#10142a', 0.3], [12, 30, 130, '#090c1b', 0.26]]) for (let i = 0; i < n; i++) {
      const w = 34 + r() * 60, x = (i / n) * W + r() * 30 - 20, h = h0 + r() * (h1 - h0), y = hz - h + 26; c.fillStyle = col; c.fillRect(x, y, w, H); const cool = r() < 0.3;
      for (let yy = y + 7; yy < hz + 10; yy += 9) for (let xx = x + 5; xx < x + w - 5; xx += 8) if (r() < on * (0.35 + 0.65 * r())) { c.fillStyle = cool ? `rgba(150,196,255,${0.35 + r() * 0.5})` : `rgba(255,${176 + r() * 50 | 0},${88 + r() * 60 | 0},${0.4 + r() * 0.6})`; c.fillRect(xx, yy, 4, 5); if (r() < 0.1) dot(xx, yy, 7 + r() * 9, cool ? '150,190,255' : '255,178,92', 0.16 + r() * 0.24); }
      if (r() < 0.3) { c.fillStyle = '#ff5040'; c.fillRect(x + w / 2, y - 4, 3, 4); dot(x + w / 2, y - 4, 9, '255,70,56', 0.4); }
    }
    c.fillStyle = grad(hz + 6, H, [0, '#0b0b16'], [1, '#17131d']); c.fillRect(0, hz + 6, W, H); for (let i = 0; i < 46; i++) { const x = r() * W, y = hz + 4 + r() ** 1.6 * 130, k = r(), col = k < 0.55 ? '255,176,84' : k < 0.72 ? '255,72,58' : k < 0.86 ? '90,214,190' : '224,232,255'; dot(x, y, 10 + r() * 17 + (y - hz) * 0.07, col, 0.2 + r() * 0.42); c.fillStyle = `rgb(${col})`; c.beginPath(); c.arc(x, y, 3.4, 0, 7); c.fill(); }
    for (let i = 0; i < 5; i++) { const x = 70 + r() * (W - 200), y = hz - 40 - r() * 80, col = ['255,96,150', '84,220,214', '255,160,60'][i % 3]; c.fillStyle = `rgba(${col},.9)`; c.fillRect(x, y, 8, 34); dot(x, y + 8, 19, col, 0.34); dot(x, y + 27, 17, col, 0.3); }
  } else if (kind === 'blue') {
    c.fillStyle = grad(0, H, [0, '#0e2140'], [0.4, '#244a78'], [0.66, '#5b87ad'], [0.74, '#3a628a'], [1, '#1c3a5c']); c.fillRect(0, 0, W, H);
    for (const [n, h0, h1, col] of [[34, 40, 90, '#456f97'], [24, 60, 140, '#2d5279'], [11, 130, 330, '#10294a']]) for (let i = 0; i < n; i++) { const x = (i / n) * W + r() * 40, h = h0 + r() * (h1 - h0), y = hz + 26 - h; c.fillStyle = col; c.fillRect(x - 3, y + h * 0.4, 6, H); for (let k = 0; k < 26; k++) { c.beginPath(); c.arc(x + (r() - 0.5) * h * 0.62, y + r() * h * 0.55, 6 + r() * h * 0.13, 0, 7); c.fill(); } }
    c.fillStyle = grad(hz + 12, H, [0, 'rgba(122,160,192,.6)'], [1, 'rgba(26,52,82,.95)']); c.fillRect(0, hz + 12, W, H);
    for (const [x, s] of [[96, 0.95], [262, 0.5], [418, 0.72], [548, 0.42], [690, 0.85], [905, 0.6]]) { const y = hz - 98 * s; c.fillStyle = '#0c1c30'; c.fillRect(x - 2.5 * s, y, 5 * s, 170 * s); const g = c.createRadialGradient(x, y, 0, x, y, 100 * s); g.addColorStop(0, 'rgba(255,226,176,.95)'); g.addColorStop(0.08, 'rgba(255,206,140,.62)'); g.addColorStop(1, 'rgba(200,210,220,0)'); c.fillStyle = g; c.fillRect(x - 130, y - 130, 260, 260); halo.push([x, y, 170 * s, 0.5]); dot(x, y, 15 * s, '255,168,74', 0.86); }
  } else {
    c.fillStyle = grad(0, H, [0, '#0c1531'], [0.42, '#26305c'], [0.67, '#6a5a86'], [0.72, '#8d8fb8'], [1, '#59618c']); c.fillRect(0, 0, W, H); c.fillStyle = '#aab2d6'; for (let i = 0; i < 90; i++) c.fillRect(r() * W, r() * H * 0.5, 1.4, 1.4);
    c.fillStyle = '#4a5280'; c.beginPath(); c.moveTo(0, hz); for (let x = 0; x <= W; x += 16) c.lineTo(x, hz - 62 - Math.sin(x * 0.008) * 28 - Math.sin(x * 0.021 + 2) * 14); c.lineTo(W, hz + 50); c.lineTo(0, hz + 50); c.fill();
    const fir = (x, y, s, dark) => { for (let k = 0; k < 5; k++) { const w = s * (0.13 + k * 0.075), yy = y - s + k * s * 0.18; c.fillStyle = dark; c.beginPath(); c.moveTo(x, yy); c.lineTo(x + w, yy + s * 0.27); c.lineTo(x - w, yy + s * 0.27); c.fill(); c.fillStyle = 'rgba(214,222,246,.8)'; c.beginPath(); c.moveTo(x, yy); c.lineTo(x + w * 0.62, yy + s * 0.15); c.lineTo(x + w * 0.1, yy + s * 0.1); c.lineTo(x - w * 0.55, yy + s * 0.16); c.fill(); } };
    c.fillStyle = '#a9b0d4'; c.beginPath(); c.moveTo(0, hz - 8); for (let x = 0; x <= W; x += 16) c.lineTo(x, hz - 6 - Math.sin(x * 0.011 + 1) * 12); c.lineTo(W, H); c.lineTo(0, H); c.fill();
    for (let i = 0; i < 8; i++) { const x = 40 + i * 128 + r() * 46, w = 56 + r() * 28, h = 40 + r() * 14, y = hz + 22 + r() * 26; c.fillStyle = '#3a2f42'; c.fillRect(x, y - h, w, h); c.fillStyle = '#dfe4f7'; c.beginPath(); c.moveTo(x - 9, y - h + 3); c.lineTo(x + w / 2, y - h - 34); c.lineTo(x + w + 9, y - h + 3); c.fill(); for (let k = 0; k < 3; k++) { const wx = x + 8 + k * (w / 3 - 2); c.fillStyle = '#ffc766'; c.fillRect(wx, y - h + 13, 10, 14); dot(wx + 5, y - h + 20, 12 + r() * 5, '255,186,92', 0.45); } }
    for (let i = 0; i < 15; i++) fir(r() * W, hz + 30 + r() * 40, 66 + r() * 80, '#1d2745'); for (let i = 0; i < 44; i++) { const k = r(), x = r() * W, y = hz + 8 - Math.abs(Math.sin(x * 0.012)) * 40 + r() * 52, col = k < 0.45 ? '255,190,100' : k < 0.64 ? '255,92,80' : k < 0.82 ? '110,224,150' : '130,180,255'; dot(x, y, 6 + r() * 8, col, 0.25 + r() * 0.4); c.fillStyle = `rgb(${col})`; c.beginPath(); c.arc(x, y, 2.6, 0, 7); c.fill(); }
  }
  const b = cv(), g = b.getContext('2d'); g.filter = `blur(${kind === 'blue' ? 5 : 8}px)`; g.drawImage(a, -12, -12, W + 24, H + 24); g.filter = 'blur(1.1px)'; g.globalCompositeOperation = 'screen';
  for (const [x, y, s, al] of halo) { const q = g.createRadialGradient(x, y, 0, x, y, s); q.addColorStop(0, `rgba(255,160,70,${al})`); q.addColorStop(0.25, `rgba(255,158,80,${al * 0.42})`); q.addColorStop(0.6, `rgba(230,170,120,${al * 0.13})`); q.addColorStop(1, 'rgba(200,200,210,0)'); g.fillStyle = q; g.fillRect(x - s, y - s, s * 2, s * 2); }
  if (kind === 'blue') g.globalCompositeOperation = 'source-over';
  for (const [x, y, s, col, al] of dots) { const q = g.createRadialGradient(x, y, 0, x, y, s); q.addColorStop(0, `rgba(${col},${al * 0.72})`); q.addColorStop(0.8, `rgba(${col},${al * 0.86})`); q.addColorStop(0.93, `rgba(${col},${al})`); q.addColorStop(1, `rgba(${col},0)`); g.fillStyle = q; g.beginPath(); g.arc(x, y, s, 0, 7); g.fill(); }
  return [a, b].map((v) => { const t = new THREE.CanvasTexture(v); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t; });
}

export class Glass {
  // w, h: size of the window in metres; ox, oy: its corner in the room (z grows to the left of the picture)
  constructor(ren, lite, w, h) {
    this.ren = ren; this.w = w / 1.75; this.h = h / 1.75; const k = lite ? 2048 : 3072, rh = Math.round((k * h) / w); this.N = lite ? 1700 : 2400;
    this.rt = new THREE.WebGLRenderTarget(k, rh, { depthBuffer: false, generateMipmaps: false }); this.wipe = new THREE.WebGLRenderTarget(k / 2, rh / 2, { depthBuffer: false, format: THREE.RedFormat });
    this.cam = new THREE.Camera(); this.sc = new THREE.Scene(); this.sw = new THREE.Scene(); this.fade = new THREE.Scene();
    const quad = new THREE.PlaneGeometry(2, 2), mk = (n) => { const g = new THREE.InstancedBufferGeometry(); g.index = quad.index; g.attributes.position = quad.attributes.position; const a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute('d', a); g.instanceCount = 0; return g; };
    const vs = 'attribute vec4 d; uniform vec2 s; varying vec2 p; varying float e; void main(){ p=position.xy; e=d.w; vec2 q=d.xy+position.xy*vec2(d.z,d.z*(1.+d.w)); gl_Position=vec4(q/s*2.-1.,0.,1.); }', un = { s: { value: new THREE.Vector2(this.w, this.h) } }, base = { uniforms: un, vertexShader: vs, depthTest: false, depthWrite: false, transparent: true };
    // a drop: round at the bottom, thinner at the top when it runs
    this.gd = mk(this.N); this.gw = mk(90);
    this.sc.add(this.md = new THREE.Mesh(this.gd, new THREE.ShaderMaterial({ ...base, fragmentShader: 'varying vec2 p; varying float e; void main(){ vec2 q=p; float t=clamp(e*1.2,0.,1.); q.x*=1.+t*.75*smoothstep(-.3,1.,p.y); q.y+=t*.12; float r=dot(q,q); if(r>1.) discard; gl_FragColor=vec4(q*.5+.5,sqrt(1.-r),smoothstep(1.,.72,r)); }' })));
    this.sw.add(this.mw = new THREE.Mesh(this.gw, new THREE.ShaderMaterial({ ...base, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, fragmentShader: 'varying vec2 p; varying float e; void main(){ gl_FragColor=vec4(smoothstep(1.,.45,length(p))); }' })));
    this.fade.add(this.mf = new THREE.Mesh(quad, new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.ReverseSubtractEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: 'void main(){gl_FragColor=vec4(1./255.);}' })));
    for (const m of [this.md, this.mw, this.mf]) m.frustumCulled = false; this.quad = quad;
    const px = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); px.needsUpdate = true; this.px = px;
    this.mat = new THREE.ShaderMaterial({
      uniforms: { drops: { value: this.rt.texture }, wipe: { value: this.wipe.texture }, sharp: { value: px }, blur: { value: px }, t: { value: 0 }, mode: { value: 0 }, gain: { value: 1 }, mist: { value: 0.2 }, veil: { value: new THREE.Color() }, lamp: { value: new THREE.Color() }, view: { value: new THREE.Vector4(...VIEW) }, size: { value: new THREE.Vector2(w, h) } },
      vertexShader: 'varying vec2 u; varying vec3 w; void main(){ u=uv; vec4 q=modelMatrix*vec4(position,1.); w=q.xyz; gl_Position=projectionMatrix*viewMatrix*q; }',
      fragmentShader: `varying vec2 u; varying vec3 w; uniform sampler2D drops,wipe,sharp,blur; uniform float t,mode,gain,mist; uniform vec3 veil,lamp; uniform vec4 view; uniform vec2 size;
      float h1(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      float ns(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y); }
      float fb(vec2 p){ return ns(p)*.5+ns(p*2.1+7.)*.28+ns(p*4.3+3.)*.15+ns(p*8.7)*.07; }
      float disc(vec2 p,vec2 c,float r){ float d=length(p-c); return smoothstep(r,r*.82,d)*(.72+.28*smoothstep(r*.5,r*.95,d)); }
      vec3 moving(vec2 s){ vec3 c=vec3(0.);
        if(mode<1.5) for(int i=0;i<6;i++){ float f=float(i),dir=mod(f,2.)*2.-1.,v=.018+.011*h1(vec2(f,2.)),x=fract(h1(vec2(f,5.))+t*v*dir)*2.3-1.45,y=-.075-.03*mod(f,2.)-.012*h1(vec2(f,8.)); vec3 k=dir>0.?vec3(1.,.13,.09):vec3(1.,.86,.62); float a=mode<.5?.34:.2; c+=k*a*(disc(s,vec2(x,y),.021)+disc(s,vec2(x+.033,y),.021)); }
        else for(int i=0;i<4;i++){ float f=float(i),z=mix(15.,46.,f/3.); vec2 p=s*z; p.y+=t*(1.5+f*.5); p.x+=sin(t*.35+f*2.+p.y*.22)*.9+t*.22; vec2 g=floor(p),q=fract(p)-.5; float r=h1(g+f*17.); if(r>.4){ vec2 o=(vec2(h1(g+3.),h1(g+9.))-.5)*.5; c+=vec3(.86,.9,1.)*smoothstep(.2*(.55+r*.5),.02,length(q-o))*mix(.75,.34,f/3.); } }
        return c; }
      vec3 world(vec2 s,float m){ vec2 q=(s-view.xy)/view.zw; vec3 c=mix(texture2D(sharp,q).rgb,texture2D(blur,q).rgb,m);
        if(mode<.5){ float a=0.; for(int i=0;i<2;i++){ float f=float(i); vec2 p=vec2(s.x*(70.+f*50.)+s.y*5.,s.y*(3.2-f)+t*(4.6+f)); float r=h1(floor(p)); a+=step(.86,r)*smoothstep(.5,.1,abs(fract(p.x)-.5))*smoothstep(0.,.5,fract(p.y))*smoothstep(1.,.6,fract(p.y)); } c+=vec3(.30,.36,.5)*a*.05; }
        if(mode>.5&&mode<1.5){ float f=fb(vec2(s.x*2.2-t*.025,s.y*5.+sin(t*.05)*.3)); float k=smoothstep(.55,-.1,s.y)*smoothstep(.25,.8,f)*.62; c=mix(c,vec3(.25,.41,.58),k); }
        return c+moving(s); }
      void main(){
        vec3 d=normalize(w-cameraPosition); vec2 s=vec2(d.z,d.y)/max(-d.x,.05); vec4 g=texture2D(drops,u); float cl=texture2D(wipe,u).r; vec2 m=u*size;
        float grit=.9+.2*ns(m*150.); vec3 c=world(s,1.-cl*.42); float edge=min(min(m.x,size.x-m.x),min(m.y,size.y-m.y)); float fog=mist*(1.-cl)*(.72+.5*fb(m*2.3))*grit; fog+=mist*.8*smoothstep(.34,0.,m.y)*(1.-cl*.7);
        if(mode>1.5){ vec2 pm=vec2(mod(m.x,size.x/3.),m.y); float e2=min(min(pm.x,size.x/3.-pm.x),min(pm.y,size.y-pm.y)); float n=fb(m*13.)*.75+ns(m*70.)*.25; float fr=smoothstep(.0,.3,n*.27-e2*.72+.02); fog=max(fog,fr*.85*(.65+.35*ns(m*170.))); }
        c=mix(c,veil,clamp(fog,0.,.95));
        if(g.a>.01){ vec2 n=(g.rg-.5)*2.; vec3 r=world(s*.72-n*vec2(-.34,.3)+vec2(0.,.05),.22); float hh=g.b; r*=mix(.32,1.28,smoothstep(.0,.62,hh)); r+=lamp*pow(max(0.,1.-length(n-vec2(-.42,.46))*1.9),2.)*.9; r+=veil*.35*pow(max(0.,1.-length(n-vec2(.1,-.66))*1.5),2.); c=mix(c,r,g.a); }
        gl_FragColor=vec4(c*gain,1.); }` });
    this.d = []; this.n = 0; this.ft = 0;
  }
  scene(kind) {
    this.kind = kind; for (const k of ['sharp', 'blur']) if (this.mat.uniforms[k].value !== this.px) this.mat.uniforms[k].value.dispose(); const u = this.mat.uniforms; [u.sharp.value, u.blur.value] = paint(kind); u.mode.value = { rain: 0, blue: 1, winter: 2 }[kind]; u.gain.value = { rain: 1.55, blue: 1.0, winter: 1.25 }[kind]; u.mist.value = { rain: 0.34, blue: 0.3, winter: 0.1 }[kind]; u.veil.value.set({ rain: 0x36405e, blue: 0x5d86ab, winter: 0xc9d4ee }[kind]); u.lamp.value.set({ rain: 0xffc58a, blue: 0xcfe2ff, winter: 0xffd2a0 }[kind]).multiplyScalar(kind === 'blue' ? 0.4 : 0.9);
    this.rate = { rain: 46, blue: 0.7, winter: 0 }[kind]; this.max = { rain: this.N, blue: this.N * 0.4, winter: this.N * 0.05 }[kind]; this.d = []; const w = this.w, h = this.h; for (let i = 0; i < this.max * 0.85; i++) this.d.push(this.drop(R() * w, R() * h, (kind === 'rain' ? 0.0021 : 0.0016) + R() ** (kind === 'rain' ? 3.4 : 5) * (kind === 'rain' ? 0.0088 : 0.004)));
    const old = this.ren.getRenderTarget(); this.ren.setRenderTarget(this.wipe); this.ren.setClearColor(0, 1); this.ren.clear(); this.ren.setRenderTarget(old); for (let i = 0; i < 700 && kind === 'rain'; i++) this.step(1 / 30, i > 420);
  }
  drop(x, y, r) { return { x, y, r, v: 0, to: 0, w: 0, s: 0, tr: rr(0.006, 0.02), k: rr(0.0078, 0.0125) }; }
  // the rain: hits, joins, runs in stops and starts, leaves small drops behind
  step(dt, wipes = true) {
    const D = this.d, L = []; this.acc = (this.acc || 0) + dt * this.rate; while (this.acc > 1) { this.acc--; const x = R() * this.w, y = R() * this.h, r = 0.0018 + R() ** 3.4 * 0.0068; let hit = null; for (const o of D) if (Math.abs(o.x - x) < o.r && Math.abs(o.y - y) < o.r) { hit = o; break; } if (hit) hit.r = Math.cbrt(hit.r ** 3 + r ** 3); else D.push(this.drop(x, y, r)); }
    for (let i = D.length - 1; i >= 0; i--) {
      const o = D[i]; if (o.r < o.k && !o.v) { if (this.kind === 'rain') o.r += dt * 0.000035; continue; }
      o.w -= dt; if (o.w < 0) { o.w = rr(0.15, 1.5); o.to = R() < 0.24 ? 0.004 : rr(0.05, 0.34) * Math.min(1.6, o.r / 0.009); o.dx = rr(-0.012, 0.012); } o.v += (o.to - o.v) * Math.min(1, dt * 4); const dy = o.v * dt; o.y -= dy; o.x += o.dx * dy * 9; o.s = Math.min(0.85, o.v * 3.2); o.tr -= dy;
      if (o.tr < 0) { o.tr = rr(0.012, 0.05); const r = o.r * rr(0.14, 0.4); D.push(this.drop(o.x + rr(-0.3, 0.3) * o.r, o.y + o.r * 1.9, r)); o.r = Math.cbrt(Math.max(1e-9, o.r ** 3 - r ** 3 * 1.1)); } if (o.r < 0.0052) { o.v = o.s = 0; o.k = rr(0.0085, 0.0125); }
      if (o.y < -0.02) { o.dead = true; continue; } L.push(o);
    }
    for (const o of L) for (const q of D) if (q !== o && !q.dead && q.y < o.y + o.r * 0.4 && Math.abs(q.x - o.x) < (o.r + q.r) * 0.82 && o.y - q.y < o.r * 1.5 + q.r) { o.r = Math.min(0.0165, Math.cbrt(o.r ** 3 + q.r ** 3)); q.dead = true; }
    if (L.length || D.length > this.max) { let extra = D.length - this.max; this.d = D.filter((o) => !o.dead && !(extra > 0 && !o.v && o.r < 0.004 && extra-- > 0)); }
    if (wipes) { const a = this.gw.attributes.d; let n = 0; for (const o of L) if (n < 90) a.setXYZW(n++, o.x, o.y, o.r * 1.02, 0.25); this.gw.instanceCount = n; a.needsUpdate = true; this.draw(this.wipe, n ? this.sw : null, (this.ft = (this.ft + 1) % 3) === 0 ? this.fade : null); }
  }
  draw(rt, a, b, clear) { const r = this.ren, o = r.getRenderTarget(), ac = r.autoClear; r.autoClear = false; r.setRenderTarget(rt); if (clear) { r.setClearColor(HALF, 0); r.clear(); } if (b) r.render(b, this.cam); if (a) r.render(a, this.cam); r.setRenderTarget(o); r.autoClear = ac; }
  tick(dt) {
    this.mat.uniforms.t.value += dt; if (this.rate || !this.once) this.step(dt); const a = this.gd.attributes.d; let n = 0; for (const o of this.d) if (n < this.N) a.setXYZW(n++, o.x, o.y, o.r, o.s); this.gd.instanceCount = n; a.needsUpdate = true; this.draw(this.rt, this.sc, null, true); this.once = true;
  }
  free() { this.rt.dispose(); this.wipe.dispose(); for (const k of ['sharp', 'blur']) this.mat.uniforms[k].value.dispose(); this.mat.dispose(); this.gd.dispose(); this.gw.dispose(); this.quad.dispose(); for (const m of [this.md, this.mw, this.mf]) m.material.dispose(); }
}
