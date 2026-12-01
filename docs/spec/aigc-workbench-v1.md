# AIGC Director Workbench v1 · 衍生导演总控台规格（Spec）

> 状态：`implemented-v1`  
> 术语真源：[GLOSSARY.md](../../GLOSSARY.md)  
> 关联决策：[ADR-0001](../adr/0001-no-approval-gate-in-workbench-ui.md)、[ADR-0002](../adr/0002-three-tier-decoupling-and-studio-bridge.md)、[ADR-0003](../adr/0003-profile-schema-driven-dynamic-card.md)、[ADR-0004](../adr/0004-content-addressed-frozen-blobs-inside-project.md)

## Problem Statement

创作者需要在本地持续推进多部多镜头 AIGC 影视/短剧项目（例如包含 20 个镜头的 `demo-studio-project` 生产）。早期一代本地工作台前端能力较弱、内置审核门禁在人工高频抽卡时反复卡流程；而开源的 `infinite-canvas` 虽然前端画布与多渠道生图/生视频体验完整，但它以浏览器 IndexedDB 为中心、缺少硬盘级「项目管理」边界、缺少镜头级制片总览、缺少双栏提示词与冻结溯源/同卡多候选定稿机制，也无法直接按本地 ComfyUI 工作流能力清单（Profile Schema）动态暴露参考槽位与参数并直连 `h3-engine`（默认 `:8199`）。

## Solution

基于 `basketikun/infinite-canvas`（MIT）建立独立衍生总控台仓库 `aigc-director-workbench`，保持三层解耦架构：

1. **项目管理总控**：以 `<AIGC_STUDIO_ROOT>/projects/<project_id>/` 为唯一磁盘真源，提供多项目总览/新建/切换（双向同步 `studio.json`）、每项目多画布、面向项目磁盘文件夹的「我的资产」活视图（保留「全局公共」Tab），以及按 `shot_id` 聚合的「镜头产物平铺（Shot Board）」。
2. **统一视频卡与制片闭环**：让 `/canvas` 视频生成节点与 `/video` 视频生成台共用同一份项目 `Video Card` 数据，提供**双栏提示词**（生成正文 + 中文对照/备注）、**无 UI 审核门禁的一键直发/重开**、**SHA-256 冻结溯源（Frozen Run + Frozen Blob）**，以及**同卡多候选对比、单定稿采用（Adopted）与不删文件可反悔的淘汰（Rejected）**。
3. **Profile Schema 驱动的动态卡面**：对接 `h3-engine` 的 `/api/profiles` 能力清单（`slots`、`params`、校验提示），前端保持统一卡壳而动态渲染精确的参考槽位与参数控件；新增 `*.api.json` + `profile.json` 管线即可自动出现在工作台，无需修改前端代码。

## User Stories

### 项目管理与上下文切换

1. As a creator, I want to see all projects under `<AIGC_STUDIO_ROOT>/projects/` on a `/projects` overview page with progress summaries, so that I can manage multiple productions from one control center.
2. As a creator, I want a persistent Project Switcher in the top navigation bar, so that switching the Active Project switches `/canvas`, `/assets`, `/video`, `/image`, and the Shot Board together without cross-project contamination.
3. As a creator, I want creating a new Project from the workbench to scaffold standard directories (`PROJECT.md`, `docs/`, `assets/{characters,scenes,voices}/`, `specs/`, `outputs/`, `.workbench/`), so that every production starts in a consistent structure.
4. As a creator, I want switching the Active Project in the workbench to synchronize bidirectionally with `<AIGC_STUDIO_ROOT>/studio.json`, so that external AI agents and the workbench always work on the same Active Project.
5. As a creator, I want all workbench state for a Project (canvases, video cards, candidates, frozen provenance) stored inside `<project>/.workbench/`, so that copying or archiving a project folder preserves its complete production history.

### 项目资产库（`/assets` 升级）

6. As a creator, I want `/assets` to default to a live disk view of the Active Project mapped directly from its real folders (`assets/`, `docs/`, `outputs/`), so that I do not have to manually re-upload or duplicate files already on disk.
7. As a creator, I want a `当前项目 / 全局公共` scope toggle on `/assets`, so that I can keep cross-project reusable references separate from project-specific assets.
8. As a creator, I want uploading a file into Project Assets to write directly into the selected project directory on disk, so that the filesystem remains the single source of truth.
9. As a creator, I want to see how many Video Cards currently reference a Project Asset, so that I know the impact before replacing or deleting it.
10. As a creator, I want replacing a Project Asset in place to update live references on unsubmitted drafts while leaving historical Frozen Runs untouched, so that redrawing a character sheet flows cleanly into future takes without corrupting past provenance.
11. As a creator, I want deleting a Project Asset to mark live cards referencing it as "上游缺失" without breaking historical Frozen Runs, so that broken live references are immediately visible.
12. As a creator, I want a one-click action on any Project Asset to send it onto a Canvas or bind it to a Video Card slot, so that moving from asset browsing to shot production takes minimal clicks.

### 多画布与镜头总表（Shot Board）

13. As a creator, I want one Project to hold multiple Canvases (such as main storyboard, makeup trials, and rework boards) sharing the same Project Assets and Shot pool, so that complex productions stay organized.
14. As a creator, I want Video Cards to be free exploration cards by default and optionally bound to a `shot_id` (e.g. `S01`–`S20`), so that I can explore freely and promote shots into formal tracking when ready.
15. As a creator, I want a Shot Board ("产物平铺 / 分镜看板") view ordered by `shot_id` showing shot status, Adopted Candidate video preview, and candidate counts, so that I can audit an entire episode at a glance.
16. As a creator, I want to click any Shot on the Shot Board to jump directly to its Video Card on the corresponding Canvas or open it in `/video`, so that review and rework form a tight loop.

### 统一视频卡、双栏提示词与动态卡面

17. As a creator, I want `/canvas` video nodes and `/video` workbench entries to operate on the exact same Video Card object, so that creating a card in `/video` can be placed on a Canvas and any Canvas video node can be opened in `/video` for focused tuning.
18. As a creator, I want dual-column prompts ("生成正文" + "中文对照 / 导演备注") on both Canvas video nodes and `/video`, so that English prompts stay paired with Chinese review text while Chinese-native H3 profiles can enter Chinese directly in the primary field without forced translation.
19. As a creator, I want selecting an Engine Profile on a Video Card to dynamically render the exact reference slots (e.g., 4 image slots for Ref2VA, 1 first-frame slot for FL2VA, 0 slots for T2V, 1 video slot for 2K upscale) and valid parameter controls declared by its Profile Schema, so that I cannot accidentally misconfigure slot counts or invalid resolutions.
20. As a creator, I want Profile Schema rules (such as forbidden slow-motion terms when `uses_speed_slider` is enabled and `17k+5` snapped frame counts) surfaced proactively on the card UI, so that mistakes are caught before dispatch.
21. As a creator, I want newly registered Engine Profiles (`*.api.json` + `profile.json`) authored by an Agent to appear automatically in the workbench upon reload without frontend code changes, so that expanding local ComfyUI capabilities stays fast and low-friction.
22. As a creator, I want to continue using `infinite-canvas`'s existing cloud API channels (OpenAI, Gemini, Grok, NewAPI, etc.) and `/image` / `/prompts` modules alongside local Engine Profiles, so that nothing good from the upstream workbench is lost.

### 无门禁直发、冻结溯源与同卡候选

23. As a creator, I want clicking Generate or Reroll in the workbench to dispatch immediately without any UI approval gate, so that interactive iteration is never blocked by redundant modal approvals.
24. As a creator, I want every generation submission to create an immutable Frozen Run storing the exact Primary Prompt, Reference Translation, Engine Profile, parameters, seed, and SHA-256 Frozen Blobs of all actual reference files, so that I can always inspect "本次输入" even if live assets are later overwritten or deleted.
25. As a creator, I want every run and seed-only reroll on a Video Card to attach its output as a Candidate on that same card, so that I can compare takes side-by-side in place without cluttering the canvas with duplicate nodes.
26. As a creator, I want to mark at most one Candidate per Video Card as Adopted ("采用 / 定稿") and mark unwanted takes as Rejected ("淘汰", hidden by default but never deleting `.mp4` files on disk), so that final selection is clear and reversible.
27. As a creator, I want to trigger "基于此版重开" from any historical Candidate (restoring its frozen prompt, references, and parameters as a new draft or immediate seed-reroll), so that good earlier takes are always reproducible.
28. As a creator, I want to see live serial queue state, execution stage/steps, elapsed time, and real failure logs on running/failed Candidates, so that GPU activity and errors are always transparent and never faked.
29. As a creator, I want to trigger one-click 2K RelayVSR upscaling on any completed Candidate and have the 2K result recorded back on the card/project outputs, so that finishing approved takes stays inside the workbench.

## Implementation Decisions

### 三层边界与扩展隔离

- **目录与三层解耦**：本总控台仓库与 `$AIGC_STUDIO_ROOT`（项目磁盘真源）和 `$H3_ENGINE_URL`（无状态编译与执行引擎，默认端口 `8199`）物理隔离，全部通过环境变量注入解耦。
- **上游 Fork 隔离纪律**：保留 `basketikun/infinite-canvas` 的 MIT 协议与原作者页面标识；所有总控台新增代码集中在独立扩展目录（`bridge/` 与 `web/src/studio-ext/`），对上游已有路由、画布节点、`/assets`、`/video` 仅保留最小清晰的挂钩点。
- **单一语言与运行时**：Studio Bridge 使用 TypeScript 编写并直接运行在 Node 22.18+ / Node 24+（零外部 npm 依赖），与前端共享领域类型定义；默认本地端口：前端 `17372`、Studio Bridge `17373`、Canvas Agent `17371`、`h3-engine` `8199`。

### Studio Bridge 接口契约（逻辑边界）

- **项目接口**：列出 `<AIGC_STUDIO_ROOT>/projects/` 全部项目及进度摘要；新建项目脚手架；读取/切换 Active Project 并原子更新 `studio.json`。
- **项目资产接口**：扫描并映射当前项目 `assets/`、`docs/`、`outputs/` 真实目录树；支持流式 Range 读取、直接上传写盘、原位替换文件、删除文件，以及计算每个资产被哪些 Video Card 实时引用。
- **项目状态与画布接口**：读写 `<project>/.workbench/project.json`、`canvases/<canvasId>.json`、`cards/<cardId>.json`；每次写入做原子替换（写临时文件再 rename），防止半截 JSON 损坏；采用乐观版本号防并发误覆盖。
- **冻结溯源与执行代理接口**：
  - 提交生成前，Studio Bridge 对所有实际引用文件计算 SHA-256 并去重落盘到 `<project>/.workbench/frozen-blobs/<sha256>.<ext>`，生成不可变 `FrozenRun` 记录并挂载新 `Candidate`。
  - 当目标模型为本地 `h3-engine` Profile 时，Studio Bridge 将卡片抽象参数编译为 `h3-engine` Shot Spec，自动串行调用 `POST /api/compile` → `POST /api/batches/<id>/approve` → `POST /api/batches/<id>/run`（对前端零审批阻断），并持续轮询任务状态/真实步数/日志回写到对应 Candidate 及项目 `outputs/`。
  - 当目标模型为 `infinite-canvas` 原有云端渠道（OpenAI/Gemini/Grok 等）时，同样为该 Video Card 落盘 `FrozenRun` 与 `Candidate`，并将云端返回视频下载落盘到项目 `outputs/`，使本地与云端产出享受完全一致的候选/定稿/溯源体验。
  - 提供一键 2K 超分转发接口（调用 `h3-engine` `POST /api/upscale` 并设 `auto_approve: true`），结果落盘并挂回对应卡片或输出记录。

### `h3-engine` 的最小增量契约

- 保留 `h3-engine` 全部现有 CLI 与 HTTP 行为（包括 `/api/batches/<id>/run` 对未批准批次返回 `409` 的既有契约）。
- 扩展 `GET /api/profiles`：允许从各 profile 配套声明（`profile.json` 或编译表）返回结构化 **Profile Schema**，包含 `kind`（`video | image | upscale`）、`slots`、`params` 与 `hints`（如 `forbiddenPhrases`、`frameGrid: "17k+5"`、`fps`）。
- 提供 `POST /api/profiles/reload` 热重载入口，使新增 `*.api.json` + `profile.json` 后无需修改前端代码即可即时加载。

### 领域数据契约

- **Video Card**：`id`, `projectId`, `shotId?`, `title`, `profileId`, `promptPrimary`, `promptZhNote`, `slots`, `params`, `adoptedCandidateId?`, `candidates: Candidate[]`, `revision`, `updatedAt`。
- **Candidate**：`id`, `cardId`, `status` (`queued | running | completed | failed`), `rejected: boolean`, `createdAt`, `completedAt?`, `outputRelPath?`, `engineJobId?`, `progress?`, `error?`, `frozenRun: FrozenRun`。
- **FrozenRun**：`promptPrimary`, `promptZhNote`, `profileId`, `params`, `seed`, `references: Array<{ slotKey, originalRelPath, sha256, frozenBlobRelPath, mediaType }>`。

## Testing Decisions

- 只测试**外部可观测行为与契约**（HTTP API 状态码与磁盘落盘结果、状态机流转、Schema 校验行为），不耦合内部私有函数或 CSS 类名。
- 所有测试均隔离在**临时目录 fixture + Fake `h3-engine` HTTP Stub** 下执行，不依赖真实磁盘项目或 GPU/ComfyUI `8188`。
- `bridge/tests/*.test.ts` 与 `web/tests/studio-ext/*.test.ts` 使用 Node 24 内置 `node:test` 零依赖直接运行。

## Out of Scope (Phase 2 Backlog)

- 画布「一键分阶段摆盘」（左设定 / 中关键帧 / 右视频自动布局）。
- 项目级「导演备忘（Director Memo）」与可复用词包（Recipes）过期提醒。
- 原生 Canvas Agent MCP 项目级工具深度对齐。
- 云端算力监控面板（可选插件方向）。
