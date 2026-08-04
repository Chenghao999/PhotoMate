# PhotoMate 架构重构与开发规划

> 简体中文 · [English](REFACTOR-PLAN.md)
>
> 状态：规划文档（v0.1）；阶段 A–F 已于 2026-08-04 在 `refactor/modular-architecture` 分支实施完成（含测试与 CI）
>
> 关联文档：[开发文档](DEVELOPMENT.zh-CN.md) · [任务计划](TASKS.zh-CN.md)

## 1. 文档目的

当前代码总量约 1400 行，功能还不多，但已经出现几类会随功能增长迅速恶化的结构性问题：业务逻辑与 IPC 传输耦合、领域类型多处重复定义、通道名靠魔数字符串、同一常量分散且不一致。接下来图片编辑器、相册、导出等新功能会陆续进入开发，如果不先做结构性约束，`electron/ipc/` 和页面组件会继续膨胀成互相纠缠的"上帝模块"，改一处报错多处，开发与排障成本都会持续上升。

本规划解决两件事：

1. **接口化**：让主进程与渲染进程之间以类型化契约互相调用，消灭魔数字符串通道与重复类型，两端改错立即编译报错；
2. **模块化**：把每个功能做成独立模块（模块 = 业务服务 + IPC 适配 + 共享契约），新功能按固定模板增量添加，不修改既有模块。

本文档只做规划，不含任何代码改动。实施时按第 5 章分阶段推进，每个阶段结束都可运行、可验收、可回滚。

## 2. 现状分析

### 2.1 当前结构

```
PhotoMate/
├── electron/                  # 主进程
│   ├── main.ts                # 入口：创建窗口 + 注册所有 IPC
│   ├── preload.ts             # contextBridge：只暴露通用 invoke(channel, ...args)
│   ├── protocol.ts            # photomate:// 自定义协议（本地图片）
│   ├── ipc/
│   │   ├── library.ts         # 图库 IPC：library:scan / library:getPhotos
│   │   └── gps.ts             # GPS IPC：5 个通道，业务逻辑全部混在这里
│   ├── library/scan.ts        # 扫描 / EXIF / 缩略图 / 数据库写入全部揉在一起
│   └── db/
│       ├── db.ts              # SQLite 连接（~/.photomate/photomate.db）
│       └── schema.ts          # 表结构（无版本管理）
│
└── src/renderer/              # 渲染进程
    ├── App.tsx                # 页面切换（含编辑器占位页）
    ├── store/library.ts       # Zustand store，直接写通道字符串
    ├── pages/
    │   ├── Library/           # 图库页
    │   ├── GpsFixer/          # GPS 页（页面里直接 invoke('gps:...')）
    │   └── Settings/          # 设置页
    └── env.d.ts               # window.photomate 只有通用 invoke/on/off 签名
```

### 2.2 当前数据流

```
页面 → window.photomate.invoke('library:scan') → ipcMain.handle → scan.ts → SQLite
       ↑ 字符串通道，无类型                    ↑ 同一字符串，两端靠手写保持一致
```

通道名、参数结构、返回结构在两端都没有编译期约束，任何一端写错都只能在运行期暴露。

### 2.3 问题清单

| # | 问题 | 位置 | 后果 |
|---|------|------|------|
| P1 | 通道名是魔数字符串 | `store/library.ts`、`pages/GpsFixer/index.tsx`、`electron/ipc/*.ts` | 改一个通道名两端不同步不会报错，运行期才炸 |
| P2 | 业务逻辑混在 IPC 处理器里 | `electron/ipc/gps.ts`（walkDir / exiftool / 建议算法 / 复制逻辑全在里面） | 无法单测、无法复用，文件持续膨胀 |
| P3 | 领域类型重复定义 | `Photo`/`ScanSummary` 在 `store/library.ts`、`electron/library/scan.ts`、页面各有一份；`PhotoInfo` 在 gps 与页面各有一份 | 改一个字段要改多处，漏改即出错 |
| P4 | 常量不一致 | `IMAGE_EXTS` 在 `scan.ts`、`ipc/gps.ts`、`protocol.ts` 三处，gps.ts 缺 `.avif` | 同一类文件在不同功能里行为不同 |
| P5 | 渲染层直接操作 IPC 细节 | `pages/GpsFixer/index.tsx` 绕过 store 直接 invoke | 状态散落在组件里，逻辑难复用 |
| P6 | 无错误契约 | 主进程 throw 后经 IPC 序列化，渲染层 `instanceof Error` 判断失效 | 错误信息丢失、无法按类型分类处理 |
| P7 | 无入参校验 | `gps:copyInPlace(targetPath, ...)` 接受任意路径与数值 | 越权写文件风险；参数错误难排查 |
| P8 | 主进程入口越权 | `main.ts` 承担"注册所有东西"的职责 | 每加一个功能都要改 main.ts，耦合加深 |
| P9 | schema 无版本 | `db.exec(SCHEMA_SQL)` 直接执行 | 未来加字段/表没有迁移路径 |
| P10 | 无测试 | 全仓 0 测试 | 重构与开发没有安全网，回归靠手点 |

P9 / P10 是本次规划顺带纳入的基础设施项，与重构一起做，成本很低。

## 3. 目标架构

### 3.1 分层总览

```
┌──────────────────────────────────────────────────────────────┐
│ 渲染进程（React）                                              │
│  pages → store → api/client.ts（类型化客户端）                  │
└───────────────────────────┬──────────────────────────────────┘
                            │ PhotomateApi（共享契约，类型安全）
┌───────────────────────────▼──────────────────────────────────┐
│ preload.ts（类型化桥，只做转发，无业务）                         │
└───────────────────────────┬──────────────────────────────────┘
                            │ IPC（通道名同样来自共享契约）
┌───────────────────────────▼──────────────────────────────────┐
│ 主进程                                                         │
│  ipc/registry.ts（类型化 handle + 入参校验 + 错误信封）           │
│  modules/*（功能模块：service + ipc 适配）                       │
│  repositories/*（数据访问）   infra/*（db / exif / thumbnail / …）│
└──────────────────────────────────────────────────────────────┘
```

核心思想（依赖方向）：

```
shared（纯契约：类型 / 常量 / 错误定义，零依赖）
   ▲                ▲
   │                │
渲染层（消费方）      主进程（实现方：各模块实现 shared 中声明的接口）
```

- `shared/` 只放类型与纯常量，主进程和渲染进程都 import 它；
- 接口在 `shared/` 声明，主进程各模块实现接口，preload 与渲染层只依赖接口；
- 业务逻辑模块内部**不直接 import electron 的 IPC / dialog / fs**，通过构造注入拿到 db、对话框、日志等能力，方便测试与替换。

### 3.2 目标目录结构

```
PhotoMate/
├── shared/                          # 跨进程共享契约（纯 TS，无运行时依赖）
│   ├── constants.ts                 # IMAGE_EXTS / THUMB_SIZE / 通道名常量
│   ├── errors.ts                    # AppError 错误契约
│   └── contracts/
│       ├── domain.ts                # Photo / ScanSummary / GpsPhoto / …
│       ├── api.ts                   # PhotomateApi（渲染层看到的完整接口）
│       └── ipc.ts                   # IpcHandlerMap（主进程通道映射）
│
├── electron/
│   ├── main.ts                      # 入口：窗口 + bootstrap()，无业务
│   ├── preload.ts                   # 按 PhotomateApi 实现类型化桥
│   ├── protocol.ts                  # photomate://（保持不变）
│   ├── app/
│   │   ├── context.ts               # ModuleContext（services / ipc / db / dialogs）
│   │   └── bootstrap.ts             # 组装 Context，注册全部模块
│   ├── ipc/
│   │   └── registry.ts              # 类型化 handle() + 错误信封 + 入参校验
│   ├── repositories/
│   │   ├── photo.repository.ts      # photos 表全部 SQL
│   │   └── album.repository.ts      # （未来）albums / album_photos
│   ├── infra/
│   │   ├── db.ts                    # SQLite 连接 + WAL
│   │   ├── migrations.ts            # schema 版本管理（新增）
│   │   ├── dialogs.service.ts       # 目录 / 保存对话框封装
│   │   ├── exif.service.ts          # EXIF 读取统一封装（exifr / exiftool）
│   │   ├── thumbnail.service.ts     # sharp 缩略图
│   │   └── file-discovery.ts        # walkDir（所有模块共用）
│   └── modules/
│       ├── index.ts                 # 模块注册表（新增功能只改这里）
│       ├── library/
│       │   ├── service.ts           # 图库业务编排
│       │   ├── ipc.ts               # 薄适配：校验 → service → 返回
│       │   └── index.ts             # 模块对象（name + register）
│       └── gps/
│           ├── service.ts
│           ├── ipc.ts
│           └── index.ts
│
└── src/renderer/
    ├── api/client.ts                # PhotomateApi 的类型化薄封装
    ├── store/library.ts             # 改调 client
    ├── store/gps.ts                 # （新增）GPS 状态收拢
    └── pages/...
```

### 3.3 关键设计决策

| 决策 | 选择 | 理由 |
|------|------|------|
| 契约放哪 | 顶层 `shared/`，node / web 两个 tsconfig 都 include | 主进程、渲染进程构建互不干扰，纯类型零开销 |
| 谁定义接口 | shared 声明接口，主进程模块实现 | 单一事实来源，两端编译期校验 |
| 渲染层怎么拿 API | preload 暴露命名空间对象，如 `window.photomate.library.scan()` | 自动补全 + 类型安全，消灭字符串通道 |
| 业务代码依赖什么 | 构造函数 / 参数注入（db、dialog、日志） | 可单测、可替换实现 |
| 错误怎么传 | 统一 `AppError` 信封（code / message / details） | IPC 序列化友好，渲染层可分类处理 |
| 新功能怎么加 | 模块模板 + 注册表加一行 | 不碰既有模块代码 |

## 4. 接口契约设计（核心）

> 以下为规划签名，实施时以最终代码为准。这一章相当于把重构约六成的工作量（设计定稿）先落下来。

### 4.1 领域类型 `shared/contracts/domain.ts`

```ts
export interface Photo {
  id: string
  path: string
  filename: string
  width: number | null
  height: number | null
  size: number
  takenAt: string | null          // EXIF 拍摄时间（ISO 字符串）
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
  diff: number                    // 与目标拍摄时间的毫秒差
}

export interface GpsScanResult {
  folder: string
  noGps: GpsPhoto[]
  withGps: GpsPhoto[]
}

export interface GpsWriteResult {
  ok: boolean
  destPath?: string               // copyToTemp 时返回
  outDir?: string
}
```

### 4.2 渲染层 API `shared/contracts/api.ts`

```ts
import type {
  Photo, ScanSummary, ProgressPayload,
  GpsScanResult, GpsPhoto, GpsSuggestion, GpsWriteResult
} from './domain'

export interface LibraryContract {
  scan(): Promise<ScanSummary | null>          // 弹出目录选择；取消返回 null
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
  // 未来：'thumbnail:progress' / 'export:progress' 同样在此登记
}

export interface PhotomateApi {
  library: LibraryContract
  gps: GpsContract
  on<E extends keyof PhotomateEvents>(event: E, cb: PhotomateEvents[E]): () => void  // 返回取消订阅函数
}
```

说明：`on` 返回取消订阅函数，替代现在"手动 `off`"的方式，避免组件卸载后事件泄漏。

### 4.3 主进程通道映射 `shared/contracts/ipc.ts`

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

`IpcHandlerMap` 是主进程 `ipc/registry.ts` 的唯一事实来源：

```ts
// electron/ipc/registry.ts（规划）
type Channel = keyof IpcHandlerMap

export class IpcRegistrar {
  handle<K extends Channel>(
    channel: K,
    handler: (req: IpcHandlerMap[K]['req']) => Promise<IpcHandlerMap[K]['res']>
  ): void
}
// handle() 内部统一：try/catch → AppError 信封 + 入参守卫（阶段 F 完善）
```

preload 按 `PhotomateApi` 实现，两端都对着契约编译：通道名、参数、返回值任何一处改错，都会立刻在 `pnpm typecheck` 报错。

### 4.4 服务接口（主进程模块）

```ts
// electron/modules/library/service.ts（规划）
export interface LibraryService {
  scanFolder(folder: string, onProgress?: (p: ProgressPayload) => void): Promise<ScanSummary>
  listPhotos(): Promise<Photo[]>
}

// electron/modules/gps/service.ts（规划）
export interface GpsService {
  scanFolder(folder: string): Promise<GpsScanResult>
  suggest(target: GpsPhoto, donors: GpsPhoto[]): GpsSuggestion[]
  copyInPlace(targetPath: string, lat: number, lon: number): Promise<void>
  copyToTemp(targetPath: string, lat: number, lon: number, destDir?: string): Promise<GpsWriteResult>
}
```

服务通过构造函数注入依赖，内部不直接 `import ipcMain / dialog / fs`：

```ts
// 规划示例：构造注入
class LibraryServiceImpl implements LibraryService {
  constructor(
    private readonly photos: PhotoRepository,
    private readonly exif: ExifService,
    private readonly thumbnails: ThumbnailService,
    private readonly discovery: FileDiscovery
  ) {}
}
```

### 4.5 仓储接口

```ts
// electron/repositories/photo.repository.ts（规划）
export interface PhotoRow { /* 对应表字段，含 is_deleted / file_mtime 等内部字段 */ }

export interface PhotoRepository {
  findByPath(path: string): PhotoRow | undefined
  upsert(rows: PhotoRow[]): { added: number; updated: number }
  listActive(): PhotoRow[]
}
```

### 4.6 模块注册表

```ts
// electron/modules/index.ts（规划）
export const modules: PhotoMateModule[] = [
  libraryModule,   // { name: 'library', register(ctx) { ... } }
  gpsModule
  // 新功能：editorModule / albumsModule / exportModule 在此追加
]
```

`main.ts` 最终形态：

```ts
app.whenReady().then(() => {
  createWindow()
  bootstrap(modules)   // 组装 db / services / ipc / dialogs 并注册所有模块
})
```

## 5. 分步重构计划

总原则：

- **先契约、后实现**：任何改动先在 `shared/` 落契约，再改实现；
- **行为不变**：重构期间不引入新功能，每阶段结束跑 `pnpm typecheck` 并手动验证现有功能；
- **小步提交**：每阶段一个 commit，可单独回滚；
- 工作量为单人专注开发的粗略估算。

### 阶段 A — 共享契约层（约 1–2 天）

目标：建立 `shared/`，收敛所有重复类型与常量，代码行为零变化。

| 步骤 | 具体工作 |
|------|---------|
| A1 | 新建 `shared/contracts/domain.ts`、`shared/constants.ts`、`shared/errors.ts`，内容见第 4 章 |
| A2 | `tsconfig.node.json` / `tsconfig.web.json` 的 include 增加 `shared/**/*`；渲染层 `electron.vite.config.ts` 增加 `@shared` alias（可选） |
| A3 | 删除 `store/library.ts`、`electron/library/scan.ts`、`pages/GpsFixer` 中的重复 `Photo` / `ScanSummary` / `PhotoInfo` 定义，改为从 shared 导入 |
| A4 | 三处 `IMAGE_EXTS` 合并到 `shared/constants.ts`（取 scan.ts 与 protocol.ts 的并集，补齐 gps.ts 缺失的 `.avif`），各文件改为 import |

**验收**：`pnpm typecheck` 通过；`rg "interface Photo"` 只命中 shared；图库 / GPS / 设置三个页面手动验证与重构前表现一致。

### 阶段 B — 数据访问层 + 图库服务（约 2–3 天）

目标：把 `scan.ts` 拆成 仓储 + 基础设施服务 + 图库编排服务。

| 步骤 | 具体工作 |
|------|---------|
| B1 | `electron/repositories/photo.repository.ts`：从 `scan.ts` 抽出 `findByPath` / `upsert` / `listActive` 三个 SQL 方法（逻辑照搬，行为不变） |
| B2 | `electron/infra/exif.service.ts`：封装 `readTakenAt`（exifr） |
| B3 | `electron/infra/thumbnail.service.ts`：封装 `makeThumbnail` / `thumbKey`（sharp） |
| B4 | `electron/infra/file-discovery.ts`：抽出 `walkDir`（library 与 gps 共用） |
| B5 | `electron/modules/library/service.ts`：`scanFolder` 编排（walk → 变更判断 → 并行 EXIF / 缩略图 / 元数据 → 批量 upsert → onProgress）；`listPhotos` 委托仓储 |
| B6 | `electron/ipc/library.ts` 瘦身：目录选择交给 `infra/dialogs.service.ts`，处理器只做"校验 → 调 service → 返回"；`library:progress` 事件保持兼容 |
| B7 | 顺带把 `db.ts` 整理为 `infra/db.ts`，为版本迁移做准备（不动 schema） |

**验收**：扫描同一文件夹，进度条、added / updated 统计、图库列表与重构前完全一致；`electron/library/scan.ts` 删除；`pnpm typecheck` 通过。

### 阶段 C — GPS 模块化（约 1–2 天）

目标：把 `ipc/gps.ts` 里的全部业务逻辑抽到 `modules/gps/service.ts`，`gps.ts` 只剩薄适配。

| 步骤 | 具体工作 |
|------|---------|
| C1 | `modules/gps/service.ts`：`scanFolder`（复用 file-discovery + exif 服务）、`suggest`（纯函数，最易单测）、`copyInPlace` / `copyToTemp`（exiftool 写入封装） |
| C2 | `infra/dialogs.service.ts` 提供 `pickFolder()`，`gps:scan` 与 `library:scan` 共用 |
| C3 | `modules/gps/ipc.ts`：入参校验（路径必须存在；lat / lon 必须是合法数值且范围正确）→ service → 返回 |
| C4 | `pages/GpsFixer/index.tsx` 的类型全部改为 shared 类型（仅统一类型来源，行为不变） |

**验收**：GPS 页四种操作（扫描 / 建议 / 写入副本 / 原地写入）手动验证通过；`rg "exiftool|walkDir|dialog" electron/modules/gps/ipc.ts` 无命中；`suggest` 可直接作为纯函数单测。

### 阶段 D — 类型化 IPC 桥（约 2–3 天）

目标：两端通过 `IpcHandlerMap` / `PhotomateApi` 契约通信，消灭渲染层所有魔数字符串。**这是本次重构收益最大的一步。**

| 步骤 | 具体工作 |
|------|---------|
| D1 | 新建 `shared/contracts/ipc.ts`（见 4.3）与 `shared/contracts/api.ts`（见 4.2） |
| D2 | `electron/ipc/registry.ts`：实现 `IpcRegistrar.handle()`，内部统一 try/catch 转 `AppError` 信封（错误码见 4.4 补充表） |
| D3 | `electron/preload.ts`：按 `PhotomateApi` 重写为命名空间对象；**过渡期**先保留旧 `invoke/on/off`，新 `on` 返回取消订阅函数 |
| D4 | `src/renderer/env.d.ts`：`window.photomate: PhotomateApi`（替换现在的通用签名） |
| D5 | `src/renderer/api/client.ts`：类型化薄封装（把事件订阅收敛到 store 侧）；`store/library.ts` 改调 `client.library.*` |
| D6 | 新增 `store/gps.ts` 收拢 GPS 状态；`pages/GpsFixer/index.tsx` 改为使用 store（不再直接 invoke） |
| D7 | 全仓 `rg "invoke\\('"` 清零后，删除 preload 过渡期保留的旧 `invoke` |

**验收**：渲染层 0 处 `window.photomate.invoke('...')` 字符串；改动一个通道名立即编译报错；主进程抛错时渲染层收到 `{ code, message }` 结构化错误；取消目录选择、错误路径等边界场景手动验证。

### 阶段 E — 模块注册表与生命周期（约 1 天）

目标：`main.ts` 不再负责"注册所有东西"，新模块只改 `modules/index.ts` 一行。

| 步骤 | 具体工作 |
|------|---------|
| E1 | `electron/app/context.ts`：定义 `ModuleContext`（services 容器、IpcRegistrar、db、dialogs） |
| E2 | 每个模块补 `index.ts`：`export const libraryModule: PhotoMateModule = { name: 'library', register(ctx) { ... } }` |
| E3 | `electron/modules/index.ts` 导出模块数组；`app/bootstrap.ts` 组装 Context 并按序注册 |
| E4 | `main.ts` 瘦身：只创建窗口 + `bootstrap(modules)` |

**验收**：`rg "ipcMain.handle" electron/main.ts` 无命中；应用启动、四个页面功能正常。

### 阶段 F — 测试与加固（约 2–4 天，强烈建议）

目标：给重构套上安全网，并解决 P6 / P7 / P9 / P10。

| 步骤 | 具体工作 |
|------|---------|
| F1 | 引入 vitest（devDependency），`package.json` 增加 `"test": "vitest run"` |
| F2 | 纯函数单测：`gps.suggest` 排序与 top5、`thumbKey`、日期分组、`upsert` 的 added / updated 判定、`toAppError` 序列化 |
| F3 | 契约完备性测试：启动时遍历 `IpcHandlerMap`，断言每个通道都有 handler 注册（模块注册表自检） |
| F4 | IPC 入参守卫：registry 为带外部输入的通道（如 `gps:copyInPlace` / `copyToTemp`）加运行时校验（手写守卫即可，暂不引入 zod） |
| F5 | `infra/migrations.ts`：引入 `schema_version` 表与按版本执行迁移的机制，把现有 `SCHEMA_SQL` 作为 v1 |
| F6 | CI（`.github/workflows`）增加 `pnpm test` 步骤 |

**验收**：`pnpm test` 全绿；契约自检能拦住"定义了通道但忘记注册"；未来加字段走迁移而非直接改 `SCHEMA_SQL`。

**阶段汇总**：A–F 合计约 9–15 个工作日；阶段 D 是核心收益点，阶段 F 是长期安全网，两者都可独立交付。

## 6. 未来功能开发规划

新架构下每个功能 = 一个模块，套路一致（见第 7 章模板）。以下把既有 roadmap 映射成模块级计划。

### 6.1 v0.3 图片编辑器（下一里程碑）

依赖：shared 契约、`thumbnail.service`、`exif.service`。

模块结构：

```
electron/modules/editor/
├── service.ts        # sharp 处理：crop / rotate / 亮度 / 对比度 / 饱和度 / 色温 + 非破坏性另存
├── ipc.ts            # EditorContract 适配
└── index.ts
src/renderer/pages/Editor/          # fabric.js 画布（渲染层）
src/renderer/store/editor.ts
shared/contracts/editor.ts          # EditorContract
```

契约草案：

```ts
export interface EditorContract {
  getImageInfo(path: string): Promise<ImageInfo>
  apply(photoId: string, ops: EditOperation[]): Promise<string>   // 生成预览 / 临时文件
  saveAs(photoId: string, ops: EditOperation[], destDir?: string): Promise<{ path: string }>
}

export type EditOperation =
  | { type: 'crop'; x: number; y: number; width: number; height: number }
  | { type: 'rotate'; degrees: number }
  | { type: 'adjust'; brightness?: number; contrast?: number; saturation?: number; temperature?: number }
  | { type: 'filter'; preset: string }
```

实施步骤：

1. `shared/contracts/editor.ts` 定稿并通过类型检查；
2. `modules/editor/service.ts`：把 `EditOperation` 翻译成 sharp 管道（纯函数可单测），先实现 crop / rotate / adjust；
3. 非破坏性保存：`saveAs` 只写新文件（临时目录 → 用户选择目录），绝不覆盖原图；
4. 渲染层 fabric.js 画布 + 操作历史栈（撤销 / 重做）；
5. 滤镜预设（sharp 组合）与预览；
6. 补 i18n 文案（同时完成 TASKS 里编辑器翻译待办）。

**验收**：裁剪 / 旋转 / 基础调色后可另存为新文件；原图 hash 不变；撤销 / 重做可用。

### 6.2 v0.4 相册 / 标签 / 评分 / 搜索

依赖：`photo.repository`（已存在）、migrations（阶段 F 引入）。

模块结构：

```
electron/repositories/album.repository.ts   # albums / album_photos
electron/repositories/tag.repository.ts     # tags
electron/modules/albums/{service,ipc,index}.ts
electron/modules/search/{service,ipc,index}.ts
shared/contracts/albums.ts  shared/contracts/search.ts
```

契约草案：

```ts
export interface AlbumContract {
  create(name: string): Promise<Album>
  rename(id: string, name: string): Promise<Album>
  delete(id: string): Promise<void>                 // 只删相册关系，不删照片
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

实施步骤：

1. migrations v2：为 `album_photos` / `tags` 补索引与必要的约束；评分 / 标签在现有字段上开发；
2. 仓储 + 服务 + IPC + store（按模块模板）；
3. 搜索先做单字段（文件名），再组合查询；UI 复用现有日期分组渲染；
4. 软删除：`is_deleted` 已有字段，删除 = 标记 + 提供移入系统回收站的按钮（本阶段收尾）。

**验收**：建相册、拖入照片、评分、打标签、按标签 / 文件名 / 日期搜索均可用；删除照片只软删，不物理删除。

### 6.3 v0.5 导出与分享

依赖：`thumbnail.service`（转码能力复用）、`editor.service`（导出的可能是编辑结果）。

```
electron/modules/export/{service,ipc,index}.ts
shared/contracts/export.ts
shared/contracts/events：'export:progress'
```

契约草案：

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

实施步骤：

1. `export.service`：sharp 转码管道（格式 / 质量 / 尺寸），复用 editor 的输出；
2. 水印：文本先渲染成 PNG，再通过 sharp composite 合成；
3. 批量导出 + `export:progress` 事件（走既有事件机制）；
4. 剪贴板复制（Electron clipboard / nativeImage）；
5. 导出历史（可选：新增 exports 表，作为 v2 迁移）。

**验收**：单张 / 批量导出格式、质量可控；支持水印；复制到剪贴板可直接粘贴到社交应用。

### 6.4 v1.0 性能与打磨

| 项 | 方案 | 所在层 |
|----|------|--------|
| 大图库流畅 | 虚拟滚动（10k+ 照片） | 渲染层 Library 页 |
| 缩略图不卡扫描 | 后台缩略图队列：`thumbnail.service` 加队列 + `thumbnail:progress` 事件，扫描先入库后异步出图 | infra |
| 增量扫描 | 基于现有 file_mtime / size，升级为只扫新增 / 变更目录 | modules/library |
| 冷启动优化 | DB 懒加载（首次访问才打开）+ 预编译 SQL 语句缓存 | infra/db |
| 快捷键 | 全局键盘导航（方向键 / E 编辑 / Delete 软删） | 渲染层 hooks |
| 深色模式 | 主题 token 化（CSS variables） | 渲染层 |
| 自动更新 | electron-updater + GitHub Releases | app 层 |

### 6.5 发布与工程化（贯穿）

- 完成 macOS 签名 / 公证、Windows 签名（已有 secrets 接线，补证书即可）；
- CI 增加 `pnpm test`、`pnpm lint`（lint 脚本已存在，尚未接入 CI）；
- 版本策略：语义化版本 + CHANGELOG；建议重构 A–F 作为 v0.2.1 内部里程碑，在 v0.3 功能开发前完成。

## 7. 新增功能开发流程模板（Checklist）

以后每加一个功能，按此清单走，保证模块独立性不被破坏：

```text
□ 1. shared/contracts/<feature>.ts 定义契约（类型 + 通道 + 事件）
□ 2. electron/modules/<feature>/service.ts 实现业务逻辑（只依赖注入的 infra / repositories，不 import electron API）
□ 3. electron/modules/<feature>/ipc.ts 薄适配：入参校验 → service → 返回
□ 4. electron/modules/<feature>/index.ts 导出模块对象
□ 5. electron/modules/index.ts 注册一行
□ 6. preload 暴露（按 PhotomateApi 增加命名空间；未来可契约自动生成）
□ 7. 渲染层 store/<feature>.ts 使用 api/client
□ 8. i18n 两个语言文件补文案
□ 9. 纯逻辑单测 + 契约自检通过
□ 10. 更新 README / DEVELOPMENT / TASKS
```

**模块独立性红线（Code Review 必查）**：

- 模块内不得直接出现 `ipcMain` / `ipcRenderer` / `dialog` 调用（应通过注入的 IpcRegistrar / DialogService）；
- shared 不得 import electron、react 或 node 内置模块（保持纯类型 / 常量）；
- 仓储只放 SQL，服务只放编排，IPC 只放传输。

## 8. 迁移策略与风险

### 8.1 迁移策略

- 按阶段 A → F 顺序推进，每阶段结束都可运行、可提交、可回滚；
- 阶段 D 是唯一"一次性切换"风险点（preload 大改），已设计过渡方案：新旧 API 并存，页面逐个迁移，最后删旧；
- 重构期间不开新功能分支，避免"重构 + 新功能"叠加导致问题难排查。

### 8.2 风险与对策

| 风险 | 概率 | 对策 |
|------|------|------|
| preload 改动导致渲染层全部页面异常 | 中 | 过渡期双 API 并存；每迁移一个页面即验证 |
| 扫描拆分后 added / updated 统计不一致 | 低 | 拆分只搬运代码不重写算法；用同一文件夹扫描前后对比 |
| exiftool / sharp 封装后行为变化 | 低 | 封装保持原参数；单测覆盖 `thumbKey` 与 `readTakenAt` |
| 迁移机制引入后老库不兼容 | 低 | migrations v1 直接应用现有 `SCHEMA_SQL`，等价于当前行为 |
| 重构周期拖长 | 中 | 每阶段独立交付，阶段 D 之后即可享受收益；F 可延后但建议做 |

## 9. 完成定义（Definition of Done）

整个重构（A–F）完成后应满足：

- [ ] 渲染层 0 处通道魔数字符串，全部走 `PhotomateApi`
- [ ] `rg "interface Photo|IMAGE_EXTS"` 只在 shared 命中
- [ ] `electron/ipc/gps.ts`、`electron/ipc/library.ts` 不再含业务逻辑（fs / exiftool / sharp / dialog）
- [ ] `main.ts` 无 `ipcMain.handle`
- [ ] 新功能添加 = 新建模块 + 注册表一行，不修改既有模块
- [ ] `pnpm typecheck`、`pnpm test` 全绿
- [ ] 扫描、GPS 四种操作、语言切换与重构前行为一致
- [ ] 文档（本文件 + DEVELOPMENT + TASKS）同步更新
