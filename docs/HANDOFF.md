# AIGC Director Workbench · 架构定稿与交接总入口

本仓库基于开源 [basketikun/infinite-canvas](https://github.com/basketikun/infinite-canvas)（MIT，`v0.20.0` / commit `9cd3dea`）衍生构建，用于管理 `$AIGC_STUDIO_ROOT` 下的多项目磁盘制片工作区并衔接本地 H3 Engine 与云端生图/生视频渠道。

## 一、核心真源文档

1. **领域词汇表**：[GLOSSARY.md](../GLOSSARY.md) — 统一 `Project`、`Project Asset`、`Canvas`、`Shot`、`Video Card`、`Candidate`、`Frozen Run`、`Frozen Blob`、`Profile Schema`、`Studio Bridge`、`H3 Engine` 等术语，禁止混用。
2. **架构决策记录（ADRs）**：
   - [ADR-0001：画布不内置开拍审核门禁](adr/0001-no-approval-gate-in-workbench-ui.md)
   - [ADR-0002：三层解耦与本地 Studio Bridge](adr/0002-three-tier-decoupling-and-studio-bridge.md)
   - [ADR-0003：统一卡壳 + Profile Schema 驱动动态槽位与参数](adr/0003-profile-schema-driven-dynamic-card.md)
   - [ADR-0004：每项目 `.workbench/` JSON 与内容寻址 Frozen Blobs](adr/0004-content-addressed-frozen-blobs-inside-project.md)
3. **改造总规格（Spec）**：[docs/spec/aigc-workbench-v1.md](spec/aigc-workbench-v1.md)
4. **编码与协作契约**：[AGENTS.md](../AGENTS.md)

## 二、垂直切片交付总览（Slices 01–08）

| 编号 | 垂直切片范围 | 核心源码入口 | 状态 |
| :--- | :--- | :--- | :--- |
| `01` | Studio Bridge 与项目总览 / 顶栏切换器 | `bridge/src/projects.ts`、`web/src/studio-ext/pages/projects-page.tsx` | 已完成 |
| `02` | 项目磁盘资产库（升级 `/assets` + 全局公共 Tab） | `bridge/src/assets.ts`、`web/src/studio-ext/components/project-assets-view.tsx` | 已完成 |
| `03` | 项目级多画布持久化 | `bridge/src/canvases.ts`、`web/src/studio-ext/canvas-persistence.ts` | 已完成 |
| `04` | `h3-engine` Profile Schema 扩展与 Bridge 无门禁直发 | `bridge/src/engine-client.ts`、`bridge/src/image-dispatch.ts` | 已完成 |
| `05` | 统一 Video Card、双栏提示词与 Schema 驱动动态槽位 | `bridge/src/cards.ts`、`web/src/studio-ext/components/video-card/` | 已完成 |
| `06` | SHA-256 冻结溯源与同卡候选 / 采用 / 淘汰 / 重开 | `bridge/src/cards.ts`、`video-card/frozen-run-drawer.tsx`、`candidate-strip.tsx` | 已完成 |
| `07` | 镜头产物平铺（Shot Board）与一键 2K 超分 | `web/src/studio-ext/pages/shots-board-page.tsx`、`bridge/src/server.ts` | 已完成 |
| `08` | 一键启动器、环境变量参数化与端到端隔离回归 | `start-workbench.ps1`、`stop-workbench.ps1`、`bridge/tests/e2e-journey.test.ts` | 已完成 |

### 日常启停与验证命令

- **一键启动总控台**：双击根目录 `启动总控台.bat`，或运行 `powershell -ExecutionPolicy Bypass -File .\start-workbench.ps1`（启动 Bridge `17373` 与前端 `17372`，非阻塞检测 `$H3_ENGINE_URL` 状态）。
- **停止总控台进程**：`powershell -ExecutionPolicy Bypass -File .\stop-workbench.ps1`（仅停止总控台拉起的进程，不影响用户浏览器窗口与 ComfyUI）。
- **离线隔离回归测试**：
  - `node --test bridge/tests/bridge.test.ts bridge/tests/e2e-journey.test.ts`
  - `node --test web/tests/studio-ext/agent-defaults.test.ts web/tests/studio-ext/schema-and-cards.test.ts`
  - `pwsh -NoProfile -ExecutionPolicy Bypass -File scripts/health-check.ps1 -Offline`

## 三、运行时与三层解耦边界

- **推荐 Node 运行时**：`Node 22.18+` / `Node 24+`（支持原生 TypeScript 类型剥离，Studio Bridge 可零依赖直接运行；前端兼容 `bun` / `npm`）。
- **三层解耦配置（通过环境变量注入，见 `.env.example`）**：
  - **L1 项目真源**：`$AIGC_STUDIO_ROOT`（默认 `./demo_studio`，包含 `studio.json` 与 `projects/<id>/`）
  - **L2 总控台与桥接**：前端 `WORKBENCH_WEB_PORT`（默认 `17372`）、Studio Bridge `WORKBENCH_BRIDGE_PORT`（默认 `17373`）、Canvas Agent `WORKBENCH_AGENT_PORT`（默认 `17371`）
  - **L3 无状态编译执行引擎**：`$H3_ENGINE_URL`（默认 `http://127.0.0.1:8199`，可选配置 `$H3_ENGINE_DIR` 与 `$H3_ENGINE_PYTHON` 由启动脚本联动拉起）
- **测试隔离原则**：所有自动化测试必须使用临时目录 fixture 与假引擎 HTTP 桩，严禁污染真实磁盘项目或触发真实 `127.0.0.1:8188` GPU 队列。

## 四、T3 Code 快捷脚本导入

仓库根目录提供脱敏占位模板 [t3.example.json](../t3.example.json)（定义「启动总控台」「停止总控台」「全链路自检与单测」三支快捷脚本）。本地使用时可复制为 `t3.json`（已被 `.gitignore` 忽略），并在 T3 Code 中导入使用。
