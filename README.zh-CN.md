# 📷 PhotoMate

[![GitHub stars](https://img.shields.io/github/stars/Chenghao999/PhotoMate.svg)](https://github.com/Chenghao999/PhotoMate/stargazers)

> [English](README.md) · 简体中文

> [!NOTE]
> GPS 修复功能已由 [gpscopy](https://github.com/Chenghao999/gpscopy) 替代 —— 一个轻量的跨平台命令行工具，用于从带 GPS 的照片读取坐标并批量写入缺少 GPS 的照片（支持 Sony ARW/HIF、JPEG、iPhone HEIC/HEIF 及其他 RAW）。PhotoMate 保持现状，仅作保留参考。

PhotoMate 是一款基于 **Electron + React + TypeScript** 的跨平台（Windows / macOS）桌面照片管理与编辑应用，帮助你从本地磁盘导入、整理、浏览、编辑和导出照片。

> **当前版本（v0.2.0）：多语言界面** —— 默认英文，支持中文，基于 i18next 实现。README 与开发文档均提供中英双语。

## ✨ 功能特性

- **图库管理** — 递归扫描本地文件夹，导入 `.jpg` / `.png` / `.heic` / `.webp` / `.tiff` / `.avif`，读取 EXIF（拍摄时间、尺寸），用 sharp 生成 200px 缩略图缓存，SQLite 记录元数据。
- **图库浏览** — 按日期分组的网格展示，全屏 Lightbox 预览并支持键盘翻页。
- **GPS 修复器** — 找出缺少 GPS 坐标的照片，按拍摄时间推荐最近的有 GPS 照片作为坐标来源，支持复制后写入或直接写入原文件。
- **图片编辑** *(开发中)* — 裁剪、旋转、亮度/对比度/饱和度调整、滤镜，非破坏性编辑。
- **导出与分享** *(规划中)* — 导出为 JPEG/PNG/WebP、水印、批量导出、一键复制到剪贴板。

## 🛠️ 技术栈

| 层级 | 技术 |
|------|------|
| 桌面框架 | Electron 31+ |
| 前端 | React 18 + TypeScript |
| 构建 | Vite（electron-vite） |
| 状态管理 | Zustand |
| 国际化 | i18next + react-i18next |
| 图片处理 | sharp（主进程）+ fabric.js（渲染层，规划中） |
| 数据库 | better-sqlite3（本地 SQLite） |
| 打包 | electron-builder（.dmg / .exe） |

## 🚀 快速开始

### ✅ 环境要求

- Node.js >= 22.13
- pnpm >= 11

### ▶️ 安装与运行

```bash
git clone https://github.com/Chenghao999/PhotoMate.git
cd PhotoMate
pnpm install
pnpm dev
```

### 📦 构建与打包

```bash
pnpm build          # 生产构建
pnpm dist           # 打包当前平台
pnpm dist:mac       # 打包 macOS（.dmg）+ ad-hoc 签名 + 检查
pnpm dist:win       # 打包 Windows（.exe，NSIS）
pnpm dist:linux     # 打包 Linux（AppImage、.deb）
```

说明：

- `dist` / `dist:mac` 会随后运行 `verify:dist`，检查所有运行时依赖与原生模块（better-sqlite3、sharp/libvips、exiftool）是否完整进包。
- **Windows / Linux**：本机打 `.exe` 需要 [Wine](https://www.winehq.org/)（`brew install --cask wine-stable`），打 AppImage/`.deb` 需要 Linux 机器；最简单的方式是让 CI 构建三个平台——推送 `v*` 标签即可（见下）。
- **没有 Apple 开发者账号？** `dist:mac` 会对应用做 ad-hoc 签名（`sign:mac`）并清除隔离属性，你可以在自己的 Mac 上正常打开。要面向所有人正式签名/公证，配置证书 secrets（`CSC_LINK`、`CSC_KEY_PASSWORD`、`APPLE_*`）即可——见 DEVELOPMENT.md → 代码签名与公证。

### 🔄 自动发布

推送版本标签即可触发 CI 自动构建双平台安装包并生成 GitHub Release：

```bash
git tag v0.2.0
git push origin v0.2.0
```

详见 `.github/workflows/release.yml`。当前安装包未签名，签名与公证计划在 v1.0 完成。

## 📁 项目结构

```
PhotoMate/
├── shared/                   # 跨进程共享契约（类型 / 常量 / 错误）
├── electron/                  # 主进程
│   ├── main.ts                # 入口，窗口创建
│   ├── preload.ts             # 类型化 contextBridge API（实现 PhotomateApi）
│   ├── protocol.ts            # photomate:// 自定义协议，提供本地图片
│   ├── app/                   # 模块上下文 + bootstrap
│   ├── ipc/registry.ts        # 类型化 IPC 注册（契约驱动）
│   ├── repositories/          # SQLite 数据访问
│   ├── infra/                 # db / migrations / dialogs / exif / 缩略图
│   └── modules/               # 功能模块（图库 / GPS / 未来的编辑器…）
├── src/renderer/              # React 渲染进程
│   ├── pages/
│   │   ├── Library/           # 网格 + 日期分组 + Lightbox
│   │   ├── GpsFixer/          # GPS 修复流程
│   │   ├── Settings/          # 语言切换
│   │   └── Editor/            # （规划中）
│   ├── i18n/                  # en-US / zh-CN 语言资源
│   ├── store/                 # Zustand 状态（library / gps）
│   ├── api/client.ts          # window.photomate 类型化客户端
│   └── styles/global.css
├── tests/                     # vitest 单元测试
└── ...
```

## 📚 文档

- [Development Guide（English）](DEVELOPMENT.md) · [开发文档](DEVELOPMENT.zh-CN.md)
- [Task Plan（English）](TASKS.md) · [任务计划](TASKS.zh-CN.md)
- [Architecture Refactor Plan（English）](REFACTOR-PLAN.md) · [架构重构与开发规划](REFACTOR-PLAN.zh-CN.md)
- [Manual Testing Guide（English）](TESTING.md) · [手动测试教程](TESTING.zh-CN.md)

## 🗺️ 里程碑

| 版本 | 目标 |
|------|------|
| v0.1 | 图库扫描、缩略图网格、基础浏览、GPS 修复器 |
| v0.2 ✅ | 多语言界面（默认英文 + 中文）、i18n 框架 |
| **v0.3（下一个版本）** | **图片编辑器（裁剪、旋转、基础调整）** |
| v0.4 | 相册、标签、搜索、评分 |
| v0.5 | 导出与分享 |
| v1.0 | 滤镜预设、批量操作、性能优化 |

## 📄 许可证

[MIT](LICENSE)
