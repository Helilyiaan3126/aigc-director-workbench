# AIGC 导演总控台 (`aigc-director-workbench`)

[English](./README_EN.md) | **简体中文**

![Visibility: Public](https://img.shields.io/badge/Visibility-Public-1f6feb)
![Built on: infinite-canvas](https://img.shields.io/badge/Built%20on-basketikun%2Finfinite--canvas-0ea5e9)
![Runtime: Node 22.18%2B / React 19](https://img.shields.io/badge/Runtime-Node%2022.18%2B%20%7C%20React%2019-3776ab)
![Isolated Tests: 16 Passed](https://img.shields.io/badge/Isolated%20Tests-16%20Passed-2ea043)
![License: MIT](https://img.shields.io/badge/License-MIT-f97316)

> Built on top of [basketikun/infinite-canvas](https://github.com/basketikun/infinite-canvas) (MIT License, baseline `v0.20.0` / `9cd3dea`). 本仓库严格保留上游 MIT 许可证、原作者署名与前端页面标识。
>
> **一句话定位**：在开源无限画布之上，用最小侵入的隔离扩展层（`bridge/` + `web/src/studio-ext/`）补齐**硬盘级多项目管理、真实磁盘资产库、动态 Profile Schema 视频卡、SHA-256 冻结溯源与分镜看板（Shot Board）**，让本地 AIGC 短片/漫剧制作同时驾驭云端多渠道 API 与本地 MiniMax H3 / ComfyUI 推理引擎。
>
> **为什么要做这个衍生改造**：原版 `infinite-canvas` 的画布编排与云端生图/生视频交互非常出色，但它默认以浏览器 `IndexedDB`（浏览器内置本地数据库）为存储中心，切剧目容易串台、没法直接读写硬盘里的剧组目录，也没有镜头级进度总表与防篡改溯源。本总控台像电影片场的**场记台兼调度室**：剧组素材老老实实躺在硬盘项目文件夹里，画布上每提交一次抽卡就把当时用过的参考图按 `SHA-256` 哈希封箱归档——哪怕以后把角色设定图原位重画，历史候选镜头的「本次输入」照样分毫不差。

---

## 目录导航

- [一、上游能力 vs 我方增量对照](#一上游能力-vs-我方增量对照)
- [二、系统架构与核心机理](#二系统架构与核心机理)
- [三、5 分钟上手（两套启动模式）](#三5-分钟上手两套启动模式)
- [四、环境变量配置说明 (`.env.example`)](#四环境变量配置说明-envexample)
- [五、仓库目录地图与忽略边界](#五仓库目录地图与忽略边界)
- [六、高频接口与命令速查表 (Cookbook)](#六高频接口与命令速查表-cookbook)
- [七、二次开发、AI 助手协作与已知限制](#七二次开发ai-助手协作与已知限制)
- [八、配套文档索引与开源协议](#八配套文档索引与开源协议)

---

## 一、上游能力 vs 我方增量对照

为降低后续同步上游与维护的成本，所有新增代码均隔离在 `bridge/`、`web/src/studio-ext/` 与根目录启停脚本中，对上游页面仅保留最小挂钩点：

| 能力域 | 上游 `infinite-canvas`（完整保留） | 本仓库 `aigc-director-workbench` 新增扩展 | 对应核心源码 |
| :--- | :--- | :--- | :--- |
| **画布与多模态创作** | 无限画布编排、多图/多文/视频/音频节点、云端 OpenAI/Gemini/自定义脚本渠道、提示词库、WebDAV 同步、远程节点插件 SDK | 完整保留全部上游能力，支持本地引擎工作流与云端渠道同台并存 | `web/src/pages/`、`web/src/components/canvas/`、`plugins/canvas/` |
| **多项目磁盘管理** | 浏览器 `IndexedDB` 局部画布项目 | 新增 `/projects` 总览页、顶栏项目切换器、标准剧组脚手架生成，并与 `<AIGC_STUDIO_ROOT>/studio.json` 双向原子同步 | `bridge/src/projects.ts`、`web/src/studio-ext/pages/projects-page.tsx`、`components/project-switcher.tsx` |
| **真实磁盘资产库** | 浏览器本地「我的素材」 | 升级 `/assets` 默认直连当前项目真实目录（`assets/`、`docs/`、`outputs/`），支持 `HTTP Range`（分段断点流式读取）视频拖拽播放、上传写盘、原位替换、删除后引用告警，同时保留「全局公共」Tab | `bridge/src/assets.ts`、`web/src/studio-ext/components/project-assets-view.tsx` |
| **项目级多画布持久化** | 仅存浏览器本地 | 每个项目下可建多张画布并直接落盘为 `<project>/.workbench/canvases/*.json`，彻底避免不同剧目串台和冗余 Base64 膨胀 | `bridge/src/canvases.ts`、`web/src/studio-ext/canvas-persistence.ts` |
| **动态卡面与统一视频卡** | 固定表单的云端视频生成 | 消费引擎下发的 `Profile Schema`（工作流能力清单）动态渲染 0/1/4 图槽或视频槽与合法参数，内置 `17k+5` 帧网格吸附、慢动作禁词提醒、双栏提示词（正文 + 中文对照/导演备注）；`/canvas` 与 `/video` 共用同一份 `Video Card` | `bridge/src/cards.ts`、`bridge/src/engine-client.ts`、`web/src/studio-ext/components/video-card/`、`schema-helpers.ts` |
| **冻结溯源与候选生命周期** | 单次生成记录 | 提交前自动将实参参考图按 `SHA-256` 去重固化到 `.workbench/frozen-blobs/` 生成不可变 `Frozen Run`；同卡支持多候选对比、单定稿「采用（Adopted）」、不删 `.mp4` 可反悔「淘汰（Rejected）」及「基于此版重开」 | `bridge/src/cards.ts`、`video-card/frozen-run-drawer.tsx`、`video-card/candidate-strip.tsx` |
| **分镜看板 & 2K 超分** | 无镜头级总表 | 新增 `/shots` 镜头产物平铺（Shot Board），按 `shot_id`（如 `S01`–`S20`）自然序聚合进度、支持跳转画布节点居中聚焦及一键触发 `RelayVSR` 2K 超分回写 | `web/src/studio-ext/pages/shots-board-page.tsx`、`bridge/src/server.ts` |
| **本地生图与 Agent 协同** | 独立运行的 `canvas-agent/`（MCP 协议驱动画布）与 `canvas-proxy/` | 新增 `/api/engine/image-dispatch` 支持对接本地生图工作流（`engine:` 前缀）；Windows 一键启停脚本联动拉起并校验 Bridge / Web / Canvas Agent / 可选 H3 Engine | `bridge/src/image-dispatch.ts`、`web/src/studio-ext/image-engine.ts`、`start-workbench.ps1` |

---

## 二、系统架构与核心机理

### 1. 三层物理隔离全景图

```mermaid
flowchart LR
    subgraph L1["L1 创作磁盘真源 ($AIGC_STUDIO_ROOT)"]
        SJ["studio.json<br/>(active_project 指针)"]
        PROJ["projects/&lt;project_id&gt;/<br/>assets/ · docs/ · outputs/"]
        WB[".workbench/<br/>canvases/ · cards/ · frozen-blobs/"]
    end

    subgraph L2["L2 导演总控台 (本仓库)"]
        WEB["Workbench Web SPA<br/>Vite + React 19 (:17372)<br/>/projects · /canvas · /shots · /assets"]
        BR["Studio Bridge<br/>Node 24 原生 TS (:17373)<br/>零外部依赖 HTTP 桥接"]
        CA["Canvas Agent (:17371)<br/>本地 Codex / Claude MCP 服务"]
    end

    subgraph L3["L3 推理执行层 (可选外部依赖)"]
        H3["H3 Engine ($H3_ENGINE_URL / :8199)<br/>Profile Schema + 编译器 + 单卡队列"]
        COMFY["ComfyUI (:8188)<br/>本地 GPU 渲染 / 2K 超分"]
    end

    CLOUD["云端 OpenAI / Gemini 兼容 API<br/>(浏览器前台直连或经 canvas-proxy)"]

    WEB -- "HTTP JSON / Range 流" --> BR
    WEB -- "MCP / SSE 协同" --> CA
    WEB -- "云端生图/生视频直连" --> CLOUD
    BR -- "原子读写 JSON / SHA-256 冻结" --> L1
    BR -- "Profile 读取 / compile->approve->run" --> H3
    H3 -- "串行调度 API Graph" --> COMFY
```

### 2. 四项核心工程机理

首次出现的术语速译：
- **SPA（Single-Page Application，单页应用）**：运行在浏览器里的前端程序，无法直接访问本机文件系统，因此需要本地轻量桥接层。
- **Studio Bridge（工作室桥接服务）**：本仓库 `bridge/` 内置的零依赖 Node TypeScript HTTP 服务（默认 `:17373`），负责在浏览器、磁盘项目目录与本地引擎之间做受控中转，并强制校验路径穿越（Path Traversal）。
- **Profile Schema（工作流能力清单）**：引擎端与 `*.api.json` 成对维护的 JSON 声明，规定了媒体类型（`video`/`image`/`upscale`）、有序输入槽位（`slots`）、合法参数控件（`params`）及前端防呆提示（`hints`）。
- **Frozen Blob（内容寻址冻结素材块）**：按文件字节 `SHA-256` 哈希命名去重落盘的参考图快照。重开历史候选时，Bridge 会校验快照。若副本丢失或损坏，只有原素材仍匹配记录的哈希才能恢复，否则 Bridge 会指出需要找回的参考槽位。
- **MCP（Model Context Protocol，模型上下文协议）**：`canvas-agent/` 暴露给 Codex / Claude Code 的工具协议，让外部 AI 编程助手可以读写画布节点。

四条关键设计约束（完整决策记录见 `docs/adr/`）：
1. **无 UI 审批门禁 vs 引擎硬门禁并存（ADR-0001）**：人工在画布或 `/video` 点「生成 / 重开」时，Studio Bridge 自动串行调用 `POST /api/compile` → `POST /api/batches/:id/approve` → `POST /api/batches/:id/run` 实现即时直发；而 H3 Engine 本身仍保留未批准 `/run` 返回 `409` 的门禁给无人值守 CLI / Agent 流程使用。
2. **统一卡壳 + Schema 驱动（ADR-0003）**：前端不写死具体 ComfyUI 节点编号。只要引擎新增一套 `*.api.json` + `profile.json` 并刷新 `/api/engine/profiles/reload`，工作台无需改一行前端代码即可自动渲染精确参考槽位与校验规则（例如 MiniMax H3 的 `17k+5` 帧网格吸附：`frames = 17 * k + 5`，`k ∈ [2, 21]`；启用速度滑杆时实时拦截“慢动作 / slow-motion”违禁词）。
3. **每项目自包含 + 乐观锁写盘（ADR-0004）**：每个剧目的画布、视频卡、候选与冻结素材全部落在 `<project>/.workbench/` 下，写入采用「临时文件 → 原子 `rename`」+ `expectedRevision` 乐观锁防并发覆盖；整夹拷贝即可归档迁移，无全局数据库锁问题。
4. **严格职责分层表**：

| 环节 | 确定性代码负责（`bridge/` + `studio-ext/`） | 导演人工 / 外部 AI 助手负责 |
| :--- | :--- | :--- |
| **项目与文件安全** | 校验项目 ID 合法性、拦截 `../` 路径穿越、原子写盘、统计资产被哪些卡片引用。 | 组织分镜脚本、决定角色/场景参考图替换与归档。 |
| **参数与输入校验** | 按 Profile Schema 渲染合法槽位、执行 `17k+5` 帧吸附、拦截慢动作禁词、计算 `SHA-256` 冻结快照。 | 撰写双栏提示词（正文 + 中文对照备注）、选定机位与模型渠道。 |
| **生成与定稿裁决** | 透传真实引擎步数与失败日志、保证每卡至多 1 个 Adopted 定稿、淘汰不删盘面 `.mp4`。 | 观看同卡多候选实拍结果，执行采用、淘汰、基于某版重开或发起 2K 超分。 |

---

## 三、5 分钟上手（两套启动模式）

> **前置环境**：`Node.js >= 22.18`（推荐 `Node 24+`，内置 TypeScript 原生运行，Studio Bridge **无需安装任何 `node_modules`**）；前端构建推荐使用 `bun` 或 `npm`；离线安全体检脚本需要 `Python 3.10+`。

### 模式 A：仅启动上游纯前端无限画布（无需本地引擎，直连云端 API）

适合只想体验无限画布、云端 OpenAI/Gemini 生图与生视频、提示词库与本地代理的用户：

```bash
# 1. 克隆仓库
git clone https://github.com/Helilyiaan3126/aigc-director-workbench.git
cd aigc-director-workbench

# 2. 安装前端依赖并启动开发服务器（bun 或 npm 任选其一）
cd web
bun install && bun run dev
# 或使用 npm：
# npm install && npm run dev
```

也可直接通过 Docker 本地构建纯静态前端镜像（默认监听 `http://localhost:3000`）：

```bash
docker compose -f docker-compose.local.yml up -d --build
```

打开页面后，点击右上角设置填入你的 OpenAI / Gemini 兼容 `Base URL` 与 `API Key`（仅保存在浏览器本地，不会上传到任何第三方后端）。

### 模式 B：完整本地导演总控台（Frontend + Studio Bridge + 可选 H3 Engine / Canvas Agent）

适合需要管理硬盘多项目、真实资产目录、多画布落盘、分镜看板与本地 H3 引擎联调的用户：

```powershell
# 1. 克隆仓库并准备本地环境变量（按需修改 .env，切勿提交）
git clone https://github.com/Helilyiaan3126/aigc-director-workbench.git
cd aigc-director-workbench
Copy-Item .env.example .env

# 2. 零依赖运行全部 16 项核心隔离单测 + 仓库卫生体检（无需安装前端依赖即可先验真）
node --test bridge/tests/bridge.test.ts bridge/tests/e2e-journey.test.ts
node --test web/tests/studio-ext/agent-defaults.test.ts web/tests/studio-ext/schema-and-cards.test.ts
pwsh -NoProfile -ExecutionPolicy Bypass -File scripts/health-check.ps1 -Offline

# 3. 安装前端依赖（首次运行）
cd web && npm install && cd ..

# 4. 配置目标项目目录并一键启动（Windows；未配置 H3 Engine 时自动跳过，不阻塞画布与云端渠道）
$env:AIGC_STUDIO_ROOT = ".\demo_studio"
$env:H3_ENGINE_URL = "http://127.0.0.1:8199"
pwsh -NoProfile -ExecutionPolicy Bypass -File .\start-workbench.ps1 -SkipAgent

# 浏览器将自动打开 http://127.0.0.1:17372/projects
# 使用完毕后仅停止总控台进程（不关闭用户浏览器与外部 ComfyUI）：
pwsh -NoProfile -ExecutionPolicy Bypass -File .\stop-workbench.ps1
```

> **非 Windows（macOS / Linux）双终端启动方式**：
> - 终端 1（启动 Studio Bridge）：`AIGC_STUDIO_ROOT=./demo_studio WORKBENCH_BRIDGE_PORT=17373 node bridge/src/index.ts`
> - 终端 2（启动前端）：`cd web && VITE_STUDIO_BRIDGE_URL=http://127.0.0.1:17373 npm run dev -- --host 127.0.0.1 --port 17372`

---

## 四、环境变量配置说明 (`.env.example`)

所有本机路径与端口均通过环境变量注入，零硬编码。完整模板见 [`.env.example`](./.env.example)：

| 环境变量 | 默认值 | 作用说明 |
| :--- | :--- | :--- |
| `AIGC_STUDIO_ROOT` | `./demo_studio` | L1 创作项目根目录（向下兼容旧变量 `STUDIO_ROOT`），存放 `studio.json` 与 `projects/<id>/` |
| `WORKBENCH_WEB_PORT` | `17372` | 前端 Vite 开发服务器监听端口 |
| `WORKBENCH_BRIDGE_PORT` | `17373` | Studio Bridge 本地监听端口（向下兼容 `STUDIO_BRIDGE_PORT`） |
| `STUDIO_BRIDGE_HOST` | `127.0.0.1` | Studio Bridge 绑定网卡地址（强烈建议保持回环 `127.0.0.1`） |
| `VITE_STUDIO_BRIDGE_URL` | `http://127.0.0.1:17373` | 前端请求 Studio Bridge 的基地址 |
| `H3_ENGINE_URL` | `http://127.0.0.1:8199` | 可选 L3 无状态视频/图像推理引擎地址；离线时仅灰显本地工作流，不阻塞其他功能 |
| `H3_ENGINE_DIR` | 空 | 可选：本地 H3 Engine 源码目录，仅在希望 `start-workbench.ps1` 自动联动拉起时填写 |
| `H3_ENGINE_PYTHON` | 空 | 可选：运行 H3 Engine 的 Python 可执行文件路径 |
| `WORKBENCH_AGENT_PORT` | `17371` | 可选：本地 `canvas-agent` HTTP/MCP 监听端口 |
| `CANVAS_AGENT_DEFAULT_MODEL` | `gpt-6.2-astra` | 可选：Canvas Agent 默认推理模型标识 |
| `CANVAS_AGENT_DEFAULT_EFFORT` | `medium` | 可选：Canvas Agent 默认思考强度（`low` / `medium` / `high`） |

---

## 五、仓库目录地图与忽略边界

```text
aigc-director-workbench/
├── README.md / README_EN.md         # 中英文双语主文档
├── LICENSE                          # MIT 协议（保留 basketikun 原版权 + 我方衍生声明）
├── AGENTS.md / CONTRIBUTING.md      # AI 编程助手契约与团队贡献指南
├── CHANGELOG.md / GLOSSARY.md       # 版本演进日志与领域统一词汇表
├── SECURITY.md / VERSION            # 安全披露策略与上游基线版本号
├── .env.example / t3.example.json   # 环境变量占位模板与 T3 Code 快捷脚本模板
├── start-workbench.ps1              # Windows 一键启动器（含端口身份校验防误杀）
├── stop-workbench.ps1               # Windows 优雅停止脚本（仅回收本台拉起的 PID）
├── 启动总控台.bat                    # Windows 双击快捷入口
├── Dockerfile / docker-compose*.yml # 上游纯前端容器化部署文件
│
├── bridge/                          # 【新增核心】零依赖本地 Studio Bridge (:17373)
│   ├── src/index.ts                 #   进程入口与环境变量解析
│   ├── src/server.ts                #   HTTP 路由、CORS 与统一错误处理
│   ├── src/projects.ts              #   项目发现、脚手架创建、studio.json 双向同步
│   ├── src/assets.ts                #   目录扫描、Range 流式播放、上传/原位替换/删除
│   ├── src/canvases.ts              #   项目级多画布原子 JSON 读写
│   ├── src/cards.ts                 #   Video Card、SHA-256 冻结溯源、候选状态机与 Shot Board
│   ├── src/engine-client.ts         #   H3 Engine 客户端（Profile 归一 + compile->approve->run）
│   ├── src/image-dispatch.ts        #   本地生图工作流转发与项目/缓存落盘
│   └── tests/                       #   7 项契约与全链路 E2E 隔离测试（node:test）
│
├── web/                             # 【上游前端 + 隔离扩展】Vite + React 19 + Ant Design
│   ├── src/studio-ext/              #   【新增隔离层】项目管理、磁盘资产、动态视频卡、分镜看板
│   ├── tests/studio-ext/            #   9 项 Schema / 帧网格 / 防呆 / Agent 预设单测
│   └── src/{pages,components,...}/  #   上游无限画布核心源码（最小侵入挂钩）
│
├── canvas-agent/                    # 【上游保留】本地 Codex / Claude MCP 画布协同服务
├── canvas-proxy/                    # 【上游保留】本地 HTTP/SSE 转发代理工具
├── plugins/                         # 【上游保留】远程节点插件 SDK、示例插件与 Codex 插件
├── docs/                            # 【架构文档 + 上游文档站】HANDOFF.md、4 份 ADR、Spec 与文档站
├── assets/                          # 【上游保留】轻量化图标与文档静态资源
└── scripts/
    ├── health-check.ps1             # 全链路环境体检、活服务探测与隔离单测入口
    └── check_hygiene.py             # 零依赖便携安全扫描（防秘钥/硬编码路径/超大文件）
```

> **Git 严禁入库的本地运行期文件（已写入 `.gitignore`）**：`.env`、`.env.*`（除 `.env.example`）、`node_modules/`、`**/dist/`、`.workbench-runtime.json`、`.workbench-logs/`、`demo_studio/`、`data/`、`t3.json`、`*.db`、`*.sqlite*`、`*.key`、`*.pem`、`*cookie*`、`*.log`。

---

## 六、高频接口与命令速查表 (Cookbook)

### 1. Studio Bridge 核心 HTTP API（默认 `http://127.0.0.1:17373`）

| 方法与路径 | 用途说明 |
| :--- | :--- |
| `GET /api/health` | 返回服务身份、活跃项目、`studioRoot` 与 H3 Engine 在线健康状态 |
| `GET / POST /api/projects` | 列出所有磁盘项目摘要 / 按标准脚手架创建新项目 |
| `POST /api/projects/active` | 切换当前活跃项目并原子更新 `studio.json` |
| `GET /api/projects/:id/assets` | 扫描 `assets/`、`docs/`、`outputs/` 真实目录树并附引用计数 |
| `GET /api/projects/:id/file?relPath=...` | 安全防穿越流式读取项目文件（支持 `HTTP 206 Range` 视频拖动） |
| `GET / POST / PUT / DELETE /api/projects/:id/canvases[/:cid]` | 项目级多画布 CRUD 与复制 |
| `GET / POST / PUT / DELETE /api/projects/:id/cards[/:cardId]` | 统一视频卡 CRUD（带 `expectedRevision` 乐观锁） |
| `POST /api/projects/:id/cards/:cardId/dispatch` | 冻结参考图 `SHA-256` 并无门禁直发本地引擎或记录云端任务 |
| `POST /api/projects/:id/cards/:cardId/candidates/:candId/{adopt,reject,restore,upscale}` | 同卡候选采用、软淘汰、基于此版恢复、触发 2K 超分 |
| `GET /api/projects/:id/shots` | 聚合项目全部已绑定 `shot_id` 的镜头产物平铺（Shot Board） |
| `GET /api/engine/profiles` · `POST /api/engine/profiles/reload` | 拉取或热重载 H3 Engine 工作流 Profile Schema 清单 |

### 2. 日常运维与校验命令

```powershell
# 一键重启总控台但不自动弹出浏览器、不拉起外部引擎
pwsh -NoProfile -ExecutionPolicy Bypass -File .\start-workbench.ps1 -Restart -NoBrowser -SkipEngine -SkipAgent

# 离线模式运行全套隔离单测 + 仓库脱敏体检（无需安装前端依赖、无需引擎）
pwsh -NoProfile -ExecutionPolicy Bypass -File .\scripts\health-check.ps1 -Offline

# 独立运行仓库脱敏与大文件门禁扫描
python scripts/check_hygiene.py --root .
```

---

## 七、二次开发、AI 助手协作与已知限制

### 1. 提交 PR 前必过门禁

所有贡献（含 AI 编程助手协作提交）在 Push 前必须全部通过以下 3 项检查（详细规范见 [`CONTRIBUTING.md`](./CONTRIBUTING.md) 与 [`AGENTS.md`](./AGENTS.md)）：

```bash
node --test bridge/tests/bridge.test.ts bridge/tests/e2e-journey.test.ts
node --test web/tests/studio-ext/agent-defaults.test.ts web/tests/studio-ext/schema-and-cards.test.ts
python scripts/check_hygiene.py --root .
gitleaks detect --no-git --source . --redact
```

### 2. 安全边界提醒

- **浏览器本地密钥**：云端 API Key 保存在浏览器本地并由前端直连对应接口；请勿安装来源不明的第三方远程画布节点插件（详见 [`SECURITY.md`](./SECURITY.md)）。
- **Studio Bridge 仅限本机回环**：Bridge 具备读写 `$AIGC_STUDIO_ROOT` 文件系统的能力，且无内建多用户鉴权，**严禁将其绑定到 `0.0.0.0` 或直接暴露至公网**。

### 3. 已知边界与后续路线图（Roadmap）

- **H3 Engine 需单独部署**：本仓库只包含 L2 前端与 Studio Bridge 契约客户端，不包含 GPU 权重、ComfyUI 节点包或私有 H3 Engine 推理后端；未接本地引擎时仍可完整使用项目管理、画布与上游云端 API。
- **一键启停脚本主测平台为 Windows**：`start-workbench.ps1` / `stop-workbench.ps1` 面向 Windows PowerShell / `pwsh` 编写；macOS / Linux 开发者请使用上文双终端启动命令。
- **Phase 2 规划**：画布一键分阶段自动摆盘（设定 / 关键帧 / 视频卡分列）、项目级导演备忘（Director Memo）与可复用词包、以及 `canvas-agent` MCP 与磁盘项目卡片的深度对齐。

---

## 八、配套文档索引与开源协议

| 文档 | 说明 |
| :--- | :--- |
| [README_EN.md](./README_EN.md) | 同等技术深度的完整英文文档 |
| [GLOSSARY.md](./GLOSSARY.md) | 领域核心术语真源（Project / Video Card / Frozen Run / Profile Schema 等） |
| [docs/HANDOFF.md](./docs/HANDOFF.md) | 架构交接总入口与 01–08 垂直切片索引 |
| [docs/spec/aigc-workbench-v1.md](./docs/spec/aigc-workbench-v1.md) | 总控台 v1 完整产品与接口规格说明书 |
| [docs/adr/](./docs/adr/) | 4 份核心架构决策记录（ADR-0001 至 ADR-0004） |
| [AGENTS.md](./AGENTS.md) | AI 编程助手协作边界、上游隔离规则与验证红线 |
| [CONTRIBUTING.md](./CONTRIBUTING.md) | 分支规范、提交约定与云端 CI 启用说明 |
| [CHANGELOG.md](./CHANGELOG.md) | 版本演进记录 |

### 开源协议与上游致谢

本项目基于 [MIT License](./LICENSE) 开源：
- 上游基座版权归属：`Copyright (c) 2026 basketikun`（[basketikun/infinite-canvas](https://github.com/basketikun/infinite-canvas)）。
- 导演总控台增量扩展部分（`bridge/`、`web/src/studio-ext/`、启停体检脚本与架构文档）同样以 MIT 协议开源，欢迎遵循上游保留署名要求进行学习、二次开发与商业使用。
