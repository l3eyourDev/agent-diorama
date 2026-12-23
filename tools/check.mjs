// Looks for private data and other things that must not be in the public repo. Every file is read, pictures and models too.
// Run: node tools/check.mjs [--words private-words.txt]
// The word file holds one private word a line (names, ids). Keep it outside the repo. The report never prints the word itself.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), at = process.argv.indexOf('--words');
const words = at > 0 ? fs.readFileSync(process.argv[at + 1], 'utf8').split(/\r?\n/).map((w) => w.trim()).filter((w) => w.length > 1) : [];
const SKIP = new Set(['node_modules', 'target', '.git', 'gen']), RULES = [
  ['home folder path', /[A-Za-z]:[\\/]+Users[\\/]+(?!<|you\b|name\b|Public\b)[\w.-]+/], ['home folder path', /\/(?:home|Users)\/(?!<|you\b|name\b)[a-z][\w.-]+\//],
  ['e-mail address', /\b[\w.+-]+@(?!example\.)[\w-]+\.(?:com|net|org|io|dev|co|th|me|ai)\b/i], ['private key', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ['token', /\b(?:sk-[A-Za-z0-9_-]{20,}|gh[pousr]_[A-Za-z0-9]{30,}|github_pat_\w{30,}|xox[abprs]-[\w-]{10,}|AKIA[0-9A-Z]{16}|AIza[\w-]{35}|eyJ[\w-]{15,}\.eyJ[\w-]{15,}\.[\w-]{10,})\b/],
  ['agent or thread id', /\b(?:agent|thread)-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/i], ['address of a local server', /\b(?:127\.0\.0\.1|localhost):\d{2,5}\b/],
];
// known and harmless: names in licence texts and package authors
const FINE = (f, rule) => rule === 'e-mail address' && /^(THIRD_PARTY_NOTICES\.md|package-lock\.json|app\/vendor\/|app\/assets\/people\/LICENSE)/.test(f);
const bad = [], files = []; let bytes = 0;
(function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { if (SKIP.has(e.name)) continue; const p = path.join(d, e.name); if (e.isSymbolicLink()) bad.push([path.relative(root, p), 'link']); else if (e.isDirectory()) walk(p); else files.push(p); } })(root);
for (const p of files) {
  const f = path.relative(root, p).replaceAll('\\', '/'), b = fs.readFileSync(p), text = /\.(js|mjs|json|css|html|md|rs|toml|svg|txt|yml|lock)$|LICENSE$|\.git\w+$/.test(f); bytes += b.length;
  if (/\.(db|sqlite3?|log|bak|env|pem|key|pfx|exe|dll|msi|zip|har)$|(^|\/)\.env/i.test(f)) bad.push([f, 'file type']);
  if (b.length > 50e6) bad.push([f, 'over 50 MB']);
  const s = b.toString(text ? 'utf8' : 'latin1');
  for (const [n, r] of RULES) { const m = (text || n !== 'e-mail address') && r.exec(s); if (m && !FINE(f, n)) bad.push([f + (text ? ':' + s.slice(0, m.index).split('\n').length : ''), n]); }
  words.forEach((w, i) => { for (const enc of ['utf8', 'utf16le']) if (b.includes(Buffer.from(w, enc))) { bad.push([f, `private word no. ${i + 1}`]); break; } });
  if (/^app\/(web\/|index\.html)/.test(f)) { const m = /(?:fetch|import|src|href|url)\s*[=(]?\s*\(?["'`]\s*(?:https?:)?\/\/(?!www\.w3\.org)/.exec(s); if (m) bad.push([f, 'loads from the internet']); }
}
for (const [f, n] of bad) console.log(`FOUND  ${n}: ${f}`);
console.log(`${files.length} files, ${(bytes / 1e6).toFixed(1)} MB, ${RULES.length} rules, ${words.length} private words: ${bad.length ? bad.length + ' to look at' : 'nothing found'}`); process.exitCode = bad.length ? 1 : 0;
