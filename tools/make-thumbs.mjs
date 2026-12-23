// Makes app/assets/people/<look>/thumb.webp, the small pictures in the look picker, from the 3D characters.
// Start the test build first (tools/build.mjs --dev) with WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9333
import { readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const dir = fileURLToPath(new URL('../app/assets/people/', import.meta.url)), looks = readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
const page = (await (await fetch(`http://127.0.0.1:${process.env.PORT || 9333}/json`)).json()).find((x) => x.type === 'page'), ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
const run = (expression) => new Promise((ok, no) => { ws.onmessage = (e) => { const r = JSON.parse(e.data).result; r.exceptionDetails ? no(new Error(r.exceptionDetails.exception?.description)) : ok(r.result.value); }; ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } })); });

const inPage = async (names) => {
  const T = await import('three'), { Person, warm } = await import('/web/people.js'), W = 176, H = 216, V = new T.Vector3(), out = {};
  const ren = new T.WebGLRenderer({ antialias: true, alpha: true }); ren.setSize(W * 2, H * 2, false); ren.toneMapping = T.ACESFilmicToneMapping; ren.toneMappingExposure = 1.1;
  const sc = new T.Scene(), cam = new T.PerspectiveCamera(24, W / H, 0.05, 20), key = new T.DirectionalLight(0xfff0dc, 3), rim = new T.DirectionalLight(0xcfe4ff, 1.8);
  key.position.set(1.2, 1.8, 2.4); rim.position.set(-2, 1.6, -1); sc.add(key, rim, new T.HemisphereLight(0xffffff, 0xcbb9a6, 1.7));
  for (const n of names) {
    await warm(n); const p = new Person(n, 0); await p.loading; await p.play(['idle_neutral_01']); p.t = 1; p.root.rotation.y = 0.22; sc.add(p.root); p.update(0); p.root.updateMatrixWorld(true);
    p.by.Bip01_Head.getWorldPosition(V); cam.position.set(V.x * 0.5, V.y - 0.03, V.z + 1.98); cam.lookAt(V.x * 0.5, V.y - 0.165, V.z); ren.render(sc, cam);
    const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(ren.domElement, 0, 0, W, H); out[n] = c.toDataURL('image/webp', 0.84).split(',')[1]; p.free();
  }
  ren.dispose(); ren.forceContextLoss(); return out;
};
let sum = 0;
for (let i = 0; i < looks.length; i += 6) for (const [n, b] of Object.entries(await run(`(${inPage})(${JSON.stringify(looks.slice(i, i + 6))})`))) { const d = Buffer.from(b, 'base64'); sum += d.length; writeFileSync(`${dir}${n}/thumb.webp`, d); }
console.log(looks.length, 'pictures,', sum, 'bytes'); ws.close();
