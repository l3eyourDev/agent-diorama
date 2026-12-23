// Builds the program and the Windows installer.  node tools/build.mjs [--dev]
// --dev: fast test build that reads the page from ./app. Set CARGO_TARGET_DIR to put the big build folder on another drive.
import { spawnSync } from 'node:child_process'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'

const root = resolve(import.meta.dirname, '..'), dev = process.argv.includes('--dev')
const target = process.env.CARGO_TARGET_DIR || join(root, 'src-tauri', 'target')
// keep this PC's folder names out of the finished program
const maps = dev ? [] : [[process.env.CARGO_HOME || join(homedir(), '.cargo'), 'cargo'], [root, 'src'], [target, 'target'], [homedir(), 'home']]
const env = { ...process.env, CARGO_TARGET_DIR: target }
// a test build has its own saved settings and may run beside the installed program
if (dev) env.TAURI_CONFIG = JSON.stringify({ identifier: 'app.agentdiorama.dev' })
if (!dev) env.CARGO_ENCODED_RUSTFLAGS = maps.map(([a, b]) => `--remap-path-prefix=${a}=${b}`).join('\x1f')
const args = dev ? ['build', '--release', '--features', 'devroot,tauri/custom-protocol'] : [join(root, 'node_modules/@tauri-apps/cli/tauri.js'), 'build']
const r = spawnSync(dev ? 'cargo' : process.execPath, args, { cwd: dev ? join(root, 'src-tauri') : root, env, stdio: 'inherit' })
process.exit(r.status ?? 1)
