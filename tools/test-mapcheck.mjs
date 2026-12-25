// The check for maps that an agent wrote.  node tools/test-mapcheck.mjs
import assert from 'node:assert/strict'
import { checkMap, UNDO } from '../app/web/mapcheck.js'
import { makeMap } from '../app/web/maps.js'

const groups = [{ id: 'a', n: 5 }, { id: 'b', n: 3 }]
for (const base of ['tower', 'open', 'cafe', 'studio', 'aioffice']) {
  const m = makeMap(base, groups, {})
  const known = { items: new Set(m.floors.flatMap((f) => f.items.map((i) => i.t)).concat('kitchen')), floors: m.floors.flatMap((f) => [f.ground.mat, ...f.rooms.map((r) => r.mat)]), walls: m.floors.map((f) => f.wall.mat).concat(m.shell.wall.mat) }
  const run = (edit) => { const x = structuredClone(m); edit?.(x); return checkMap(JSON.stringify(x), base, known) }
  assert.ok(run().map, base + ' template passes: ' + run().error)
  assert.ok(run((x) => x.floors[0].items.push({ id: 'k9', t: 'kitchen', x: 1, z: 1, r: -90 })).map)
  for (const [why, edit] of [
    ['unknown field', (x) => { x.script = 'alert(1)' }],
    ['unknown item field', (x) => { x.floors[0].items[0].url = 'http://x' }],
    ['unknown type', (x) => { x.floors[0].items[0].t = 'rocket' }],
    ['outside', (x) => { x.floors[0].items[0].x = 999 }],
    ['text for a number', (x) => { x.floors[0].items[0].x = '1' }],
    ['unknown material', (x) => { x.floors[0].ground.mat = 'lava' }],
    ['same id twice', (x) => { x.floors[0].items[1].id = x.floors[0].items[0].id }],
    ['no items', (x) => { delete x.floors[0].items }],
    ['null item', (x) => { x.floors[0].items.push(null) }],
  ]) assert.ok(run(edit).error, `${base}: ${why} must be refused`)
}
for (const bad of ['', '{broken', '[]', 'null', '{"format":"other"}', '{"__proto__":{"a":1},"format":"agent-diorama-map"}']) assert.ok(checkMap(bad, 'tower', { items: new Set(), floors: [], walls: [] }).error, bad)
assert.ok(checkMap(JSON.stringify({ format: UNDO }), 'tower', {}).undo)
console.log('mapcheck: all passed')
