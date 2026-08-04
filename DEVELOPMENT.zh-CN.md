# PhotoMate 开发文档

> [English](DEVELOPMENT.md) · 简体中文

## 项目概述

PhotoMate 是一款跨平台（Windows / macOS）桌面照片管理与编辑应用，核心功能包括：

- 照片导入与智能分类管理
- 基础图片编辑（裁剪、调色、滤镜）
- 社交分享导出
- **多语言界面（默认英文，支持中文）** —— 已在当前版本 v0.2.0 交付

## 技术栈

| 层级 | 技术 | 说明 |
|------|------|------|
| 桌面框架 | Electron 31+ | 跨平台容器，Win/Mac 统一打包 |
| 前端框架 | React 18 + TypeScript | 组件化 UI |
| 构建工具 | Vite（electron-vite） | 开发热更新，构建速度快 |
| 状态管理 | Zustand | 轻量，适合桌面应用 |
| 国际化 | i18next + react-i18next | 默认英文，中文为辅 |
| 图片处理 | sharp（主进程）+ fabric.js（渲染层，规划中） | sharp 处理文件读写，fabric.js 做画布编辑 |
| 数据库 | better-sqlite3 | 本地 SQLite，存储图库元数据 |
| 打包发布 | electron-builder | 生成 .exe / .dmg 安装包 |

## 项目结构

```
PhotoMate/
├── shared/                   # 跨进程共享契约（无运行时依赖）
│   ├── constants.ts          # IMAGE_EXTS / 缩略图尺寸 / 通道名常量
│   ├── errors.ts             # AppError 错误契约（code / message / details）
│   └── contracts/            # domain.ts / api.ts（PhotomateApi）/ ipc.ts（IpcHandlerMap）
├── electron/                  # 主进程
│   ├── main.ts                # 入口，窗口创建
│   ├── preload.ts             # 类型化 contextBridge（实现 PhotomateApi）
│   ├── protocol.ts            # photomate:// 自定义协议，提供本地图片
│   ├── app/                   # ModuleContext + bootstrap（模块注册表装配）
│   ├── ipc/registry.ts        # 类型化 handle() + 错误信封 + 入参校验
│   ├── repositories/          # 数据访问（photo.repository.ts：photos 表全部 SQL）
│   ├── infra/                 # db / migrations / dialogs / exif / thumbnail / file-discovery
│   └── modules/               # 功能模块（service + ipc + index）
│       ├── index.ts           # 模块注册表 —— 新功能在此注册
│       ├── library/           # 图库：扫描 / EXIF / 缩略图编排
│       └── gps/               # GPS 修复器：服务 + IPC 适配
├── src/renderer/              # 渲染进程（React）
│   ├── pages/
│   │   ├── Library/           # 图库主页（网格、日期分组、Lightbox）
│   │   ├── GpsFixer/          # GPS 修复器页面
│   │   ├── Settings/          # 设置（语言切换）
│   │   └── Editor/            # 编辑器（待实现）
│   ├── components/            # 通用组件
│   ├── store/                 # Zustand 状态（library / gps）
│   ├── api/client.ts          # window.photomate 的类型化客户端
│   ├── i18n/                  # 语言资源（en / zh-CN）
│   ├── styles/global.css
│   ├── env.d.ts               # window.photomate: PhotomateApi
│   └── main.tsx
├── tests/                     # vitest 单元测试
├── package.json
├── electron.vite.config.ts
└── tsconfig.json
```

## 核心功能模块

### 1. 图库管理

- 递归扫描本地文件夹中的 `.jpg` / `.png` / `.heic` / `.webp` / `.tiff` / `.avif`
- 读取 EXIF 拍摄时间与图片尺寸，写入 SQLite（`~/.photomate/photomate.db`）
- 用 sharp 生成 200px 缩略图，缓存到 `~/.photomate/cache/`（按 路径+mtime+大小 作为 key，未变更文件跳过）
- 按日期分组的网格展示，全屏 Lightbox 支持键盘翻页
- 相册、标签、评分、搜索规划在后续阶段

### 2. 图片编辑（待实现）

- 画布编辑器基于 fabric.js
- 基础调整：亮度、对比度、饱和度、色温
- 裁剪与旋转
- 滤镜预设（黑白、复古、清新等）
- 编辑操作非破坏性，原文件不覆盖，保存时生成新文件

### 3. GPS 修复器

扫描文件夹，找出缺少 GPS 坐标的照片，并按拍摄时间推荐最近的有 GPS 照片作为坐标来源。

**功能**

- 递归扫描文件夹内所有图片（JPEG、HEIC、PNG、TIFF、WebP）
- 左侧列出所有无 GPS 照片，显示文件名和拍摄时间
- 点击某张照片后，右侧按时间差升序推荐最多 5 张有 GPS 的照片
- 显示候选照片与目标的时间差（秒/分钟/小时/天）及经纬度坐标

**两种写入模式**

| 模式 | 行为 | 原文件 |
|------|------|--------|
| 复制后写入 | 将原文件复制到输出目录，再向副本写入 GPS | 不改动 |
| 直接写入原文件 | 原地修改 EXIF（危险操作，UI 以红色标注） | 会被修改 |

输出目录默认为系统临时目录，可在界面上自定义。

**IPC 通道**

```
gps:scan            打开文件夹对话框，扫描返回 { noGps, withGps }
gps:suggest         按时间差排序推荐供体（前5）
gps:copyInPlace     直接向原文件写入 GPS
gps:copyToTemp      复制到输出目录后写入 GPS
gps:chooseOutputDir 打开目录选择对话框
```

**依赖**：`exiftool-vendored`（内置 ExifTool 二进制，支持读写 HEIC 等格式）

### 4. 多语言支持（i18n）

已在**当前版本 v0.2.0** 交付：

- 框架：`i18next` + `react-i18next`
- 默认语言：**英文**；同时支持中文（`zh-CN`）
- 语言选择持久化到 `localStorage`（`photomate.lang`），可在设置页切换
- 语言资源位于 `src/renderer/i18n/locales/{en,zh-CN}.json`
- 新增语言：添加新的 JSON 资源，在 `src/renderer/i18n/index.ts` 注册，并在设置页增加选项
- 所有页面（导航、图库、GPS 修复器、设置）均已翻译；编辑器实现时同步翻译
- 文档（README / 开发文档）提供中英双语（英文为主，中文为辅）

### 5. 导出与分享（待实现）

- 导出为指定尺寸/质量的 JPEG/PNG/WebP
- 水印添加（文字/图片）
- 批量导出
- 一键复制到剪贴板（用于直接粘贴到社交媒体）

## 开发环境搭建

```bash
# 依赖
node >= 22.13
pnpm >= 11

# 安装
git clone https://github.com/Chenghao999/PhotoMate.git
cd PhotoMate
pnpm install

# 开发模式（Electron + Vite 同时启动）
pnpm dev

# 构建
pnpm build

# 打包（当前平台）
pnpm dist

# 打包指定平台
pnpm dist:mac
pnpm dist:win
pnpm dist:linux

# 检查打包产物（dist / dist:mac 会自动运行）
pnpm verify:dist

# 单元测试（vitest）
pnpm test

# ad-hoc 签名 macOS 构建（无需开发者账号）
pnpm sign:mac
```

> 说明：`better-sqlite3` 使用 N-API 构建（v12+），无需为 Electron 单独 rebuild；如需重建原生依赖可执行 `pnpm exec electron-builder install-app-deps`。
>
> 打包注意事项：
>
> - `pnpm` 使用 `hoisted` 扁平布局（`.npmrc`）——electron-builder 无法从 pnpm 默认的隔离布局收集传递依赖。
> - `verify:dist`（scripts/verify-package.cjs）会检查构建出的 `.app`：渲染包、运行时依赖、解包的原生模块是否齐全。
> - **本地打 Windows**：`pnpm dist:win` 需要 Wine（`brew install --cask wine-stable`）；推荐用 GitHub Actions 在 Windows runner 上构建 `.exe`。
> - **macOS 无开发者账号**：`pnpm dist:mac` 会运行 `scripts/sign-mac.sh`，对应用做 ad-hoc 签名并清除隔离属性，本机可直接打开；对外分发仍需 Apple 开发者证书 + 公证（阶段 7）。

## IPC 通信约定

主进程与渲染进程通过 `ipcMain` / `ipcRenderer` 通信，命名规则：`模块:动作`

```
library:scan          扫描文件夹 → { folder, total, added, updated }
library:getPhotos     获取全部照片（新的在前）
library:progress      扫描期间推送进度事件（{ done, total }）
gps:scan              扫描文件夹，返回 { noGps, withGps }
gps:suggest           按时间差推荐 GPS 供体
gps:copyInPlace       直接向原文件写入 GPS
gps:copyToTemp        复制副本后写入 GPS
gps:chooseOutputDir   选择输出目录
editor:process        （待实现）执行图片处理操作
editor:save           （待实现）保存编辑结果
export:single         （待实现）导出单张
export:batch          （待实现）批量导出
```

通道名、请求/响应类型、事件全部在 `shared/contracts/` 中定义一次（`IpcHandlerMap` / `PhotomateApi`）。渲染层调用 preload 暴露的类型化 API，例如 `window.photomate.library.scan()`、`window.photomate.gps.copyToTemp(...)`；主进程通过 `electron/ipc/registry.ts` 注册处理器，异常统一包装为 `AppError` 信封（`{ ok, data } | { ok: false, error }`）。主进程抛出的错误在渲染层以 `code: message` 形式呈现，并带 `code` 属性供分类处理。

本地图片与缩略图通过自定义协议 `photomate://image/?p=<路径>` 提供（见 `electron/protocol.ts`），用 `window.photomate.fileUrl(path)` 生成地址。

> 原生模块说明：`better-sqlite3` 按运行时 ABI 编译。`pnpm dev` / 打包会为 Electron 重编译，因此在系统 Node 下运行 `pnpm test` 时数据库测试会自动跳过（原生绑定无法加载时跳过；CI 使用 Node ABI 构建，会正常执行）。

## 数据库 Schema

```sql
-- 图片记录
CREATE TABLE photos (
  id             TEXT PRIMARY KEY,
  path           TEXT NOT NULL UNIQUE,
  filename       TEXT NOT NULL,
  width          INTEGER,
  height         INTEGER,
  size           INTEGER,        -- bytes
  taken_at       TEXT,           -- EXIF 拍摄时间
  imported_at    TEXT NOT NULL,
  rating         INTEGER DEFAULT 0,
  is_deleted     INTEGER DEFAULT 0,
  thumbnail_path TEXT,           -- 缩略图缓存路径
  file_mtime     INTEGER         -- 文件修改时间（ms），用于跳过未变更文件
);

-- 相册
CREATE TABLE albums (
  id         TEXT PRIMARY KEY,
  name       TEXT NOT NULL,
  created_at TEXT NOT NULL
);

-- 相册-照片关联
CREATE TABLE album_photos (
  album_id TEXT,
  photo_id TEXT,
  PRIMARY KEY (album_id, photo_id)
);

-- 标签
CREATE TABLE tags (
  photo_id TEXT,
  tag      TEXT,
  PRIMARY KEY (photo_id, tag)
);
```

## 构建产物

| 平台 | 格式 | 说明 |
|------|------|------|
| macOS | `.dmg` + `.app` | 支持 Apple Silicon & Intel 通用包 |
| Windows | `.exe` (NSIS 安装包) | 支持 x64 |
| Linux | `.AppImage` + `.deb` | 支持 x64 |

## 自动发布（GitHub Actions）

仓库内置 `.github/workflows/release.yml`，可自动构建并发布安装包：

1. 推送版本标签（如 `v0.2.0`）：`git tag v0.2.0 && git push origin v0.2.0`
2. GitHub Actions 分别在 `macos-latest`（`.dmg`）和 `windows-latest`（`.exe`，NSIS）上构建
3. `electron-builder --publish always` 创建/更新 GitHub Release 并上传安装包
4. 也可以在 Actions 页面手动触发（`workflow_dispatch`）

说明：

- 使用自动的 `GITHUB_TOKEN`（需要在仓库 Settings → Actions → General 开启 “Read and write” 工作流权限）
- 推送标签（如 `v0.2.0`）会同时构建 macOS（`.dmg`）、Windows（`.exe`）与 Linux（`.AppImage`/`.deb`）并上传到同一个 Release
- 默认未签名；macOS 会弹出 Gatekeeper 安全提示。配置签名 secrets 后即可正式签名——见下
- 本地打包仍可用 `pnpm dist`（产物在 `release/`）

## 代码签名与公证（证书）

签名已接入 electron-builder 与 CI 工作流，配置好 secrets 即可，无需改代码。

**GitHub Actions secrets**（仓库 Settings → Secrets and variables → Actions）：

| Secret | 用途 |
|--------|------|
| `CSC_LINK` | macOS 证书 `.p12` 的 Base64 |
| `CSC_KEY_PASSWORD` | 该 `.p12` 的密码 |
| `APPLE_ID` / `APPLE_APP_SPECIFIC_PASSWORD` / `APPLE_TEAM_ID` | macOS 公证 |
| `WIN_CSC_LINK` / `WIN_CSC_PASSWORD` | Windows 证书（可选） |

生成 Base64：`base64 -i cert.p12 | pbcopy`

**本机 macOS 签名**（证书已导入钥匙串）：

```bash
security import cert.p12 -k ~/Library/Keychains/login.keychain-db -P "PASSWORD" -T /usr/bin/codesign
pnpm dist:mac
```

electron-builder 会自动发现证书并签名；`scripts/sign-mac.sh` 检测到正式签名后不会用 ad-hoc 覆盖。没有证书时仍回退到 ad-hoc 签名，保证本机可打开。

## 里程碑

| 版本 | 目标 |
|------|------|
| v0.1 | 图库扫描、缩略图展示、基础浏览、GPS 修复器 |
| v0.2 ✅ | 多语言界面：默认英文 + 中文 |
| **v0.3（下一个版本）** | **图片编辑器（裁剪、基础调色）** |
| v0.4 | 相册管理、标签、搜索 |
| v0.5 | 导出与分享功能 |
| v1.0 | 滤镜预设、批量操作、性能优化 |
