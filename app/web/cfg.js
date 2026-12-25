// Everything the user chose, and the only place that talks to the app core (same window, no network).
import * as demo from './demo.js';
import { setLang, t, loc } from './i18n.js';
import { cleanMap, makeMap } from './maps.js';
export const cfg = { settings: {}, people: {}, places: {}, maps: {}, packs: [] }, src = { state: 'ok' };
async function ask(path, body) { const r = await fetch(path, body === undefined ? { cache: 'no-store' } : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }), d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || 'HTTP ' + r.status); return d; }
export const call = ask;
export const SKY = ['auto', 'clear', 'cloudy', 'rain', 'storm', 'fog', 'snow'];      // the weather that can be chosen
export async function loadCfg() { Object.assign(cfg, await ask('/api/config')); for (const k of ['settings', 'people', 'places', 'maps']) if (!cfg[k] || typeof cfg[k] !== 'object' || Array.isArray(cfg[k])) cfg[k] = {}; if (!Array.isArray(cfg.packs)) cfg.packs = []; setLang(cfg.settings.lang); }
export const set = (o) => { Object.assign(cfg.settings, o); return ask('/api/settings', cfg.settings); };
export const setPeople = () => ask('/api/people', cfg.people);
export const mapId = () => { const m = cfg.settings.map; return typeof m === 'string' && (cfg.maps[m] || ['tower', 'open', 'cafe', 'studio', 'aioffice'].includes(m)) ? m : 'tower'; };
export const places = (id = mapId()) => { const p = (cfg.places[id] = cfg.places[id] && typeof cfg.places[id] === 'object' ? cfg.places[id] : {}); p.sections = p.sections || {}; p.agents = p.agents || {}; return p; };
export const setPlaces = (id = mapId()) => ask('/api/places/' + id, places(id));
export const setMap = (m, id = mapId()) => { if (m) cfg.maps[id] = m; else delete cfg.maps[id]; return ask('/api/maps/' + id, m); };
export function theMap(groups, id = mapId()) { const m = cfg.maps[id] && cleanMap(cfg.maps[id], id); return m || makeMap(id, groups, places(id)); }
export async function status() {
  let d = null; if (!cfg.settings.demo) { d = await ask('/api/status'); Object.assign(src, { path: '', missing: null, message: '' }, d.source); if (src.state !== 'ok') d = null; } else src.state = 'ok';
  d = d || demo.status(cfg); d.demo = !!d.demo; for (const a of d.agents) { const n = cfg.people[a.id]?.name; a.first = a.short; if (typeof n === 'string' && n.trim()) a.short = n.trim(); }
  demoOn = d.demo; const by = new Map(d.sections.map((s) => [s.id, { id: s.id, name: s.name, m: [] }])), rest = { id: '', name: t('others'), m: [] }; for (const a of d.agents) (by.get(a.section) || rest).m.push(a);
  d.groups = [...by.values(), rest].filter((g) => g.m.length).map((g) => ({ ...g, n: g.m.length })); d.stamp = new Date().toLocaleTimeString(loc(), { hour: '2-digit', minute: '2-digit', second: '2-digit' }); return d;
}
let demoOn = false; export const isDemo = () => demoOn;
export const lines = async (agent, before) => (demoOn ? demo.lines(agent) : ask('/api/lines?' + new URLSearchParams({ agent: agent || '', before: before || '' })));
// The menus. The demo office answers by itself: nothing is read and nothing is sent.
export const menuData = async (what, agent) => (demoOn ? demo.menu(what, cfg, agent) : ask(`/api/${what}?` + new URLSearchParams({ agent: agent || '' })));
export const chat = async (body) => (demoOn ? demo.chat(body, cfg) : ask('/api/chat', body));
// ---- looks: every agent keeps the same look, and two agents share an automatic one only when all are taken.
// The automatic look counts everybody, also hidden agents and agents with their own choice: so one choice never changes another person.
export const LOOKS = ['Business_Female_01', 'Business_Female_02', ...[1, 2, 3, 4, 5, 6, 7].map((n) => 'Business_Male_0' + n), ...['01', '05', '08', '09', '14', '15', '17'].map((n) => 'Female_Adult_' + n), ...['01', '02', '03', '05', '06', '07', '08', '09', '10', '11', '12', '13', '14', '16', '17', '20'].map((n) => 'Male_Adult_' + n), 'Medical_Male_03', 'Security_Male_01', 'Wood_Male_01'];
export const lookName = (l) => { const [, k, n] = l.match(/^(.*)_(\d+)$/); return `${t('lk.' + k)} ${+n}`; };
export const woman = (l) => l.includes('Female');
export function looks(agents, auto) {
  const out = new Map(), used = new Set(), ids = new Set(agents.map((a) => a.id)); for (const [id, p] of Object.entries(cfg.people)) if (p?.vis === 'hidden') ids.add(id);
  for (const a of agents) if (LOOKS.includes(a.look)) { out.set(a.id, a.look); used.add(a.look); }      // the demo people
  for (const id of [...ids].sort()) { if (out.has(id)) continue; let h = 11; for (const c of id) h = (h * 33 + c.charCodeAt(0)) >>> 0; let i = h % LOOKS.length; if (used.size < LOOKS.length) while (used.has(LOOKS[i])) i = (i + 1) % LOOKS.length; out.set(id, LOOKS[i]); used.add(LOOKS[i]); }
  if (!auto) for (const id of ids) { const l = cfg.people[id]?.look; if (LOOKS.includes(l)) out.set(id, l); } return out;
}
