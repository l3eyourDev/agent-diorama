// Demo office: made-up agents and made-up work, for a look around without OpenBot. Nothing here comes from a real workspace.
import { lang } from './i18n.js';
const P = [['Nova', 'Lead', 'Business_Female_02'], ['Milo', 'Planner'], ['Suki', 'Designer', 'Female_Adult_08'], ['Tara', 'Illustrator', 'Female_Adult_01'], ['Finn', 'Video editor'], ['Olive', 'Copywriter', 'Female_Adult_15'], ['Rafi', 'App builder'], ['June', 'Tester', 'Female_Adult_17'], ['Koda', 'Web builder'], ['Pim', 'Data helper'], ['Theo', 'Reviewer'], ['Lina', 'Researcher', 'Business_Female_01'], ['Bao', 'Fact checker'], ['Iris', 'Reader', 'Female_Adult_14'], ['Otto', 'Archivist'], ['Zuri', 'Support', 'Female_Adult_09'], ['Hugo', 'Scheduler'], ['Maya', 'Translator', 'Female_Adult_05'], ['Remy', 'Watcher'], ['Elio', 'Fixer']];
const S = [['demo-lead', 'Demo Lead', 'ทีมนำ (ตัวอย่าง)', 0, 2], ['demo-art', 'Demo Creative', 'ทีมครีเอทีฟ (ตัวอย่าง)', 2, 6], ['demo-app', 'Demo Build', 'ทีมสร้างแอป (ตัวอย่าง)', 6, 11], ['demo-lab', 'Demo Research', 'ทีมค้นคว้า (ตัวอย่าง)', 11, 15], ['demo-care', 'Demo Care', 'ทีมดูแล (ตัวอย่าง)', 15, 20]];
const L = [['Sample line: I am drawing three cover ideas', 'ข้อความตัวอย่าง: กำลังร่างปกสามแบบ'], ['Sample line: checking the numbers in the table', 'ข้อความตัวอย่าง: กำลังตรวจตัวเลขในตาราง'], ['Sample line: the first test passed, two to go', 'ข้อความตัวอย่าง: ผ่านทดสอบแรกแล้ว เหลืออีกสอง'], ['Sample line: reading the long guide', 'ข้อความตัวอย่าง: กำลังอ่านคู่มือฉบับยาว'], ['Sample line: writing a short summary', 'ข้อความตัวอย่าง: กำลังเขียนสรุปสั้น ๆ'], ['Sample line: putting the page together', 'ข้อความตัวอย่าง: กำลังประกอบหน้าเว็บ']];
const W = [['Sample task: make a poster for the tea shop', 'งานตัวอย่าง: ทำโปสเตอร์ร้านชา'], ['Sample task: test the sign-up form', 'งานตัวอย่าง: ทดสอบฟอร์มสมัคร'], ['Sample task: find five quiet cafes', 'งานตัวอย่าง: หาคาเฟ่เงียบ ๆ ห้าร้าน'], ['Sample task: translate the menu', 'งานตัวอย่าง: แปลเมนู']];
const tx = (p) => p[lang() === 'th' ? 1 : 0], aid = (i) => 'demo-' + P[i][0].toLowerCase(), T0 = Date.now(), iso = (t) => new Date(t).toISOString();
const st = (i, step) => { const r = (i * 7 + step * 3) % 10; return i % 9 === 8 ? 'paused' : r < 4 ? 'working' : 'idle'; };
// who raises a hand and who has a problem in this step; both kinds can be seen from the start
const asks = (i, s) => (s % 4 < 3 && i === [2, 11, 7, 16, 5][Math.floor(s / 4) % 5]) || (i === 15 && Math.floor(s / 4) % 2 === 0), bad = (i, s) => (s + 2) % 6 < 5 && i === [9, 12, 6, 13][Math.floor((s + 2) / 6) % 4];
const care = (i, s) => (asks(i, s) ? { wait: { kind: i === 15 ? 'approve' : 'ask', at: iso(T0 + (s - (s % 4)) * 45000 - 180000 - i * 1000), n: 1 } } : bad(i, s) ? { trouble: { kind: ['failed', 'limit', 'error'][Math.floor((s + 2) / 6) % 3], at: iso(T0 + (s - ((s + 2) % 6)) * 45000 - 60000) } } : null);
const step = () => Math.floor((Date.now() - T0) / 45000), GO = [[0, 6], [1, 2], [6, 7], [11, 5], [2, 4], [15, 16], [9, 12], [7, 6], [1, 11], [13, 14]];
function hands() { const out = [], n = Math.floor((Date.now() - T0) / 25000); for (let k = n; k > n - 9; k--) { const [a, b] = GO[((k % GO.length) + GO.length) % GO.length]; out.push({ id: 'demo-h' + k, from: aid(a), to: aid(b), at: iso(T0 + k * 25000), src: k % 3 ? 'mate' : 'user', work: tx(W[((k % 4) + 4) % 4]), ask: '' }); } return out; }
const now = (i, s) => ({ id: `demo-${i}-${s}`, at: iso(T0 + s * 45000), text: tx(L[(i + s) % L.length]), job: null });
export function status(cfg) {
  const s = step(), agents = P.map(([n, w, look], i) => { const q = S.find((x) => i >= x[3] && i < x[4]), c = care(i, s), x = c ? 'idle' : st(i, s); return { id: aid(i), full: n + ' (demo)', short: n, title: w + ' (demo)', model: 'demo', look, hue: (i * 47) % 360, status: x, section: q[0], private: false, ...c, ...(x === 'working' ? { now: now(i, s) } : {}) }; }).filter((a) => cfg.people[a.id]?.vis !== 'hidden');
  for (const a of agents) { const p = cfg.people[a.id]; if (p?.vis === 'private') { a.private = true; delete a.now; } }
  return { agents, sections: S.map((q) => ({ id: q[0], name: tx([q[1], q[2]]) })), handoffs: hands(), missing: [], text: true, today: usage(cfg).today, source: { state: 'ok', path: '' }, demo: true };
}
export function lines(agent) {
  const s = step(), rows = []; for (let k = s; k > s - 6; k--) P.forEach((_, i) => { if ((!agent || agent === aid(i)) && st(i, ((k % 10) + 10) % 10) === 'working') { const l = L[(((i + k) % 6) + 6) % 6]; rows.push({ k: 'line', id: `demo-${i}-${k}`, agent: aid(i), job: null, at: iso(T0 + k * 45000), text: tx(l) }); } });
  if (!agent) rows.push(...hands().map((h) => ({ k: 'hand', ...h }))); else rows.push(...hands().filter((h) => h.from === agent || h.to === agent).map((h) => ({ k: 'hand', ...h }))); rows.sort((a, b) => (a.at < b.at ? 1 : -1)); return { rows: rows.slice(0, 40), next: null };
}

// ---- the menus of the demo office
const MODELS = [['demo-large', 3, 15], ['demo-small', 0.4, 2], ['demo-local', 0, 0]], mdl = (i) => (i % 7 === 3 ? 2 : i % 3 ? 1 : 0), HOUR = 36e5, shown = (cfg) => P.map((_, i) => i).filter((i) => cfg.people[aid(i)]?.vis !== 'hidden'), open = (cfg) => shown(cfg).filter((i) => cfg.people[aid(i)]?.vis !== 'private');
function usage(cfg) {
  const part = (days) => {
    const zero = () => ({ in: 0, cached: 0, write: 0, out: 0, tokens: 0, cost: null, n: 0, free: 0 }), sum = zero(), A = [], M = new Map();
    const add = (x, q) => { for (const k of ['in', 'cached', 'write', 'out', 'tokens', 'n', 'free']) x[k] += q[k]; if (q.cost != null) x.cost = (x.cost || 0) + q.cost; };
    for (const i of shown(cfg)) {
      const m = mdl(i), q = zero(); for (let d = 0; d < days; d++) { const w = ((i * 37 + d * 53) % 90) + 10, n = 1 + (w % 5); q.in += w * 410; q.cached += w * 5200; q.write += w * 330; q.out += w * 95; q.n += n; }
      q.tokens = q.in + q.cached + q.write + q.out; if (m === 2) q.free = q.n; else { const [, a, b] = MODELS[m]; q.cost = (q.in * a + q.cached * a * 0.1 + q.write * a * 1.25 + q.out * b) / 1e6; }
      add(sum, q); A.push({ key: aid(i), ...q }); if (!M.has(m)) M.set(m, { key: MODELS[m][0], via: 'demo', ...zero() }); add(M.get(m), q);
    }
    const by = (a, b) => b.tokens - a.tokens; return { ...sum, agents: A.sort(by), models: [...M.values()].sort(by) };
  };
  return { today: part(1), week: part(7), month: part(30) };
}
const R = [[0, ['Sample routine: morning summary', 'งานประจำตัวอย่าง: สรุปตอนเช้า'], { kind: 'daily', time: '08:00' }, 'ok'], [3, ['Sample routine: weekly picture set', 'งานประจำตัวอย่าง: ชุดภาพประจำสัปดาห์'], { kind: 'weekly', weekday: 1, time: '09:30' }, 'ok'], [9, ['Sample routine: check the shop numbers', 'งานประจำตัวอย่าง: ตรวจตัวเลขร้าน'], { kind: 'interval', amount: 2, unit: 'hours' }, 'failed'], [16, ['Sample routine: remind about the meeting', 'งานประจำตัวอย่าง: เตือนประชุม'], { kind: 'once' }, null], [18, ['Sample routine: watch the night log', 'งานประจำตัวอย่าง: เฝ้าดูบันทึกกลางคืน'], { kind: 'daily', time: '23:00' }, 'off']];
const SK = ['sample-drawing', 'sample-writing', 'sample-testing', 'sample-research', 'sample-charts', 'sample-video'], F = [['sample-poster.png', 1840000, 2], ['sample-report.pdf', 412000, 11], ['sample-menu-th.docx', 38000, 17], ['sample-numbers.xlsx', 96000, 9], ['sample-cover.png', 2310000, 3], ['sample-notes.txt', 820, 13]];
export function menu(what, cfg, agent) {
  const ok = new Set(open(cfg).map(aid)), see = new Set(shown(cfg).map(aid)), s = step(), at = (n) => iso(T0 - n * HOUR);
  if (what === 'usage') return usage(cfg);
  if (what === 'activity') { const rows = hands().filter((h) => see.has(h.from) && see.has(h.to)).map((h) => ({ k: 'hand', ...h, ...(ok.has(h.from) && ok.has(h.to) ? {} : { src: 'private', work: '' }) })); for (let k = s; k > s - 14; k--) { const i = (((k * 5) % 20) + 20) % 20, id = aid(i); if (see.has(id)) rows.push({ k: ((k % 5) + 5) % 5 === 3 ? 'fail' : 'done', id: 'demo-t' + k, agent: id, at: iso(T0 + k * 45000 - 9000), job: ok.has(id) ? tx(W[((k % 4) + 4) % 4]) : null }); } return { rows: rows.sort((a, b) => (a.at < b.at ? 1 : -1)), text: true }; }
  if (what === 'routines') { const next = (p) => { const d = new Date(T0); if (p.kind === 'interval') return at(-1.4); if (p.kind === 'once') return at(-26); const [h, m] = p.time.split(':'); d.setHours(+h, +m, 0, 0); while (d <= T0 || (p.weekday != null && d.getDay() !== p.weekday)) d.setDate(d.getDate() + 1); return d.toISOString(); }; return { rows: R.filter((r) => see.has(aid(r[0]))).map(([i, n, p, l], k) => ({ id: 'demo-r' + k, name: ok.has(aid(i)) ? tx(n) : null, on: l !== 'off', zone: '', plan: [p.kind === 'once' ? { ...p, at: at(-26) } : p], next: l === 'off' ? null : next(p), last: l ? { status: l === 'failed' ? 'failed' : 'succeeded', at: at(k * 7 + 0.6) } : null, agent: aid(i) })) }; }
  if (what === 'skills') return { rows: open(cfg).filter((i) => i % 4 !== 2).map((i) => ({ agent: aid(i), skills: SK.filter((_, k) => (i + k) % 3 === 0).map((name, k) => ({ name, n: ((i * 3 + k * 5) % 11) + 1, at: at(i + k * 9) })) })) };
  if (what === 'library') return { rows: F.filter((f) => ok.has(aid(f[2]))).map(([name, size, i], k) => ({ id: 'demo-f' + k, name, agent: aid(i), size, image: name.endsWith('.png'), at: at(k * 5 + 1) })) };
  if (what === 'talk') { const i = P.findIndex((_, k) => aid(k) === agent); return { rows: ok.has(agent) ? [{ id: 'a', at: at(3), me: true, text: tx(W[i % 4]) }, { id: 'b', at: at(2.8), me: false, text: tx(L[i % L.length]) }] : [], text: true }; }
  return { rows: [] };
}
const SENT = new Map();
export function chat({ do: what, agent, id, delivery }, cfg) {   // only looks like a talk: nothing leaves this page
  const i = P.findIndex((_, k) => aid(k) === agent); if (i < 0 || !open(cfg).includes(i)) return { state: 'bad' }; const waits = asks(i, step());
  if (what === 'ready') return { state: waits ? 'waits' : 'ready' }; if (what === 'send') { if (waits) return { state: 'waits' }; if (!SENT.has(id)) SENT.set(id, Date.now()); return { state: 'sent', delivery: id }; }
  const n = Date.now() - (SENT.get(delivery) || 0); return n < 1500 ? { state: 'queued' } : n < 5000 ? { state: 'running' } : { state: 'completed', answer: tx(['Sample answer: I got your message. This is the demo office, so no real agent works on it.', 'คำตอบตัวอย่าง: ได้รับข้อความแล้ว นี่คือออฟฟิศตัวอย่าง จึงไม่มี agent จริงทำงานนี้']) };
}
