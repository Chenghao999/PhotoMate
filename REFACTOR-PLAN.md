# PhotoMate Architecture Refactor & Development Plan

> English · [简体中文](REFACTOR-PLAN.zh-CN.md)
>
> Status: Planning document (v0.1); phases A–F implemented on `refactor/modular-architecture` (2026-08-04, incl. tests & CI)
>
> Related docs: [Development Guide](DEVELOPMENT.md) · [Task Plan](TASKS.md)

## 1. Purpose

The codebase is currently ~1,400 lines. The feature set is small, but structural problems that grow quickly with every new feature are already visible: business logic coupled to IPC transport, domain types duplicated in several places, magic-string channel names, and duplicated constants that have already drifted apart. With the image editor, albums, export, and other features coming, leaving this unaddressed means `electron/ipc/` and the page components keep growing into entangled "god modules" — change one thing, break several others.

This plan addresses two things:

1. **Interface-based calls**: main and renderer processes talk through typed contracts, eliminating magic-string channels and duplicated types, so a mismatch fails `pnpm typecheck` immediately.
2. **Modular features**: each feature becomes an independent module (business service + IPC adapter + shared contract), and new features are added by following a fixed template without modifying existing modules.

This document is planning only — no code changes. Implementation proceeds in the phases in section 5; every phase ends runnable, verifiable, and revertible.

## 2. Current State

### 2.1 Current structure

```
PhotoMate/
├── electron/                  # Main process
│   ├── main.ts                # Entry: window creation + registers all IPC
│   ├── preload.ts             # contextBridge: generic invoke(channel, ...args) only
│   ├── protocol.ts            # photomate:// custom scheme (local images)
│   ├── ipc/
│   │   ├── library.ts         # Library IPC: library:scan / library:getPhotos
│   │   └── gps.ts             # GPS IPC: 5 channels, all business logic mixed in
│   ├── library/scan.ts        # Scan / EXIF / thumbnails / DB writes all together
│   └── db/
│       ├── db.ts              # SQLite connection (~/.photomate/photomate.db)
│       └── schema.ts          # Tables (no version management)
│
└── src/renderer/              # Renderer
    ├── App.tsx                # Page switching (editor placeholder included)
    ├── store/library.ts       # Zustand store, hard-codes channel strings
    ├── pages/
    │   ├── Library/           # Library page
    │   ├── GpsFixer/          # GPS page (calls invoke('gps:...') directly)
    │   └── Settings/          # Settings page
    └── env.d.ts               # window.photomate typed as generic invoke/on/off
```

### 2.2 Current data flow

```
Page → window.photomate.invoke('library:scan') → ipcMain.handle → scan.ts → SQLite
       ↑ string channel, no types            ↑ same string kept in sync by hand
```

Channel names, argument shapes, and return shapes have no compile-time guarantees on either side; any mismatch only surfaces at runtime.

### 2.3 Problem list

| # | Problem | Location | Consequence |
|---|---------|----------|-------------|
| P1 | Magic-string channel names | `store/library.ts`, `pages/GpsFixer/index.tsx`, `electron/ipc/*.ts` | Renaming a channel on one side does not fail the build; it breaks at runtime |
| P2 | Business logic inside IPC handlers | `electron/ipc/gps.ts` (walkDir / exiftool / suggestion algorithm / copy logic) | Not unit-testable, not reusable, file keeps growing |
| P3 | Duplicated domain types | `Photo`/`ScanSummary` in `store/library.ts`, `electron/library/scan.ts`, and pages; `PhotoInfo` in gps and the page | Changing one field means editing several places |
| P4 | Inconsistent constants | `IMAGE_EXTS` defined in `scan.ts`, `ipc/gps.ts`, and `protocol.ts`; gps.ts is missing `.avif` | Same file type behaves differently per feature |
| P5 | Renderer bypasses stores | `pages/GpsFixer/index.tsx` calls invoke directly | State scattered in components, logic hard to reuse |
| P6 | No error contract | Errors thrown in main lose their prototype through IPC serialization; `instanceof Error` fails in the renderer | Lost error info, cannot classify errors |
| P7 | No input validation | `gps:copyInPlace(targetPath, ...)` accepts arbitrary paths | Risk of writing to unintended files; bad args are hard to debug |
| P8 | Main entry does too much | `main.ts` owns "register everything" | Every feature requires editing main.ts |
| P9 | No schema versioning | `db.exec(SCHEMA_SQL)` runs directly | No migration path for future columns/tables |
| P10 | No tests | Zero tests in the repo | Refactors and features have no safety net |

P9 and P10 are infrastructure items folded into this plan; they are cheap to do together with the refactor.

## 3. Target Architecture

### 3.1 Layered overview

```
┌──────────────────────────────────────────────────────────────┐
│ Renderer (React)                                              │
│  pages → store → api/client.ts (typed client)                 │
└───────────────────────────┬──────────────────────────────────┘
                            │ PhotomateApi (shared contract, type-safe)
┌───────────────────────────▼──────────────────────────────────┐
│ preload.ts (typed bridge, forwarding only, no business)       │
└───────────────────────────┬──────────────────────────────────┘
                            │ IPC (channel names also from the shared contract)
┌───────────────────────────▼──────────────────────────────────┐
│ Main process                                                  │
│  ipc/registry.ts (typed handle + input validation + error envelope)│
│  modules/* (feature modules: service + ipc adapter)           │
│  repositories/* (data access)   infra/* (db/exif/thumbnail/…) │
└──────────────────────────────────────────────────────────────┘
```

Core idea (dependency direction):

```
shared (pure contracts: types / constants / errors, zero dependencies)
   ▲                ▲
   │                │
Renderer (consumer)  Main process (implementer: modules implement shared interfaces)
```

- `shared/` holds types and pure constants only; both processes import it.
- Interfaces are declared in `shared/`; main-process modules implement them; preload and the renderer depend only on the interfaces.
- Business modules do **not** import Electron IPC / dialog / fs directly; they receive db, dialogs, logging, etc. through constructor injection, which keeps them testable and replaceable.

### 3.2 Target directory structure

```
PhotoMate/
├── shared/                          # Cross-process shared contracts (pure TS)
│   ├── constants.ts                 # IMAGE_EXTS / THUMB_SIZE / channel constants
│   ├── errors.ts                    # AppError contract
│   └── contracts/
│       ├── domain.ts                # Photo / ScanSummary / GpsPhoto / …
│       ├── api.ts                   # PhotomateApi (full renderer-facing API)
│       └── ipc.ts                   # IpcHandlerMap (main-process channel map)
│
├── electron/
│   ├── main.ts                      # Entry: window + bootstrap(), no business
│   ├── preload.ts                   # Typed bridge implementing PhotomateApi
│   ├── protocol.ts                  # photomate:// (unchanged)
│   ├── app/
│   │   ├── context.ts               # ModuleContext (services / ipc / db / dialogs)
│   │   └── bootstrap.ts             # Assembles context, registers all modules
│   ├── ipc/
│   │   └── registry.ts              # Typed handle() + error envelope + validation
│   ├── repositories/
│   │   ├── photo.repository.ts      # All SQL for the photos table
│   │   └── album.repository.ts      # (future) albums / album_photos
│   ├── infra/
│   │   ├── db.ts                    # SQLite connection + WAL
│   │   ├── migrations.ts            # Schema versioning (new)
│   │   ├── dialogs.service.ts       # Folder / save dialogs
│   │   ├── exif.service.ts          # Unified EXIF reading (exifr / exiftool)
│   │   ├── thumbnail.service.ts     # sharp thumbnails
│   │   └── file-discovery.ts        # walkDir shared by all modules
│   └── modules/
│       ├── index.ts                 # Module registry (new features edit only this)
│       ├── library/
│       │   ├── service.ts           # Library orchestration
│       │   ├── ipc.ts               # Thin adapter: validate → service → return
│       │   └── index.ts             # Module object (name + register)
│       └── gps/
│           ├── service.ts
│           ├── ipc.ts
│           └── index.ts
│
└── src/renderer/
    ├── api/client.ts                # Typed thin wrapper over PhotomateApi
    ├── store/library.ts             # Switched to client
    ├── store/gps.ts                 # (new) GPS state consolidation
    └── pages/...
```

### 3.3 Key design decisions

| Decision | Choice | Rationale |
|----------|--------|-----------|
| Where contracts live | Top-level `shared/`, included by both node and web tsconfigs | Independent main/renderer builds; pure types cost nothing at runtime |
| Who defines interfaces | shared declares; main-process modules implement | Single source of truth, compile-time checks on both ends |
| How the renderer gets the API | Preload exposes namespaced objects, e.g. `window.photomate.library.scan()` | Autocomplete + type safety; kills string channels |
| What business code depends on | Constructor/parameter injection (db, dialogs, logging) | Unit-testable, swappable |
| How errors travel | Unified `AppError` envelope (code / message / details) | IPC-serialization friendly; renderer can classify |
| How features are added | Module template + one registry line | No edits to existing modules |

## 4. Interface Contracts (Core)

> Signatures below are the planned design; the final code is authoritative. This chapter pins down roughly 60% of the refactor's work (the design).

### 4.1 Domain types `shared/contracts/domain.ts`

```ts
export interface Photo {
  id: string
  path: string
  filename: string
  width: number | null
  height: number | null
  size: number
  takenAt: string | null          // EXIF capture time (ISO string)
  importedAt: string
  rating: number
  thumbnailPath: string | null
}

export interface ScanSummary {
  folder: string
  total: number
  added: number
  updated: number
}

export interface ProgressPayload {
  done: number
  total: number
}

export interface GpsPhoto {
  path: string
  filename: string
  takenAt: string | null
  lat: number | null
  lon: number | null
}

export interface GpsSuggestion extends GpsPhoto {
  lat: number
  lon: number
  diff: number                    // ms from the target's capture time
}

export interface GpsScanResult {
  folder: string
  noGps: GpsPhoto[]
  withGps: GpsPhoto[]
}

export interface GpsWriteResult {
  ok: boolean
  destPath?: string               // returned by copyToTemp
  outDir?: string
}
```

### 4.2 Renderer API `shared/contracts/api.ts`

```ts
import type {
  Photo, ScanSummary, ProgressPayload,
  GpsScanResult, GpsPhoto, GpsSuggestion, GpsWriteResult
} from './domain'

export interface LibraryContract {
  scan(): Promise<ScanSummary | null>          // opens folder picker; null if cancelled
  getPhotos(): Promise<Photo[]>
}

export interface GpsContract {
  scan(): Promise<GpsScanResult | null>
  suggest(target: GpsPhoto, donors: GpsPhoto[]): Promise<GpsSuggestion[]>
  copyInPlace(targetPath: string, lat: number, lon: number): Promise<void>
  copyToTemp(targetPath: string, lat: number, lon: number, destDir?: string): Promise<GpsWriteResult>
  chooseOutputDir(): Promise<string | null>
}

export interface PhotomateEvents {
  'library:progress': (payload: ProgressPayload) => void
  // future: 'thumbnail:progress' / 'export:progress' register here too
}

export interface PhotomateApi {
  library: LibraryContract
  gps: GpsContract
  on<E extends keyof PhotomateEvents>(event: E, cb: PhotomateEvents[E]): () => void  // returns unsubscribe
}
```

`on` returns an unsubscribe function, replacing today's manual `off` and preventing leaks after unmount.

### 4.3 Main-process channel map `shared/contracts/ipc.ts`

```ts
export interface IpcHandlerMap {
  'library:scan':        { req: void; res: ScanSummary | null }
  'library:getPhotos':   { req: void; res: Photo[] }
  'gps:scan':            { req: void; res: GpsScanResult | null }
  'gps:suggest':         { req: { target: GpsPhoto; donors: GpsPhoto[] }; res: GpsSuggestion[] }
  'gps:copyInPlace':     { req: { targetPath: string; lat: number; lon: number }; res: void }
  'gps:copyToTemp':      { req: { targetPath: string; lat: number; lon: number; destDir?: string }; res: GpsWriteResult }
  'gps:chooseOutputDir': { req: void; res: string | null }
}
```

`IpcHandlerMap` is the single source of truth for `electron/ipc/registry.ts`:

```ts
// electron/ipc/registry.ts (planned)
type Channel = keyof IpcHandlerMap

export class IpcRegistrar {
  handle<K extends Channel>(
    channel: K,
    handler: (req: IpcHandlerMap[K]['req']) => Promise<IpcHandlerMap[K]['res']>
  ): void
}
// handle() wraps every registration: try/catch → AppError envelope + input guards (phase F)
```

Preload implements `PhotomateApi`; both sides compile against the contract, so any mismatch in channel name, arguments, or return type fails `pnpm typecheck` immediately.

### 4.4 Service interfaces (main-process modules)

```ts
// electron/modules/library/service.ts (planned)
export interface LibraryService {
  scanFolder(folder: string, onProgress?: (p: ProgressPayload) => void): Promise<ScanSummary>
  listPhotos(): Promise<Photo[]>
}

// electron/modules/gps/service.ts (planned)
export interface GpsService {
  scanFolder(folder: string): Promise<GpsScanResult>
  suggest(target: GpsPhoto, donors: GpsPhoto[]): GpsSuggestion[]
  copyInPlace(targetPath: string, lat: number, lon: number): Promise<void>
  copyToTemp(targetPath: string, lat: number, lon: number, destDir?: string): Promise<GpsWriteResult>
}
```

Services receive dependencies via constructor injection and do not `import ipcMain / dialog / fs` internally:

```ts
// planned example: constructor injection
class LibraryServiceImpl implements LibraryService {
  constructor(
    private readonly photos: PhotoRepository,
    private readonly exif: ExifService,
    private readonly thumbnails: ThumbnailService,
    private readonly discovery: FileDiscovery
  ) {}
}
```

### 4.5 Repository interface

```ts
// electron/repositories/photo.repository.ts (planned)
export interface PhotoRow { /* table columns, including is_deleted / file_mtime */ }

export interface PhotoRepository {
  findByPath(path: string): PhotoRow | undefined
  upsert(rows: PhotoRow[]): { added: number; updated: number }
  listActive(): PhotoRow[]
}
```

### 4.6 Module registry

```ts
// electron/modules/index.ts (planned)
export const modules: PhotoMateModule[] = [
  libraryModule,   // { name: 'library', register(ctx) { ... } }
  gpsModule
  // future: editorModule / albumsModule / exportModule appended here
]
```

Final shape of `main.ts`:

```ts
app.whenReady().then(() => {
  createWindow()
  bootstrap(modules)   // assembles db / services / ipc / dialogs and registers all modules
})
```

## 5. Step-by-step Refactor Plan

Guiding principles:

- **Contracts first, implementation second**: every change lands a contract in `shared/` before touching implementations.
- **Behavior-preserving**: no new features during the refactor; run `pnpm typecheck` and manually verify existing features at the end of each phase.
- **Small commits**: one commit per phase, individually revertible.
- Effort estimates are rough single-developer figures.

### Phase A — Shared contract layer (~1–2 days)

Goal: create `shared/`, consolidate duplicated types and constants, zero behavior change.

| Step | Work |
|------|------|
| A1 | Create `shared/contracts/domain.ts`, `shared/constants.ts`, `shared/errors.ts` (see section 4) |
| A2 | Add `shared/**/*` to the includes of `tsconfig.node.json` / `tsconfig.web.json`; optionally add an `@shared` alias in the renderer config of `electron.vite.config.ts` |
| A3 | Remove the duplicated `Photo` / `ScanSummary` / `PhotoInfo` definitions in `store/library.ts`, `electron/library/scan.ts`, and `pages/GpsFixer`; import from shared instead |
| A4 | Merge the three `IMAGE_EXTS` sets into `shared/constants.ts` (union of scan.ts and protocol.ts, adding `.avif` where gps.ts lacks it); update imports |

**Acceptance**: `pnpm typecheck` passes; `rg "interface Photo"` hits only shared; Library / GPS / Settings pages behave identically to before.

### Phase B — Data access layer + library service (~2–3 days)

Goal: split `scan.ts` into repository + infra services + library orchestration.

| Step | Work |
|------|------|
| B1 | `electron/repositories/photo.repository.ts`: extract `findByPath` / `upsert` / `listActive` from `scan.ts` (copy logic, no behavior change) |
| B2 | `electron/infra/exif.service.ts`: wrap `readTakenAt` (exifr) |
| B3 | `electron/infra/thumbnail.service.ts`: wrap `makeThumbnail` / `thumbKey` (sharp) |
| B4 | `electron/infra/file-discovery.ts`: extract `walkDir` (shared by library and gps) |
| B5 | `electron/modules/library/service.ts`: orchestrate `scanFolder` (walk → change detection → parallel EXIF/thumbnail/metadata → batch upsert → onProgress); `listPhotos` delegates to the repository |
| B6 | Slim `electron/ipc/library.ts`: folder picking moves to `infra/dialogs.service.ts`; handlers only validate → call service → return; keep `library:progress` compatible |
| B7 | Move `db.ts` to `infra/db.ts` to prepare for migrations (schema untouched) |

**Acceptance**: scanning the same folder yields identical progress, added/updated counts, and library list; `electron/library/scan.ts` is deleted; `pnpm typecheck` passes.

### Phase C — GPS module (~1–2 days)

Goal: move all business logic out of `ipc/gps.ts` into `modules/gps/service.ts`; the IPC file becomes a thin adapter.

| Step | Work |
|------|------|
| C1 | `modules/gps/service.ts`: `scanFolder` (reuses file-discovery + exif services), `suggest` (pure function, easiest to unit-test), `copyInPlace` / `copyToTemp` (wraps exiftool writes) |
| C2 | `infra/dialogs.service.ts` exposes `pickFolder()`; shared by `gps:scan` and `library:scan` |
| C3 | `modules/gps/ipc.ts`: input validation (path must exist; lat/lon must be valid numbers in range) → service → return |
| C4 | `pages/GpsFixer/index.tsx` uses shared types (type source only; behavior unchanged) |

**Acceptance**: all four GPS operations (scan / suggest / copy to output / write in place) verified manually; `rg "exiftool|walkDir|dialog" electron/modules/gps/ipc.ts` is empty; `suggest` is directly unit-testable.

### Phase D — Typed IPC bridge (~2–3 days)

Goal: both sides communicate via `IpcHandlerMap` / `PhotomateApi`; all renderer magic strings gone. **This is the highest-value step of the refactor.**

| Step | Work |
|------|------|
| D1 | Create `shared/contracts/ipc.ts` (4.3) and `shared/contracts/api.ts` (4.2) |
| D2 | `electron/ipc/registry.ts`: implement `IpcRegistrar.handle()` with a unified try/catch → `AppError` envelope |
| D3 | `electron/preload.ts`: rewrite as namespaced objects per `PhotomateApi`; **during transition** keep the old `invoke/on/off`; the new `on` returns an unsubscribe function |
| D4 | `src/renderer/env.d.ts`: `window.photomate: PhotomateApi` (replaces the generic signature) |
| D5 | `src/renderer/api/client.ts`: thin typed wrapper (event subscriptions consolidated in stores); `store/library.ts` switches to `client.library.*` |
| D6 | New `store/gps.ts` consolidates GPS state; `pages/GpsFixer/index.tsx` uses the store instead of invoking directly |
| D7 | Once `rg "invoke\\('"` is clean, remove the legacy `invoke` kept during the transition |

**Acceptance**: zero `window.photomate.invoke('...')` strings in the renderer; renaming a channel fails compilation; errors arrive in the renderer as `{ code, message }`; edge cases (cancelled pickers, bad paths) verified manually.

### Phase E — Module registry & lifecycle (~1 day)

Goal: `main.ts` no longer owns "register everything"; new modules need one line in `modules/index.ts`.

| Step | Work |
|------|------|
| E1 | `electron/app/context.ts`: define `ModuleContext` (services container, IpcRegistrar, db, dialogs) |
| E2 | Add `index.ts` to each module: `export const libraryModule: PhotoMateModule = { name: 'library', register(ctx) { ... } }` |
| E3 | `electron/modules/index.ts` exports the module array; `app/bootstrap.ts` assembles the context and registers in order |
| E4 | Slim `main.ts`: window creation + `bootstrap(modules)` only |

**Acceptance**: `rg "ipcMain.handle" electron/main.ts` is empty; app starts and all four pages work.

### Phase F — Tests & hardening (~2–4 days, strongly recommended)

Goal: safety net for the refactor; resolves P6 / P7 / P9 / P10.

| Step | Work |
|------|------|
| F1 | Add vitest (devDependency); `"test": "vitest run"` in `package.json` |
| F2 | Unit tests for pure logic: `gps.suggest` ranking/top-5, `thumbKey`, day grouping, `upsert` added/updated logic, `toAppError` serialization |
| F3 | Contract completeness test: walk `IpcHandlerMap` at startup and assert every channel has a registered handler (registry self-check) |
| F4 | IPC input guards: runtime validation in the registry for externally-supplied inputs (`gps:copyInPlace` / `copyToTemp`); hand-written guards for now, no zod |
| F5 | `infra/migrations.ts`: `schema_version` table + versioned migrations; treat the current `SCHEMA_SQL` as v1 |
| F6 | CI (`.github/workflows`) gains a `pnpm test` step |

**Acceptance**: `pnpm test` is green; the self-check catches "channel declared but handler not registered"; schema changes go through migrations.

**Phase summary**: A–F total roughly 9–15 working days; Phase D is the core payoff, Phase F is the long-term safety net, and both can ship independently.

## 6. Future Feature Roadmap

Under the new architecture every feature is a module following the same pattern (template in section 7). The existing roadmap maps to module-level plans below.

### 6.1 v0.3 Image editor (next milestone)

Dependencies: shared contracts, `thumbnail.service`, `exif.service`.

Module structure:

```
electron/modules/editor/
├── service.ts        # sharp pipeline: crop / rotate / brightness / contrast / saturation / temperature + non-destructive save
├── ipc.ts            # EditorContract adapter
└── index.ts
src/renderer/pages/Editor/          # fabric.js canvas (renderer)
src/renderer/store/editor.ts
shared/contracts/editor.ts          # EditorContract
```

Contract draft:

```ts
export interface EditorContract {
  getImageInfo(path: string): Promise<ImageInfo>
  apply(photoId: string, ops: EditOperation[]): Promise<string>   // preview / temp file
  saveAs(photoId: string, ops: EditOperation[], destDir?: string): Promise<{ path: string }>
}

export type EditOperation =
  | { type: 'crop'; x: number; y: number; width: number; height: number }
  | { type: 'rotate'; degrees: number }
  | { type: 'adjust'; brightness?: number; contrast?: number; saturation?: number; temperature?: number }
  | { type: 'filter'; preset: string }
```

Steps:

1. Finalize `shared/contracts/editor.ts` and pass typecheck.
2. `modules/editor/service.ts`: translate `EditOperation` into a sharp pipeline (pure, testable); start with crop / rotate / adjust.
3. Non-destructive save: `saveAs` writes a new file only (temp dir → user-chosen dir); never overwrites the original.
4. Renderer: fabric.js canvas + operation history stack (undo/redo).
5. Filter presets (sharp combinations) and previews.
6. Complete i18n strings (also closes the editor translation todo in TASKS).

**Acceptance**: crop / rotate / basic adjustments save as a new file; original file hash unchanged; undo/redo works.

### 6.2 v0.4 Albums / tags / ratings / search

Dependencies: `photo.repository` (already exists), migrations (from Phase F).

Module structure:

```
electron/repositories/album.repository.ts   # albums / album_photos
electron/repositories/tag.repository.ts     # tags
electron/modules/albums/{service,ipc,index}.ts
electron/modules/search/{service,ipc,index}.ts
shared/contracts/albums.ts  shared/contracts/search.ts
```

Contract draft:

```ts
export interface AlbumContract {
  create(name: string): Promise<Album>
  rename(id: string, name: string): Promise<Album>
  delete(id: string): Promise<void>                 // removes relationships only, never photos
  addPhotos(albumId: string, photoIds: string[]): Promise<void>
  removePhotos(albumId: string, photoIds: string[]): Promise<void>
  list(): Promise<Album[]>
}

export interface RatingContract {
  set(photoId: string, rating: 0 | 1 | 2 | 3 | 4 | 5): Promise<void>
}

export interface SearchContract {
  query(q: { filename?: string; from?: string; to?: string; tags?: string[]; ratingMin?: number }): Promise<Photo[]>
}
```

Steps:

1. Migration v2: indexes/constraints for `album_photos` and `tags`; ratings/tags build on existing columns.
2. Repository + service + IPC + store (module template).
3. Search single-field first (filename), then combined; UI reuses the existing date-grouped rendering.
4. Soft delete: `is_deleted` already exists; delete marks it + offers a move-to-trash button (end of phase).

**Acceptance**: create albums, drag photos in, rate, tag, and search by tag/filename/date all work; deleting only soft-deletes.

### 6.3 v0.5 Export & sharing

Dependencies: `thumbnail.service` (transcoding reuse), `editor.service` (exports may use edited results).

```
electron/modules/export/{service,ipc,index}.ts
shared/contracts/export.ts
shared/contracts/events: 'export:progress'
```

Contract draft:

```ts
export interface ExportOptions {
  format: 'jpeg' | 'png' | 'webp'
  quality?: number
  maxWidth?: number
  watermark?: { text: string; position: 'tl' | 'tr' | 'bl' | 'br' | 'center'; opacity: number }
}

export interface ExportContract {
  exportSingle(photoId: string, opts: ExportOptions, destDir: string): Promise<{ path: string }>
  exportBatch(photoIds: string[], opts: ExportOptions, destDir: string): Promise<{ ok: number; failed: number }>
  copyToClipboard(photoId: string, opts?: ExportOptions): Promise<void>
}
```

Steps:

1. `export.service`: sharp transcoding pipeline (format / quality / size), reusing editor output.
2. Watermark: render text to PNG, composite with sharp.
3. Batch export + `export:progress` events (existing event mechanism).
4. Clipboard copy (Electron clipboard / nativeImage).
5. Export history (optional: new exports table as migration v2).

**Acceptance**: single/batch export with controlled format and quality; watermark support; clipboard copy pastes into chat/social apps.

### 6.4 v1.0 Performance & polish

| Item | Approach | Layer |
|------|----------|-------|
| Large libraries | Virtual scrolling (10k+ photos) | Renderer, Library page |
| Thumbnails not blocking scans | Background thumbnail queue: `thumbnail.service` + `thumbnail:progress` events; scan imports first, thumbs generate async | infra |
| Incremental scans | Build on existing file_mtime / size; scan only new/changed directories | modules/library |
| Cold start | Lazy DB open (on first access) + prepared-statement cache | infra/db |
| Shortcuts | Global keyboard navigation (arrows / E edit / Delete soft-delete) | Renderer hooks |
| Dark mode | Theme tokens (CSS variables) | Renderer |
| Auto-update | electron-updater + GitHub Releases | app layer |

### 6.5 Release & engineering (ongoing)

- Finish macOS signing/notarization and Windows signing (secrets wiring exists; certificates are the missing piece).
- CI gains `pnpm test` and `pnpm lint` (lint script exists but is not wired into CI).
- Versioning: semver + CHANGELOG; recommend completing refactor phases A–F as a v0.2.1 internal milestone before v0.3 feature work.

## 7. New-Feature Development Checklist

Follow this checklist for every new feature so module independence is never broken:

```text
□ 1. shared/contracts/<feature>.ts defines the contract (types + channels + events)
□ 2. electron/modules/<feature>/service.ts implements business logic (injected infra/repositories only, no electron API imports)
□ 3. electron/modules/<feature>/ipc.ts thin adapter: validate → service → return
□ 4. electron/modules/<feature>/index.ts exports the module object
□ 5. electron/modules/index.ts registers one line
□ 6. Preload exposes the namespace (per PhotomateApi; auto-generation later)
□ 7. Renderer store/<feature>.ts uses api/client
□ 8. i18n strings added to both language files
□ 9. Unit tests for pure logic + contract self-check pass
□ 10. README / DEVELOPMENT / TASKS updated
```

**Module-independence red lines (must-check in code review)**:

- Modules never call `ipcMain` / `ipcRenderer` / `dialog` directly (use the injected IpcRegistrar / DialogService).
- `shared/` never imports electron, react, or node built-ins (pure types / constants only).
- Repositories hold SQL only, services hold orchestration only, IPC holds transport only.

## 8. Migration Strategy & Risks

### 8.1 Migration strategy

- Proceed in order Phase A → F; each phase ends runnable, committable, and revertible.
- Phase D is the only "one-shot switch" risk (preload rewrite); the transition plan keeps old and new APIs side by side, migrating pages one by one, then removing the old API.
- No new feature branches during the refactor, so "refactor + feature" problems never stack.

### 8.2 Risks & mitigations

| Risk | Likelihood | Mitigation |
|------|-----------|------------|
| Preload change breaks all renderer pages | Medium | Dual APIs during transition; verify after each page migration |
| added/updated counts drift after splitting scan | Low | Split moves code, does not rewrite algorithms; compare before/after on the same folder |
| exiftool / sharp behavior changes after wrapping | Low | Keep original parameters; unit-test `thumbKey` and `readTakenAt` |
| Migrations incompatible with existing DBs | Low | Migration v1 applies the current `SCHEMA_SQL` verbatim, equivalent to today's behavior |
| Refactor drags on | Medium | Each phase ships independently; value starts after Phase D; F can be deferred but is recommended |

## 9. Definition of Done

The full refactor (A–F) is complete when:

- [ ] Zero magic-string channels in the renderer; everything goes through `PhotomateApi`
- [ ] `rg "interface Photo|IMAGE_EXTS"` hits only shared
- [ ] `electron/ipc/gps.ts` and `electron/ipc/library.ts` contain no business logic (fs / exiftool / sharp / dialog)
- [ ] `main.ts` has no `ipcMain.handle`
- [ ] Adding a feature = new module + one registry line, no edits to existing modules
- [ ] `pnpm typecheck` and `pnpm test` are green
- [ ] Scan, all four GPS operations, and language switching behave exactly as before
- [ ] Docs (this file + DEVELOPMENT + TASKS) are in sync
