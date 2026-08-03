// Post-dist verification: check that the packaged app contains everything
// needed at runtime (renderer bundles, runtime deps, unpacked native modules).
// Run via: pnpm verify:dist
const fs = require('fs')
const path = require('path')

const root = path.resolve(__dirname, '..')
const macDir = path.join(root, 'release', 'mac-arm64')
const appDir = path.join(macDir, 'PhotoMate.app')
const resources = path.join(appDir, 'Contents', 'Resources')

const REQUIRED_MODULES = [
  'react',
  'react-dom',
  'i18next',
  'react-i18next',
  'zustand',
  'better-sqlite3',
  'exifr',
  'exiftool-vendored',
  'exiftool-vendored.pl',
  'sharp',
  'batch-cluster',
  'luxon',
  'he',
  'html-parse-stringify',
  'use-sync-external-store',
  '@babel',
  '@img'
]

function fail(msg) {
  console.error(`[verify] FAIL: ${msg}`)
  process.exit(1)
}

if (!fs.existsSync(appDir)) {
  console.log('[verify] No macOS build found; skipping app checks (Windows-only build).')
  process.exit(0)
}

const asar = require('@electron/asar')
const asarPath = path.join(resources, 'app.asar')
if (!fs.existsSync(asarPath)) fail(`missing ${asarPath}`)

const list = asar.listPackage(asarPath)
const entries = new Set(list)

for (const file of [
  '/out/main/main.js',
  '/out/preload/preload.js',
  '/out/renderer/index.html'
]) {
  if (!entries.has(file)) fail(`asar missing ${file}`)
}

const modules = new Set(
  list
    .filter((x) => x.startsWith('/node_modules/'))
    .map((x) => {
      const rest = x.split('/node_modules/')[1]
      return rest.startsWith('@') ? rest.split('/').slice(0, 2).join('/') : rest.split('/')[0]
    })
)

const missing = REQUIRED_MODULES.filter((m) => !modules.has(m))
if (missing.length) fail(`runtime modules missing from asar: ${missing.join(', ')}`)

const unpacked = path.join(resources, 'app.asar.unpacked')
if (!fs.existsSync(unpacked)) fail('app.asar.unpacked missing (native modules not unpacked)')

const find = (pattern) =>
  walk(unpacked).filter((f) => pattern.test(path.relative(unpacked, f)))

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) walk(full, out)
    else out.push(full)
  }
  return out
}

const checks = [
  ['better-sqlite3 native', /better_sqlite3\.node$/],
  ['sharp native', /sharp-(darwin|win32|linux)[^/]*\.node$/],
  ['libvips dylib', /libvips[^/]*\.dylib$/],
  ['exiftool-vendored.pl', /exiftool-vendored\.pl/]
]

for (const [name, re] of checks) {
  if (find(re).length === 0) fail(`${name} not found in app.asar.unpacked`)
}

console.log('[verify] OK: renderer bundles, runtime deps, and native modules all present.')
