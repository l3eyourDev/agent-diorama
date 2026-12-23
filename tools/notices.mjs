// Writes THIRD_PARTY_NOTICES.md: tools/notices-assets.md, then the licence texts of the page code and of every Rust crate in the app.
// Run after a dependency change: node tools/notices.mjs
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), read = (f) => fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n').trim();
const meta = JSON.parse(execFileSync('cargo', ['metadata', '--format-version', '1', '--locked', '--filter-platform', 'x86_64-pc-windows-msvc', '--manifest-path', path.join(root, 'src-tauri', 'Cargo.toml')], { maxBuffer: 1 << 28 }));
const nodes = new Map(meta.resolve.nodes.map((n) => [n.id, n])), seen = new Set(), todo = [meta.resolve.root];
while (todo.length) { const id = todo.pop(); if (seen.has(id)) continue; seen.add(id); for (const d of nodes.get(id).deps) if (d.dep_kinds.some((k) => k.kind === null)) todo.push(d.pkg); }
seen.delete(meta.resolve.root);
const crates = meta.packages.filter((p) => seen.has(p.id)).sort((a, b) => a.name.localeCompare(b.name)), texts = new Map();
const put = (text, who) => { const k = text.replace(/\s+/g, ' '); if (!texts.has(k)) texts.set(k, { text, who: [] }); texts.get(k).who.push(who); };
const bare = [];
for (const p of crates) {
  const dir = path.dirname(p.manifest_path), all = fs.readdirSync(dir).filter((f) => /^(licen[cs]e|copying|unlicense|notice)/i.test(f) && fs.statSync(path.join(dir, f)).isFile());
  // where a crate offers a choice, the MIT text is enough
  const mit = all.filter((f) => /mit/i.test(f)), use = /\bMIT\b/.test(p.license || '') && mit.length ? mit : all;
  if (use.length) for (const f of use) put(read(path.join(dir, f)), `${p.name} ${p.version}`); else bare.push(`${p.name} ${p.version}`);
}
const out = [read(path.join(root, 'tools', 'notices-assets.md')), '\n## Rust crates in the app\n', 'Each name links to the source code of that crate. Crates under MPL-2.0 are used unchanged.\n', '| Crate | Licence |', '|---|---|',
  ...crates.map((p) => `| [${p.name} ${p.version}](https://crates.io/crates/${p.name}/${p.version}) | ${p.license || 'see its source'} |`), '\nThe `rusqlite` crate brings [SQLite](https://sqlite.org/copyright.html), which is in the public domain.',
  bare.length ? `\nThese crates ship no licence file of their own, only the licence name above: ${bare.join(', ')}.` : '', '\n## Licence texts\n',
  ...[['three.js', 'app/vendor/three/LICENSE'], ['ez-tree', 'app/vendor/ez-tree/LICENSE'], ['Microsoft Rocketbox', 'app/assets/people/LICENSE'], ['CC0 1.0 (Poly Haven, music by HoliznaCC0, N8AO, sample pack)', 'app/vendor/n8ao/LICENSE']].flatMap(([n, f]) => [`### ${n}\n`, '```text', read(path.join(root, f)), '```\n']),
  ...[...texts.values()].flatMap((t) => [`### ${t.who.join(', ')}\n`, '```text', t.text.replace(/```/g, "'''"), '```\n'])].join('\n');
fs.writeFileSync(path.join(root, 'THIRD_PARTY_NOTICES.md'), out + '\n');
const odd = crates.filter((p) => !/\b(MIT|Apache-2\.0|BSD|ISC|Zlib|Unlicense|CC0|MPL-2\.0|Unicode|0BSD|BSL)/.test(p.license || ''));
console.log(`${crates.length} crates, ${texts.size} texts, ${bare.length} without a file, ${(out.length / 1e3).toFixed(0)} KB${odd.length ? ', LOOK AT: ' + odd.map((p) => p.name + ' ' + p.license) : ''}`);
