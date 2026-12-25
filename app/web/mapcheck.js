// A map that an agent wrote: it passes only when nothing in it would have to be changed or dropped.
// Pure functions, so tools/test-mapcheck.mjs can run them without a browser.
import { cleanMap, FORMAT } from './maps.js';

export const UNDO = 'agent-diorama-undo';

// the first place where `b` (what the program would use) does not keep what `a` (the file) says
function lost(a, b, path) {
  if (a && typeof a === 'object') {
    if (!b || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return path;
    if (Array.isArray(a) && a.length !== b.length) return `${path} (too many entries, or an entry that is not understood)`;
    for (const k of Object.keys(a)) {
      const p = Array.isArray(a) ? `${path}[${k}]` : path ? `${path}.${k}` : k;
      if (!Object.hasOwn(b, k)) return `${p} (unknown field)`;
      if (p === 'id' || /^floors\[\d+\]\.rooms\[\d+\]\.name$/.test(p)) continue;   // the program sets the map id and translates known room names
      const x = lost(a[k], b[k], p); if (x) return x;
    }
    return '';
  }
  if (typeof a === 'number' && typeof b === 'number') return Math.abs(/\.r$/.test(path) ? (a - b) % 360 : a - b) <= 0.005 ? '' : `${path} (${a} is outside what is allowed, nearest is ${b})`;
  return a === b ? '' : `${path} (value not allowed)`;
}

// known: { items: Set, floors: [], walls: [] }. Returns {undo: true}, {map} or {error}.
export function checkMap(text, id, known) {
  let m; try { m = JSON.parse(String(text).replace(/^\ufeff/, '')); } catch (e) { return { error: 'edit.json is not valid JSON: ' + e.message }; }
  if (m && m.format === UNDO && Object.keys(m).length === 1) return { undo: true };
  if (!m || typeof m !== 'object' || m.format !== FORMAT) return { error: `"format" must be "${FORMAT}"` };
  const map = cleanMap(m, id); if (!map) return { error: 'the map has no floors' };
  const x = lost(m, map, ''); if (x) return { error: 'not allowed: ' + x };
  if (!m.shell || !Array.isArray(m.floors) || m.floors.some((f) => !Array.isArray(f?.items) || !Array.isArray(f.rooms))) return { error: '"shell" and, on every floor, "items" and "rooms" must be there. Send the whole map' };
  for (const [k, f] of map.floors.entries()) {
    const bad = f.items.find((i) => !known.items.has(i.t)); if (bad) return { error: `floors[${k}]: there is no item type "${bad.t}" (see catalog.json)` };
    if (!known.floors.includes(f.ground.mat) || f.rooms.some((r) => r.mat && !known.floors.includes(r.mat))) return { error: `floors[${k}]: unknown floor material (see catalog.json)` };
    if (!known.walls.includes(f.wall.mat)) return { error: `floors[${k}]: unknown wall material (see catalog.json)` };
  }
  if (!known.walls.includes(map.shell.wall.mat)) return { error: 'shell.wall: unknown wall material (see catalog.json)' };
  return { map };
}
