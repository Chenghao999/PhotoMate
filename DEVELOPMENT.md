# PhotoMate 开发文档

## 项目概述

PhotoMate 是一款跨平台（Windows / macOS）桌面照片管理与编辑应用，核心功能包括：

- 照片导入与智能分类管理
- 基础图片编辑（裁剪、调色、滤镜）
- 社交分享导出

---

## 技术栈

| 层级 | 技术 | 说明 |
|------|------|------|
| 桌面框架 | [Electron](https://www.electronjs.org/) v30+ | 跨平台容器，Win/Mac 统一打包 |
| 前端框架 | [React](https://react.dev/) 18 + TypeScript | 组件化 UI |
| 构建工具 | [Vite](https://vitejs.dev/) | 开发热更新，构建速度快 |
| 状态管理 | [Zustand](https://zustand-demo.pmnd.rs/) | 轻量，适合桌面应用 |
| 图片处理 | [sharp](https://sharp.pixelplumbing.com/)（主进程）+ [fabric.js](http://fabricjs.com/)（渲染层） | sharp 处理文件读写，fabric.js 做画布编辑 |
| 数据库 | [better-sqlite3](https://github.com/WiseLibs/better-sqlite3) | 本地 SQLite，存储图库元数据 |
| 打包发布 | [electron-builder](https://www.electron.build/) | 生成 .exe / .dmg 安装包 |

---

## 项目结构

```
PhotoMate/
├── electron/                  # 主进程
│   ├── main.ts                # 入口，窗口创建
│   ├── ipc/                   # IPC 通信处理器
│   │   ├── library.ts         # 图库操作
│   │   ├── editor.ts          # 图片处理
│   │   └── export.ts          # 导出分享
│   └── db/                    # 数据库操作
│       └── schema.ts
├── src/                       # 渲染进程（React）
│   ├── pages/
│   │   ├── Library/           # 图库主页
│   │   ├── Editor/            # 编辑器
│   │   └── Settings/          # 设置
│   ├── components/            # 通用组件
│   ├── store/                 # Zustand 状态
│   └── main.tsx
├── public/
├── package.json
├── vite.config.ts
└── electron-builder.config.ts
```

---

## 核心功能模块

### 1. 图库管理

- 扫描本地文件夹，递归读取 `.jpg` / `.png` / `.heic` / `.webp` 等格式
- 按日期、地点（EXIF）、相册自动分类
- 缩略图缓存（sharp 生成 200px 预览图，存入 `~/.photomate/cache/`）
- SQLite 记录路径、元数据、标签、评分

### 2. 图片编辑

- 画布编辑器基于 fabric.js
- 基础调整：亮度、对比度、饱和度、色温
- 裁剪与旋转
- 滤镜预设（黑白、复古、清新等）
- 编辑操作非破坏性，原文件不覆盖，保存时生成新文件

### 3. 导出与分享

- 导出为指定尺寸/质量的 JPEG/PNG/WebP
- 水印添加（文字/图片）
- 批量导出
- 一键复制到剪贴板（用于直接粘贴到社交媒体）

---

## 开发环境搭建

```bash
# 依赖
node >= 20
npm >= 10

# 安装
git clone https://github.com/your-org/PhotoMate.git
cd PhotoMate
npm install

# 开发模式（Electron + Vite 同时启动）
npm run dev

# 构建
npm run build

# 打包（当前平台）
npm run dist

# 打包指定平台
npm run dist:mac
npm run dist:win
```

---

## IPC 通信约定

主进程与渲染进程通过 `ipcMain` / `ipcRenderer` 通信，命名规则：`模块:动作`

```
library:scan          扫描文件夹
library:getThumbnail  获取缩略图
editor:process        执行图片处理操作
editor:save           保存编辑结果
export:single         导出单张
export:batch          批量导出
```

渲染进程通过 `contextBridge` 暴露的 `window.photomate.invoke(channel, ...args)` 调用。

---

## 数据库 Schema

```sql
-- 图片记录
CREATE TABLE photos (
  id          TEXT PRIMARY KEY,
  path        TEXT NOT NULL UNIQUE,
  filename    TEXT NOT NULL,
  width       INTEGER,
  height      INTEGER,
  size        INTEGER,        -- bytes
  taken_at    TEXT,           -- EXIF 拍摄时间
  imported_at TEXT NOT NULL,
  rating      INTEGER DEFAULT 0,
  is_deleted  INTEGER DEFAULT 0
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

---

## 构建产物

| 平台 | 格式 | 说明 |
|------|------|------|
| macOS | `.dmg` + `.app` | 支持 Apple Silicon & Intel 通用包 |
| Windows | `.exe` (NSIS 安装包) | 支持 x64 |

---

## 里程碑

| 阶段 | 目标 |
|------|------|
| v0.1 | 图库扫描、缩略图展示、基础浏览 |
| v0.2 | 图片编辑器（裁剪、基础调色） |
| v0.3 | 相册管理、标签、搜索 |
| v0.4 | 导出与分享功能 |
| v1.0 | 滤镜预设、批量操作、性能优化 |
