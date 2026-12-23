// The settings window: everything is chosen here, no file has to be edited by hand.
import { cfg, src, call, set, SKY, setPeople, mapId, places, setPlaces, setMap, theMap, status, LOOKS, lookName, looks } from './cfg.js';
import { t, pick } from './i18n.js';
import { h, btn, sel, row, colour, toast, fail, sure } from './ui.js';
import { BASES } from './templates.js';
import { cleanMap, floorOf, floorNames, mapName, newId, seatNames, str, MAXF } from './maps.js';

export async function chooseDb() { try { const r = await call('/api/pick', { kind: 'db', title: t('choose') }); return !!r.ok; } catch (e) { toast(t(['missing', 'notdb', 'schema', 'error'].includes(e.message) ? 'src.' + e.message : 'src.error')); return false; } }
const WALLS = ['white_plaster_02', 'beige_wall_001', 'red_brick_03', 'oak_veneer_01', 'walnut_veneer', 'weathered_plank_siding', 'exterior_wall_cladding_02'], ID = /^(?!__)[\w:.-]{1,100}$/, obj = (o) => (o && typeof o === 'object' && !Array.isArray(o) ? o : {});
const reload = (tab) => { sessionStorage.setItem('back', JSON.stringify({ tab })); location.href = '/'; };
const save = async (name, data, title = t('expMap')) => { try { const r = await call('/api/pick', { kind: 'save', title, name, data }); if (r.ok) toast(t('saved')); } catch (e) { fail(e); } };
const open = async (title) => { const r = await call('/api/pick', { kind: 'open', title }); return r.data; };
let dlg = null;

export async function settings(api, tab) {
  dlg?.close(); const data = api?.state.data || await status(), groups = data.groups, body = h('div', { class: 'body' }), nav = h('nav'), d = (dlg = h('dialog', { id: 'set', class: 'ui', 'aria-label': t('settings') }, h('div', { class: 'wrap' }, nav, body)));
  const T = { general, map: maps, people, packs, data: source, backup, about }, K = { general: 'sGeneral', map: 'sMap', people: 'sPeople', packs: 'sPacks', data: 'sData', backup: 'sBackup', about: 'sAbout' };
  const show = (k) => { nav.querySelectorAll('[data-k]').forEach((b) => { b.className = b.dataset.k === k ? 'on' : ''; }); body.replaceChildren(); body.scrollTop = 0; T[k](); };
  nav.append(h('h2', { text: t('settings') }), ...Object.keys(T).map((k) => btn(t(K[k]), () => show(k), '', { 'data-k': k })), btn(t('close'), () => d.close(), 'x'));
  const was = api?.cards?.snap(); d.onclose = () => { d.remove(); if (dlg === d) dlg = null; api?.cards?.keep(was); api?.touch(); }; d.onclick = (e) => { if (e.target === d) d.close(); };
  const add = (...x) => body.append(...x.filter(Boolean)), help = (k) => h('p', { class: 'help', text: t(k) }), check = (v, on) => { const e = h('input', { type: 'checkbox' }); e.checked = v; e.onchange = () => on(e.checked); return e; };
  document.body.append(d); d.showModal(); show(T[tab] ? tab : 'general');

  function general() {
    const S = cfg.settings, put = (o, re) => set(o).then(() => (re ? reload('general') : 0), fail);
    add(h('h3', { text: t('sGeneral') }), row(t('language'), sel([['en', 'English'], ['th', 'Thai · ไทย']], S.lang === 'th' ? 'th' : 'en', (v) => put({ lang: v }, 1))),
      row(t('graphics'), sel([['light', t('light')], ['pretty', t('pretty')]], S.mode === 'pretty' ? 'pretty' : 'light', (v) => put({ mode: v }, 1))), help('modeTip'),
      row(t('timeL'), sel([['auto', t('auto')], ['day', t('day')], ['night', t('night')]], S.time || 'auto', (v) => { const e = document.getElementById('time'); if (api && e) { e.value = v; e.dispatchEvent(new Event('change')); } else put({ time: v }); })), help('timeTip'),
      row(t('weatherL'), sel(SKY.map((k) => [k, t('w.' + k)]), SKY.includes(S.weather) ? S.weather : 'auto', (v) => { const e = document.getElementById('sky'); if (api && e) { e.value = v; e.dispatchEvent(new Event('change')); } else put({ weather: v }); })), help('weatherH'),
      h('h3', { text: t('notifyT') }), row(t('notifyL'), check(S.notify !== false, (v) => put({ notify: v }))), row(t('notifySoundL'), check(S.notifySound !== false, (v) => put({ notifySound: v }))), help('notifyH'),
      h('div', { class: 'row' }, btn(t('notifyTry'), () => call('/api/notify', {}).then((r) => toast(t(r.shown ? 'notifyOk' : 'notifyOff'))).catch(fail))), h('h3', { text: t('fx.t') }), h('div', { class: 'row' }, btn(t('fx.pick'), () => call('/api/pick', { kind: 'music', title: t('fx.pick') }).then((r) => { if (r.path || r.ok) { S.musicDir = r.path || 'x'; toast(t('fx.picked')); show('general'); } }).catch(fail)), S.musicDir && btn(t('fx.back'), () => put({ musicDir: 'auto' }).then(() => { delete S.musicDir; show('general'); }))), help(S.musicDir ? 'fx.own' : 'fx.help'), row(t('yt.onL'), check(S.tubeOn === true, (v) => put({ tubeOn: v }))), help('yt.setH'), web(), h('h3', { text: t('showT') }),
      row(t('roomNames'), check(S.roomNames !== false, (v) => put({ roomNames: v }).then(() => api?.areas()))),
      row(t('showText'), check(S.showText === true, (v) => put({ showText: v }, 1))), help('showTextH'), row(t('chatL'), check(S.chat === true, (v) => put({ chat: v }).then(() => api?.menu?.again()))), help('chatH'), help('gRisk'), row(t('useDemo'), check(S.demo === true, (v) => put({ demo: v }, 1))), help('useDemoH'));
  }

  function maps() {
    const now = mapId(), card = (id, name, text, mine) => h('div', { class: 'card' + (id === now ? ' on' : '') }, h('b', { text: name }), h('small', { text: text + (!mine && cfg.maps[id] ? ` · ${t('edited')}` : '') }), id === now ? h('span', { class: 'tagx', text: '✓ ' + t('inUse') }) : btn(t('use'), () => set({ map: id }).then(() => reload('map'), fail)));
    const own = Object.keys(cfg.maps).filter((k) => !BASES[k]).map((k) => [k, cleanMap(cfg.maps[k], k)]).filter(([, m]) => m), m = cleanMap(theMap(groups), now) || theMap(groups), was = { w: m.shell.w, d: m.shell.d }, note = h('b', { text: t('unsaved') }); note.hidden = true; const ch = () => { note.hidden = false; };
    add(h('h3', { text: t('tpl') }), h('div', { class: 'cards' }, ...Object.entries(BASES).map(([k, b]) => card(k, pick(b.n), pick(b.d)))));
    if (own.length) add(h('h3', { text: t('mine') }), h('div', { class: 'cards' }, ...own.map(([k, o]) => card(k, mapName(o), `${pick(BASES[o.base].n)} · ${o.shell.w} × ${o.shell.d} m · ${o.floors.length}`, 1))));
    const store = async (o, id) => { await setMap(o, id); await set({ map: id }); reload('map'); };
    add(h('div', { class: 'row' }, btn(t('copyMap'), () => { const id = newId(); store({ ...m, id, name: t('myCopy', mapName(m)) }, id).catch(fail); }), btn(t('expMap'), () => save(mapName(m), { ...m, name: mapName(m) })),
      btn(t('impMap'), async () => { try { const x = await open(t('impMap')); if (x === undefined) return; const id = newId(), o = cleanMap(x, id); if (!o) return toast(t('badFile')); await store(o, id); } catch (e) { fail(e); } }),
      BASES[now] ? btn(t('resetMap'), async () => { if (await sure(t('sure'), t('sureReset'))) setMap(null, now).then(() => reload('map'), fail); }, 'bad', { disabled: !cfg.maps[now] }) : btn(t('delMap'), async () => { if (await sure(t('sure'), t('sureDel'))) store2().catch(fail); }, 'bad')));
    const store2 = async () => { await setMap(null, now); await set({ map: m.base }); reload('map'); };
    const s = m.shell, text = (v, n, on, ph = '') => { const e = h('input', { type: 'text', maxlength: n, placeholder: ph }); e.value = v; e.oninput = () => { on(str(e.value, n)); ch(); }; return e; }, numb = (v, lo, hi, on) => { const e = h('input', { type: 'number', min: lo, max: hi, step: 0.5 }); e.value = v; e.onchange = () => { const x = Math.min(hi, Math.max(lo, +e.value || lo)); e.value = x; on(x); ch(); }; return e; }, opt = (keys, p, v, on) => sel(keys.map((k) => [k, t(p + k)]), v, (x) => { on(x); ch(); });
    add(h('h3', { text: `${t('building')} · ${mapName(m)}` }), help('mapHint'), row(t('mapNameL'), text(m.name, 60, (v) => { m.name = v; }, mapName(m))), row(t('sign'), text(s.sign, 40, (v) => { s.sign = v; })), row(t('width'), numb(s.w, 8, 32, (v) => { s.w = v; })), row(t('depth'), numb(s.d, 7, 20, (v) => { s.d = v; })),
      row(t('style'), opt(['office', 'brick', 'cafe', 'home'], 'st.', s.style, (v) => { s.style = v; })), row(t('outWall'), opt(WALLS, 'm.', s.wall.mat, (v) => { s.wall.mat = v; }), colour(s.wall.color, (v) => { s.wall.color = v; ch(); }), btn(t('natural'), () => { s.wall.color = 0xffffff; ch(); })), row(t('trim'), colour(s.trim, (v) => { s.trim = v; ch(); })),
      row(t('roof'), opt(['garden', 'flat', 'none'], 'rf.', s.roof, (v) => { s.roof = v; })), row(t('scene'), opt(['park', 'lawn', 'plain'], 'sc.', m.scene, (v) => { m.scene = v; })), h('h3', { text: t('floorsL') }), help('customName'));
    const L = h('div'), go = async (edit) => { keepWalls(m, was); const o = cleanMap(m, now); await setMap(o); if (edit === undefined) reload('map'); else { sessionStorage.setItem('back', JSON.stringify({ edit })); location.href = '/'; } }, swap = (i, j) => { [m.floors[i], m.floors[j]] = [m.floors[j], m.floors[i]]; ch(); draw(); };
    const draw = () => { const names = floorNames({ floors: m.floors.map((f) => ({ ...f, name: '' })) }, groups, places()), n = m.floors.length; L.replaceChildren(...m.floors.map((f, i) => h('div', { class: 'row line' }, h('b', { text: String(i + 1) }), text(f.name, 40, (v) => { f.name = v; }, names[i]), btn('↑', () => swap(i, i + 1), '', { title: t('up'), 'aria-label': t('up'), disabled: i === n - 1 }), btn('↓', () => swap(i, i - 1), '', { title: t('down'), 'aria-label': t('down'), disabled: !i }), btn(t('dupFloor'), () => { m.floors.splice(i + 1, 0, { ...structuredClone(f), id: newId('f') }); ch(); draw(); }, '', { disabled: n >= MAXF }), btn(t('openEdit'), () => go(i).catch(fail)), btn(t('del'), async () => { if (f.items.length && !(await sure(t('sure'), t('delFloorQ')))) return; m.floors.splice(i, 1); ch(); draw(); }, 'bad', { disabled: n < 2 }))).reverse(), btn('+ ' + t('addFloor'), () => { const o = m.floors.at(-1); m.floors.push({ id: newId('f'), name: '', wall: { ...o.wall }, ground: { ...o.ground }, cloth: o.cloth, rooms: [], items: [] }); ch(); draw(); }, '', { disabled: n >= MAXF })); };
    draw(); add(L, h('div', { class: 'row' }, btn(t('apply'), () => go().catch(fail), 'pri'), note));
  }

  function people() {
    const map = api?.map || theMap(groups), P = places(), names = floorNames(map, groups, P), fl = map.floors.map((f, i) => [f.id, `${i + 1} · ${names[i]}`]).reverse(), look = looks(data.agents);
    const redo = async () => { try { await setPlaces(); api?.apply(true); api?.touch(); } catch (e) { fail(e); } }, again = () => { const y = body.scrollTop; show('people'); body.scrollTop = y; };
    if (api) add(h('div', { class: 'tipbox' }, h('b', { text: t('bulkT') }), h('p', { text: t('bulkH') }), btn(t('goPic'), () => d.close(), 'pri')));
    if (map.floors.length > 1) add(h('h3', { text: t('sections') }), ...groups.map((g, k) => row(g.name, sel([['', `${t('autoOpt')} (${floorOf(map.floors, k) + 1})`], ...fl], fl.some(([i]) => i === P.sections[g.id]) ? P.sections[g.id] : '', async (v) => { if (v) P.sections[g.id] = v; else delete P.sections[g.id]; await redo(); again(); }))));
    const box = h('div', { class: 'people' }); add(h('h3', { text: t('agents') }), box);
    groups.forEach((g, k) => { for (const m of g.m) {
      const o = () => (cfg.people[m.id] = obj(cfg.people[m.id])), tidy = async () => { const q = cfg.people[m.id]; for (const [a, v] of Object.entries(q)) if (!v) delete q[a]; if (!Object.keys(q).length) delete cfg.people[m.id]; await setPeople(); };
      const nm = h('input', { type: 'text', maxlength: 24, 'aria-label': t('nameL'), placeholder: m.first || m.short, title: t('nameL') }); nm.value = cfg.people[m.id]?.name || ''; nm.onchange = async () => { try { o().name = str(nm.value, 24); await tidy(); if (api) { await api.poll(); api.apply(true); } } catch (e) { fail(e); } };
      const own = P.agents[m.id] || {}, f = map.floors.findIndex((x) => x.id === own.floor), fi = f >= 0 ? f : floorOf(map.floors, k, g.id, P), seats = api?.B?.[fi]?.fl.seats || [];
      const so = [...seatNames(map.floors[fi].items, seats, api?.nameOf)], setP = async (q) => { const x = { ...own, ...q, keep: '' }; for (const a of Object.keys(x)) if (!x[a]) delete x[a]; if (Object.keys(x).length) P.agents[m.id] = x; else delete P.agents[m.id]; await redo(); again(); };
      box.append(h('div', { class: 'row line' }, api?.face?.(m.id) || h('span', { class: 'pic', text: m.short[0] }), h('span', { class: 'w', text: m.first || m.short, title: m.full || m.short }), nm,
        sel([['', `${t('autoOpt')} · ${lookName(look.get(m.id))}`], ...LOOKS.map((l) => [l, lookName(l)])], cfg.people[m.id]?.look || '', async (v) => { try { o().look = v; await tidy(); api?.apply(true); setTimeout(again, 900); } catch (e) { fail(e); } }, { title: t('look'), 'aria-label': t('look') }),
        map.floors.length > 1 ? sel([['', t('sameTeam')], ...fl], own.floor || '', (v) => setP({ floor: v, seat: '' }), { title: t('where'), 'aria-label': t('where') }) : null, so.length ? sel([['', `${t('seat')}: ${t('autoOpt')}`], ...so], !own.keep && so.some(([i]) => i === own.seat) ? own.seat : '', (v) => setP({ seat: v }), { title: t('seat'), 'aria-label': t('seat') }) : null,
        sel([['', t('v.')], ['private', t('v.private')], ['hidden', t('v.hidden')]], cfg.people[m.id]?.vis || '', async (v) => { try { o().vis = v; if (v === 'hidden') o().label = m.full || m.short; else delete o().label; await tidy(); reload('people'); } catch (e) { fail(e); } }, { title: t('showAs'), 'aria-label': t('showAs') }), api ? btn(t('openCard'), () => { d.close(); api.select(api.people.get(m.id)); }) : null));
    } });
    const hid = Object.entries(cfg.people).filter(([, q]) => q?.vis === 'hidden'); if (hid.length) add(h('h3', { text: t('hiddenL') }), help('hiddenH'), ...hid.map(([id, q]) => row(q.label || q.name || id, btn(t('unhide'), async () => { delete q.vis; delete q.label; if (!Object.keys(q).length) delete cfg.people[id]; await setPeople().then(() => reload('people'), fail); }))));
  }

  function packs() {
    add(h('h3', { text: t('sPacks') }), help('packHelp'), h('div', { class: 'row' }, btn(t('addPack'), async () => { try { const r = await call('/api/pick', { kind: 'pack', title: t('addPack') }); if (r.pack) reload('packs'); } catch (e) { toast(t('packBad', e.message)); } }, 'pri'), btn(t('openPacks'), () => call('/api/folder', { what: 'packs' }).catch(fail)), btn(t('reload'), () => reload('packs'))));
    if (!cfg.packs.length) add(help('packNone')); for (const p of cfg.packs) add(h('div', { class: 'row line' }, h('div', { style: 'flex:1' }, h('b', { text: p.name ? pick(typeof p.name === 'string' ? p.name : [p.name.th, p.name.en]) : p.id }), h('div', { class: 'help', text: p.error ? t('packBad', p.error) : [t('pieces', p.items.length), p.author, t('license', p.license || '-'), (p.bytes / 1e6).toFixed(1) + ' MB'].filter(Boolean).join(' · ') })), btn(t('remove'), async () => { if (await sure(t('sure'), t('sureDel'))) call('/api/packs/' + p.id, null).then(() => reload('packs'), fail); }, 'bad')));
  }

  function source() {
    add(h('h3', { text: t('sData') }), row(t('dbNow'), h('span', { text: src.path || '-', style: 'overflow-wrap:anywhere;flex:1' })), h('p', { text: src.state === 'ok' ? t('dbOk') : t('src.' + src.state) }), src.missing?.length ? help2(t(src.state === 'schema' ? 'schemaMiss' : 'partial', src.missing.join(', '))) : null, src.state === 'schema' ? help('schemaFix') : src.state === 'missing' ? help('srcMissHelp') : null,
      h('div', { class: 'row' }, btn(t('choose'), async () => { if (await chooseDb()) reload('data'); }, 'pri'), btn(t('dbAuto'), () => call('/api/settings', { ...cfg.settings, dbPath: 'auto' }).then(() => reload('data'), fail)), btn(t('retry'), () => reload('data')), btn(t('openData'), () => call('/api/folder', { what: 'data' }).catch(fail))), help('dbNote'));
  }
  const help2 = (x) => h('p', { class: 'help', text: x });

  function backup() {
    add(h('h3', { text: t('sBackup') }), help('backupH'), h('div', { class: 'row' }, btn(t('expAll'), () => { const { dbPath, demo, musicDir, tubeOn, ...s } = cfg.settings; save('agent-diorama', { format: 'agent-diorama-setup', version: 1, settings: s, people: cfg.people, places: cfg.places, maps: cfg.maps }, t('expAll')); }, 'pri'),
      btn(t('impAll'), async () => { try { const x = await open(t('impAll')); if (x === undefined) return; const o = cleanSetup(x); if (!o) return toast(t('badFile')); if (!(await sure(t('sure'), t('sureAll')))) return; await putSetup(o); reload('backup'); } catch (e) { fail(e); } })), h('div', { class: 'row' }, btn(t('expMap'), () => { const m = theMap(groups); save(mapName(m), { ...m, name: mapName(m) }); })));
  }
  function about() { add(h('h3', { text: 'Agent Diorama ' + (cfg.version || '') }), h('p', { text: t('about1') }), h('p', { text: t('about2') }), h('p', { text: t('yt.about') }), web()); }
  function web() { return h('div', { class: 'row' }, btn(t('yt.terms'), () => call('/api/web', { what: 'terms' }).catch(fail)), btn(t('yt.privacy'), () => call('/api/web', { what: 'privacy' }).catch(fail))); }
}

// When the building changes size, furniture and rooms near a wall stay near that wall.
export function keepWalls(m, was) {
  const f = (v, a, b, near) => { const o = a / 2, n = b / 2; return a === b ? v : o - Math.abs(v) < near ? Math.sign(v) * (n - (o - Math.abs(v))) : Math.min(n - 0.4, Math.max(0.4 - n, v)); };
  for (const x of m.floors) for (const l of [x.items, x.rooms]) for (const i of l) { const e = l === x.rooms ? 1 : 0; i.x = f(i.x, was.w, m.shell.w, e ? i.w / 2 + 1 : 2); i.z = f(i.z, was.d, m.shell.d, e ? i.d / 2 + 1 : 2); }
}
// Only known fields of a setup file pass. Texts and sending never turn on by themselves and the database path is never taken over.
export function cleanSetup(x) {
  if (!x || x.format !== 'agent-diorama-setup') return null; const s = obj(x.settings), out = { settings: {}, people: {}, places: {}, maps: {} }, pickS = (k, l) => { if (l.includes(s[k])) out.settings[k] = s[k]; };
  pickS('lang', ['th', 'en']); pickS('mode', ['light', 'pretty']); pickS('time', ['auto', 'day', 'night']); pickS('weather', SKY); for (const k of ['roomNames', 'notify', 'notifySound']) pickS(k, [true, false]);
  for (const [k, m] of Object.entries(obj(x.maps)).slice(0, 60)) if (/^[a-zA-Z0-9-]{1,40}$/.test(k)) { const c = cleanMap(m, k); if (c) out.maps[k] = c; } if (typeof s.map === 'string' && (BASES[s.map] || out.maps[s.map])) out.settings.map = s.map;
  for (const [k, p] of Object.entries(obj(x.people)).slice(0, 2000)) if (ID.test(k)) { const q = obj(p), o = {}; if (str(q.name, 24)) o.name = str(q.name, 24); if (LOOKS.includes(q.look)) o.look = q.look; if (['private', 'hidden'].includes(q.vis)) { o.vis = q.vis; if (str(q.label, 60)) o.label = str(q.label, 60); } if (Object.keys(o).length) out.people[k] = o; }
  for (const [k, p] of Object.entries(obj(x.places)).slice(0, 60)) if (/^[a-zA-Z0-9-]{1,40}$/.test(k)) { const o = (out.places[k] = { sections: {}, agents: {} }); for (const [i, v] of Object.entries(obj(p?.sections))) if (ID.test(i) && ID.test(v)) o.sections[i] = v; for (const [i, v] of Object.entries(obj(p?.agents))) if (ID.test(i)) { const q = {}; if (ID.test(v?.floor)) q.floor = v.floor; if (ID.test(v?.seat)) { q.seat = v.seat; if (ID.test(v?.keep)) q.keep = v.keep; } o.agents[i] = q; } }
  return out;
}
export async function putSetup(o) {
  for (const k of Object.keys(cfg.maps)) if (!o.maps[k]) await call('/api/maps/' + k, null); for (const [k, m] of Object.entries(o.maps)) await call('/api/maps/' + k, m); for (const k of new Set([...Object.keys(cfg.places), ...Object.keys(o.places)])) await call('/api/places/' + k, o.places[k] || null);
  await call('/api/people', o.people); await call('/api/settings', { ...o.settings, demo: cfg.settings.demo === true, showText: cfg.settings.showText === true, chat: cfg.settings.chat === true, tubeOn: cfg.settings.tubeOn === true });
}
