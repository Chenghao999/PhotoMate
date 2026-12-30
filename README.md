# 📷 PhotoMate

[![GitHub stars](https://img.shields.io/github/stars/Chenghao999/PhotoMate.svg)](https://github.com/Chenghao999/PhotoMate/stargazers)

> English · [简体中文](README.zh-CN.md)

> [!NOTE]
> The GPS repair feature has been superseded by [gpscopy](https://github.com/Chenghao999/gpscopy) — a lightweight cross-platform CLI for copying GPS coordinates from photos that have them to photos that don't (supports Sony ARW/HIF, JPEG, iPhone HEIC/HEIF and other RAW). PhotoMate is kept as-is for reference.

PhotoMate is a cross-platform (Windows / macOS) desktop photo management and editing app built with **Electron + React + TypeScript**. It helps you import, organize, browse, edit, and export photos from your local disk.

> **Current release (v0.2.0): multi-language UI** — English by default, with Chinese available, powered by i18next. Both this README and the development docs are maintained bilingually.

## ✨ Features

- **Photo library** — scan local folders recursively, import `.jpg` / `.png` / `.heic` / `.webp` / `.tiff` / `.avif`, read EXIF metadata (capture time, dimensions), and cache 200px thumbnails locally with SQLite.
- **Library browsing** — grid view grouped by date, full-screen Lightbox with keyboard navigation.
- **GPS Fixer** — find photos missing GPS coordinates and borrow coordinates from the nearest (by capture time) photo that has GPS, writing to a copy or in place.
- **Image editor** *(in progress)* — crop, rotate, adjust brightness/contrast/saturation, and filters, non-destructive editing.
- **Export & share** *(planned)* — export as JPEG/PNG/WebP, watermark, batch export, copy to clipboard.

## 🛠️ Tech Stack

| Layer | Technology |
|-------|-----------|
| Desktop shell | Electron 31+ |
| Frontend | React 18 + TypeScript |
| Build | Vite (electron-vite) |
| State | Zustand |
| i18n | i18next + react-i18next |
| Image processing | sharp (main process) + fabric.js (renderer, planned) |
| Database | better-sqlite3 (SQLite, local) |
| Packaging | electron-builder (.dmg / .exe) |

## 🚀 Getting Started

### ✅ Prerequisites

- Node.js >= 22.13
- pnpm >= 11

### ▶️ Install & Run

```bash
git clone https://github.com/Chenghao999/PhotoMate.git
cd PhotoMate
pnpm install
pnpm dev
```

### 📦 Build & Package

```bash
pnpm build          # type-safe production build
pnpm dist           # package for the current platform
pnpm dist:mac       # package macOS (.dmg) + ad-hoc sign + verify
pnpm dist:win       # package Windows (.exe, NSIS)
pnpm dist:linux     # package Linux (AppImage, .deb)
```

Notes:

- `dist` / `dist:mac` run `verify:dist` afterwards, which checks that all runtime dependencies and native modules (better-sqlite3, sharp/libvips, exiftool) made it into the package.
- **Windows / Linux**: building them locally requires [Wine](https://www.winehq.org/) for `.exe` (`brew install --cask wine-stable`) or a Linux machine for AppImage/`.deb`. The easiest way is to let CI build all three platforms: push a `v*` tag (see below).
- **No Apple developer account?** `dist:mac` ad-hoc signs the app (`sign:mac`) and clears the quarantine attribute, so you can open the app on your own Mac. To sign/notarize for everyone, add the certificate secrets (`CSC_LINK`, `CSC_KEY_PASSWORD`, `APPLE_*`) — see DEVELOPMENT.md → Code Signing.

### 🔄 Automatic Releases

Pushing a version tag triggers CI to build installers for both platforms and create a GitHub Release:

```bash
git tag v0.2.0
git push origin v0.2.0
```

See `.github/workflows/release.yml` for details. Releases are unsigned for now; signing/notarization is planned for v1.0.

## 📁 Project Structure

```
PhotoMate/
├── shared/                   # Cross-process typed contracts (types / constants / errors)
├── electron/                  # Main process
│   ├── main.ts                # Entry, window creation
│   ├── preload.ts             # Typed contextBridge API (implements PhotomateApi)
│   ├── protocol.ts            # photomate:// custom scheme for local images
│   ├── app/                   # Module context + bootstrap
│   ├── ipc/registry.ts        # Typed IPC registration (contract-driven)
│   ├── repositories/          # SQLite data access
│   ├── infra/                 # db / migrations / dialogs / exif / thumbnails
│   └── modules/               # Feature modules (library / gps / future editor…)
├── src/renderer/              # React renderer
│   ├── pages/
│   │   ├── Library/           # Grid + date groups + Lightbox
│   │   ├── GpsFixer/          # GPS repair workflow
│   │   ├── Settings/          # Language switcher
│   │   └── Editor/            # (planned)
│   ├── i18n/                  # en-US / zh-CN resources
│   ├── store/                 # Zustand stores (library / gps)
│   ├── api/client.ts          # Typed client over window.photomate
│   └── styles/global.css
├── tests/                     # vitest unit tests
└── ...
```

## 📚 Documentation

- [Development Guide (English)](DEVELOPMENT.md) · [开发文档（中文）](DEVELOPMENT.zh-CN.md)
- [Task Plan (English)](TASKS.md) · [任务计划（中文）](TASKS.zh-CN.md)
- [Architecture Refactor Plan (English)](REFACTOR-PLAN.md) · [架构重构与开发规划（中文）](REFACTOR-PLAN.zh-CN.md)
- [Manual Testing Guide (English)](TESTING.md) · [手动测试教程（中文）](TESTING.zh-CN.md)

## 🗺️ Roadmap

| Version | Goal |
|---------|------|
| v0.1 | Library scan, thumbnail grid, basic browsing, GPS Fixer |
| v0.2 ✅ | Multi-language UI (English default + Chinese), i18n framework |
| **v0.3 (next)** | **Image editor (crop, rotate, basic adjustments)** |
| v0.4 | Albums, tags, search, ratings |
| v0.5 | Export & sharing |
| v1.0 | Filter presets, batch operations, performance |

## 📄 License

[MIT](LICENSE)
