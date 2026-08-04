# PhotoMate Task Plan

> English · [简体中文](TASKS.zh-CN.md)

Each phase ends with a runnable product. The current release (v0.2.0) ships the multi-language UI (English default + Chinese).

## Phase 0 — Project Setup (done)

- [x] Initialize the project, install Electron + Vite + React + TypeScript
- [x] Configure electron-vite (main / renderer hot reload)
- [x] Configure electron-builder (.dmg / .exe)
- [x] Main window shows the React page; `pnpm dev` works

**Acceptance:** Electron window opens with the React page rendered.

## Phase 1 — Library Core (done)

- [x] Integrate better-sqlite3 (N-API v12) and create the schema (photos / albums / tags)
- [x] Main process: `library:scan` — pick a folder, recursively read image files
- [x] Read EXIF (capture time, dimensions) and write to the database
- [x] Generate 200px thumbnails with sharp, cached in `~/.photomate/cache/`
- [x] Renderer: library page with thumbnail grid
- [x] Group by date
- [x] Full-screen Lightbox preview on click

**Acceptance:** Pick a local folder; the library page shows photo thumbnails grouped by date.

## Phase 1.5 — Multi-language Support (done in v0.2.0)

- [x] Integrate i18next + react-i18next
- [x] English UI by default, Chinese available; switch persisted in localStorage
- [x] Language switcher in Settings
- [x] Translate all current pages (nav / Library / GPS Fixer / Settings)
- [x] Bilingual documentation (README / dev docs: English primary + Chinese)
- [ ] Translate the editor page when it is implemented

**Acceptance:** The app opens in English by default; switching to Chinese updates the whole UI.

## Phase 1.6 — Architecture Refactor (done, branch `refactor/modular-architecture`)

- [x] `shared/` typed contract layer (domain types / constants / AppError / IPC channel map)
- [x] Feature modules: library & gps (service + ipc adapter + module registry)
- [x] Typed IPC bridge: `IpcRegistrar` + `PhotomateApi` preload + renderer client/stores
- [x] DB schema versioning (`infra/migrations.ts`), input validation, error envelope
- [x] vitest unit tests + contract self-check + CI test step

**Acceptance:** renderer has zero magic-string channels; adding a feature = new module + one registry line (see REFACTOR-PLAN.md).

## Phase 2 — Image Editor

- [ ] Integrate fabric.js and build the editor canvas
- [ ] Crop
- [ ] Rotate / flip
- [ ] Basic adjustments (brightness, contrast, saturation) via sharp in the main process
- [ ] Temperature / exposure
- [ ] Undo / redo (operation history stack)
- [ ] Save as a new file (never overwrite the original)

**Acceptance:** Crop, adjust color, and save as a new file.

## Phase 3 — Albums & Organization

- [ ] Create / delete albums
- [ ] Drag photos into albums
- [ ] Star ratings (1–5)
- [ ] Tag management (add / remove)
- [ ] Search by filename, date range, and tags
- [ ] Delete to trash (soft delete, do not remove files immediately)

**Acceptance:** Manage albums, tags, and search filters.

## Phase 4 — Filters & Presets

- [ ] Design 5–10 filter presets (B&W, vintage, fresh, cinematic, …)
- [ ] Implement filters with sharp tint/gamma/modulate combinations
- [ ] Filter thumbnail previews in the editor sidebar
- [ ] Save current adjustments as custom presets

**Acceptance:** One-click filter presets in the editor.

## Phase 5 — Export & Sharing

- [ ] Single export: format (JPEG/PNG/WebP), quality, size
- [ ] Batch export with unified settings
- [ ] Watermark: text (font, position, opacity)
- [ ] Copy to clipboard (paste straight into social apps)
- [ ] Export history

**Acceptance:** Export photos with custom format/size, including batch.

## Phase 6 — Performance & Polish

- [ ] Virtual scrolling for large libraries (>10k photos)
- [ ] Lazy-loaded thumbnails
- [ ] Background thumbnail generation queue
- [ ] Startup optimization (DB indexes, cold start)
- [ ] Keyboard shortcuts (arrows, Delete, E to edit)
- [ ] Dark mode

**Acceptance:** Smooth scrolling with 10k photos; startup < 2s.

## Phase 7 — Packaging & Release

- [x] GitHub Actions auto-release: pushing a `v*` tag builds `.dmg` / `.exe` / `.AppImage`+`.deb` and creates a GitHub Release
- [x] Pre/post-packaging checks (`verify:dist`) and no-account ad-hoc signing for macOS (`sign:mac`)
- [x] Code signing & notarization wiring (`CSC_LINK` / `WIN_CSC_LINK` / `APPLE_*` secrets; provide certificates to enable)
- [ ] macOS signing (Apple Developer certificate)
- [ ] Windows signing (optional)
- [ ] Auto-update (electron-updater)
- [ ] Notarization for macOS (Gatekeeper clean installs)

**Acceptance:** Installable release packages run on clean machines.

## Current Priority

```
Phase 0 (done) → Phase 1 (done) → Phase 1.5 (done, v0.2.0) → Phase 2 (next) → Phase 3 → Phase 4 → Phase 5 → Phase 6 → Phase 7
```
