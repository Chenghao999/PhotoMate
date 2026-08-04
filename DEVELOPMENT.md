# PhotoMate Development Guide

> English · [简体中文](DEVELOPMENT.zh-CN.md)

## Overview

PhotoMate is a cross-platform (Windows / macOS) desktop photo management and editing app. Core capabilities:

- Photo import with smart organization
- Basic image editing (crop, color, filters)
- Social sharing and export
- **Multi-language UI (English by default, Chinese available)** — shipped in v0.2.0 (current release)

## Tech Stack

| Layer | Technology | Notes |
|-------|-----------|-------|
| Desktop shell | Electron 31+ | Cross-platform container for Win/Mac |
| Frontend | React 18 + TypeScript | Component-based UI |
| Build | Vite (electron-vite) | HMR in dev, fast builds |
| State | Zustand | Lightweight, fits desktop apps |
| i18n | i18next + react-i18next | en-US default, zh-CN secondary |
| Image processing | sharp (main) + fabric.js (renderer, planned) | sharp for file I/O, fabric.js for canvas editing |
| Database | better-sqlite3 | Local SQLite for library metadata |
| Packaging | electron-builder | .exe / .dmg installers |

## Project Structure

```
PhotoMate/
├── shared/                   # Cross-process typed contracts (no runtime deps)
│   ├── constants.ts          # IMAGE_EXTS / thumbnail sizes / channel names
│   ├── errors.ts             # AppError contract (code / message / details)
│   └── contracts/            # domain.ts / api.ts (PhotomateApi) / ipc.ts (IpcHandlerMap)
├── electron/                  # Main process
│   ├── main.ts                # Entry, window creation
│   ├── preload.ts             # Typed contextBridge API (implements PhotomateApi)
│   ├── protocol.ts            # photomate:// custom scheme for local images
│   ├── app/                   # ModuleContext + bootstrap (module registry wiring)
│   ├── ipc/registry.ts        # Typed handle() + error envelope + input guards
│   ├── repositories/          # Data access (photo.repository.ts: all photos SQL)
│   ├── infra/                 # db / migrations / dialogs / exif / thumbnail / file-discovery
│   └── modules/               # Feature modules (service + ipc + index)
│       ├── index.ts           # Module registry — new features register here
│       ├── library/           # Library: scan / EXIF / thumbnails orchestration
│       └── gps/               # GPS Fixer service + IPC adapter
├── src/renderer/              # Renderer (React)
│   ├── pages/
│   │   ├── Library/           # Library home (grid, date groups, Lightbox)
│   │   ├── GpsFixer/          # GPS Fixer page
│   │   ├── Settings/          # Settings (language switcher)
│   │   └── Editor/            # Editor (planned)
│   ├── components/            # Shared components
│   ├── store/                 # Zustand stores (library / gps)
│   ├── api/client.ts          # Typed client over window.photomate
│   ├── i18n/                  # i18n resources (en / zh-CN)
│   ├── styles/global.css
│   ├── env.d.ts               # window.photomate: PhotomateApi
│   └── main.tsx
├── tests/                     # vitest unit tests
├── package.json
├── electron.vite.config.ts
└── tsconfig.json
```

## Core Modules

### 1. Library Management

- Recursively scan a local folder for `.jpg` / `.png` / `.heic` / `.webp` / `.tiff` / `.avif`
- Read EXIF capture time and image dimensions, store them in SQLite (`~/.photomate/photomate.db`)
- Generate 200px thumbnails with sharp, cached in `~/.photomate/cache/` (keyed by path + mtime + size, unchanged files are skipped)
- Grid UI grouped by date, full-screen Lightbox with keyboard navigation
- Albums, tags, ratings, and search are planned (phase 4)

### 2. Image Editing (planned)

- Canvas editor based on fabric.js
- Brightness / contrast / saturation / temperature adjustments
- Crop and rotate
- Filter presets (B&W, vintage, fresh, etc.)
- Non-destructive editing; saving writes a new file, never overwrites the original

### 3. GPS Fixer

Scans a folder, finds photos missing GPS coordinates, and recommends the nearest photo (by capture time) that has GPS as the coordinate source.

**Features**

- Recursively scans all images in a folder (JPEG, HEIC, PNG, TIFF, WebP)
- Left panel lists all photos without GPS (filename + capture time)
- Selecting a photo shows up to 5 GPS donor candidates sorted by time difference
- Shows time difference (seconds/minutes/hours/days) and lat/lon for each candidate

**Two write modes**

| Mode | Behavior | Original file |
|------|----------|---------------|
| Copy then write | Copies the original to the output folder, writes GPS to the copy | Untouched |
| Write in place | Modifies EXIF in place (dangerous; shown in red in the UI) | Modified |

The output folder defaults to the system temp directory and can be customized in the UI.

**IPC channels**

```
gps:scan             Open folder dialog, scan → { noGps, withGps }
gps:suggest          Rank donor photos by time difference (top 5)
gps:copyInPlace      Write GPS directly to the original file
gps:copyToTemp       Copy to output folder, then write GPS
gps:chooseOutputDir  Open directory picker
```

**Dependency**: `exiftool-vendored` (bundled ExifTool binary, reads/writes HEIC and other formats)

### 4. Multi-language (i18n)

Shipped in **v0.2.0 (current release)**:

- Framework: `i18next` + `react-i18next`
- Default language: **English**; Chinese (`zh-CN`) available
- Language is persisted in `localStorage` (`photomate.lang`) and switchable in Settings
- Resources live in `src/renderer/i18n/locales/{en,zh-CN}.json`
- To add a language: add a new JSON resource, register it in `src/renderer/i18n/index.ts`, and add an option in the Settings page
- All UI pages (nav, Library, GPS Fixer, Settings) are translated; the editor will be translated when implemented
- Documentation (README / dev docs) is maintained bilingually (English primary + Chinese)

### 5. Export & Sharing (planned)

- Export to JPEG/PNG/WebP at custom size/quality
- Text/image watermark
- Batch export
- Copy to clipboard for instant sharing

## Development Setup

```bash
# Prerequisites
node >= 22.13
pnpm >= 11

# Install
git clone https://github.com/Chenghao999/PhotoMate.git
cd PhotoMate
pnpm install

# Dev mode (Electron + Vite together)
pnpm dev

# Build
pnpm build

# Package (current platform)
pnpm dist

# Package a specific platform
pnpm dist:mac
pnpm dist:win
pnpm dist:linux

# Verify the packaged app (runs automatically with dist/dist:mac)
pnpm verify:dist

# Unit tests (vitest)
pnpm test

# Ad-hoc sign the macOS build (no developer account needed)
pnpm sign:mac
```

> Note: `better-sqlite3` is the N-API build (v12+), so no Electron-specific rebuild is required. Native deps can be rebuilt with `pnpm exec electron-builder install-app-deps` if needed.
>
> Packaging tips:
>
> - `pnpm` uses the `hoisted` node-linker (`.npmrc`) — electron-builder cannot collect transitive dependencies from pnpm's default isolated layout.
> - `verify:dist` (scripts/verify-package.cjs) checks the built `.app`: renderer bundles, runtime deps, and unpacked native modules.
> - **Windows locally**: `pnpm dist:win` needs Wine (`brew install --cask wine-stable`); the recommended path is the GitHub Actions workflow, which builds the `.exe` on a Windows runner.
> - **macOS without a developer account**: `pnpm dist:mac` runs `scripts/sign-mac.sh`, which ad-hoc signs the app and clears the quarantine attribute so it opens locally. Real distribution still needs an Apple Developer certificate + notarization (Phase 7).

## IPC Conventions

The main and renderer processes communicate via `ipcMain` / `ipcRenderer`, named `module:action`:

```
library:scan           Scan a folder → { folder, total, added, updated }
library:getPhotos      List all photos (newest first)
library:progress       Event pushed while scanning ({ done, total })
gps:scan               Scan folder → { noGps, withGps }
gps:suggest            Recommend GPS donor photos
gps:copyInPlace        Write GPS in place
gps:copyToTemp         Copy then write GPS
gps:chooseOutputDir    Choose output directory
editor:process         (planned) Run an image-processing operation
editor:save            (planned) Save edit result
export:single          (planned) Export single photo
export:batch           (planned) Batch export
```

Channel names, request/response types, and events are defined once in `shared/contracts/` (`IpcHandlerMap` / `PhotomateApi`). The renderer calls the typed API exposed by preload, e.g. `window.photomate.library.scan()`, `window.photomate.gps.copyToTemp(...)`; the main process registers handlers through `electron/ipc/registry.ts`, which wraps errors into the `AppError` envelope (`{ ok, data } | { ok: false, error }`). Errors from main arrive as `code: message` with a `code` property for classification.

Local images and thumbnails are served through the custom `photomate://image/?p=<path>` scheme (see `electron/protocol.ts`); use `window.photomate.fileUrl(path)` to build a URL.

> Native-module note: `better-sqlite3` is compiled per runtime ABI. `pnpm dev` / packaging rebuilds it for Electron, so `pnpm test` under system Node may skip the database tests (they auto-skip when the native binding cannot load; CI runs them with the Node-ABI build).

## Database Schema

```sql
-- Photos
CREATE TABLE photos (
  id             TEXT PRIMARY KEY,
  path           TEXT NOT NULL UNIQUE,
  filename       TEXT NOT NULL,
  width          INTEGER,
  height         INTEGER,
  size           INTEGER,        -- bytes
  taken_at       TEXT,           -- EXIF capture time
  imported_at    TEXT NOT NULL,
  rating         INTEGER DEFAULT 0,
  is_deleted     INTEGER DEFAULT 0,
  thumbnail_path TEXT,           -- cached 200px thumbnail
  file_mtime     INTEGER         -- file mtime (ms), used to skip unchanged files
);

-- Albums
CREATE TABLE albums (
  id         TEXT PRIMARY KEY,
  name       TEXT NOT NULL,
  created_at TEXT NOT NULL
);

-- Album-photo relation
CREATE TABLE album_photos (
  album_id TEXT,
  photo_id TEXT,
  PRIMARY KEY (album_id, photo_id)
);

-- Tags
CREATE TABLE tags (
  photo_id TEXT,
  tag      TEXT,
  PRIMARY KEY (photo_id, tag)
);
```

## Build Artifacts

| Platform | Format | Notes |
|----------|--------|-------|
| macOS | `.dmg` + `.app` | Universal (Apple Silicon & Intel) |
| Windows | `.exe` (NSIS) | x64 |
| Linux | `.AppImage` + `.deb` | x64 |

## Automatic Release (GitHub Actions)

The repo includes `.github/workflows/release.yml`, which builds and publishes installers automatically:

1. Push a version tag (e.g. `v0.2.0`) — `git tag v0.2.0 && git push origin v0.2.0`
2. GitHub Actions runs on `macos-latest` (`.dmg`) and `windows-latest` (`.exe`, NSIS)
3. `electron-builder --publish always` creates/updates a GitHub Release and uploads the artifacts
4. The workflow can also be triggered manually from the Actions tab (`workflow_dispatch`)

Notes:

- `GITHUB_TOKEN` is used automatically (requires "Read and write" workflow permissions in repo settings → Actions → General)
- Pushing a tag (e.g. `v0.2.0`) builds macOS (`.dmg`), Windows (`.exe`) and Linux (`.AppImage`/`.deb`) and uploads all of them to the Release
- Builds are unsigned by default; macOS shows a Gatekeeper warning. Add signing secrets to enable real signatures — see below
- Local packaging is still available with `pnpm dist` (outputs to `release/`)

## Code Signing & Notarization (Certificates)

Signing is wired into electron-builder and the CI workflow; nothing to change in code once the secrets exist.

**GitHub Actions secrets** (repo Settings → Secrets and variables → Actions):

| Secret | Purpose |
|--------|---------|
| `CSC_LINK` | Base64 of the `.p12` certificate (macOS) |
| `CSC_KEY_PASSWORD` | Password of that `.p12` |
| `APPLE_ID` / `APPLE_APP_SPECIFIC_PASSWORD` / `APPLE_TEAM_ID` | macOS notarization |
| `WIN_CSC_LINK` / `WIN_CSC_PASSWORD` | Base64 `.p12` + password (Windows, optional) |

Generate the base64 once: `base64 -i cert.p12 | pbcopy`

**Local macOS signing** (certificate installed in your Keychain):

```bash
security import cert.p12 -k ~/Library/Keychains/login.keychain-db -P "PASSWORD" -T /usr/bin/codesign
pnpm dist:mac
```

electron-builder auto-discovers the identity and signs; `scripts/sign-mac.sh` detects a real signature and won't overwrite it with an ad-hoc one. Without any certificate, `sign:mac` falls back to ad-hoc signing so the app still opens locally.

## Milestones

| Version | Goal |
|---------|------|
| v0.1 | Library scan, thumbnail grid, basic browsing, GPS Fixer |
| v0.2 ✅ | Multi-language UI: English default + Chinese |
| **v0.3 (next)** | **Image editor (crop, basic color)** |
| v0.4 | Albums, tags, search |
| v0.5 | Export & sharing |
| v1.0 | Filter presets, batch operations, performance |
