# AGENTS.md

本文档用于约束本仓库（`aigc-director-workbench`）中的 AI 编程助手（T3 Code / Codex / Claude Code / Antigravity）与自动化开发行为。开发时优先遵循本文件，其次遵循用户当前指令。

## 一、架构边界与上游隔离铁律

本仓库基于开源 [basketikun/infinite-canvas](https://github.com/basketikun/infinite-canvas)（MIT，`v0.20.0` / `9cd3dea`）二次衍生改造，采用**三层物理与接口解耦**：

1. **L1 创作磁盘真源（`$AIGC_STUDIO_ROOT`）**：仅由 `bridge/` 通过校验接口读写 `studio.json`、`projects/<id>/` 与 `.workbench/`；严禁硬编码任何本机盘符绝对路径。
2. **L2 导演总控台（本仓库）**：前端 `web/`（默认 `:17372`）+ 零依赖本地桥接 `bridge/`（默认 `:17373`）+ 本地 `canvas-agent/`（默认 `:17371`）。
3. **L3 无状态编译执行引擎（`$H3_ENGINE_URL`，默认 `:8199`）**：外部可选依赖；引擎保留 `/run` 409 审批门禁给 CLI/Agent，工作台由 `bridge/src/engine-client.ts` 自动串行 `compile → approve → run`。

### 目录归属与上游合规红线

- **保留上游署名**：严禁删除或篡改 `LICENSE` 中的 `basketikun` MIT 版权声明，以及前端页面中的上游归属标识（如 `web/src/components/layout/github-link.tsx`）。
- **最小侵入隔离**：
  - 新增本地桥接逻辑集中在 `bridge/src/` 与 `bridge/tests/`；
  - 新增前端导演总控台逻辑集中在 `web/src/studio-ext/` 与 `web/tests/studio-ext/`；
  - 对上游已有页面、画布节点与 Store 仅保留最小必要挂钩点，不要顺手重构无关上游代码。
- **开场必读文档**：修改架构或领域契约前，先阅读 [GLOSSARY.md](./GLOSSARY.md)、[docs/HANDOFF.md](./docs/HANDOFF.md)、[docs/adr/](./docs/adr/) 与 [docs/spec/aigc-workbench-v1.md](./docs/spec/aigc-workbench-v1.md)。

## 二、测试隔离与防泄密红线

- **严禁污染真实项目与 GPU**：所有自动化测试必须使用 `os.tmpdir()` 临时目录 fixture 与假引擎 HTTP 桩，严禁读写用户真实创作目录或触发真实 `127.0.0.1:8188` ComfyUI 队列。
- **严禁关闭外部窗口**：启停与体检脚本严禁杀掉用户浏览器窗口或外部 ComfyUI 进程，仅管理 `.workbench-runtime.json` 记录的本台 PID。
- **零秘钥、零本机路径、零隐私入库**：严禁在代码、测试、文档、配置模板中出现真实 API Key、Token、本机用户名路径、内网/Tailscale IP、私密剧目名或 > 5 MB 文件。
- **严禁把工作流写入 `.github/workflows/`**：CI 模板统一维护在 `.github/ci.yml.example`，由仓主按需在本地启用。

### 每次提交前必跑验证命令

```powershell
# 1. Studio Bridge 契约与 E2E 隔离测试（Node 22.18+ / 24+ 零依赖）
node --test bridge/tests/bridge.test.ts bridge/tests/e2e-journey.test.ts

# 2. 前端 Studio-Ext Schema / 帧网格 / 防呆 / Agent 默认值单测
node --test web/tests/studio-ext/agent-defaults.test.ts web/tests/studio-ext/schema-and-cards.test.ts

# 3. 离线综合体检与脱敏扫描
pwsh -NoProfile -ExecutionPolicy Bypass -File scripts/health-check.ps1 -Offline
python scripts/check_hygiene.py --root .
gitleaks detect --no-git --source . --redact
```

## 三、上游前端与画布 UI 编码约定（沿用并遵循）

- **技术栈**：Vite、React 19、React Router 7、TypeScript、Ant Design、Tailwind CSS、Zustand。
- **状态与目录约定**：
  - 上游外部 API 请求在 `web/src/services/api/`，Studio Bridge 请求统一在 `web/src/studio-ext/api.ts`；
  - 全局状态优先放 `web/src/stores/` 或 `web/src/studio-ext/stores/`，直接通过 store/hook 读取，避免无意义的 props 层层透传；
  - 浏览器本地大对象持久化使用 `localforage`，`localStorage` 仅存极小配置；项目级画布与卡片状态走 Studio Bridge 写盘，不往 IndexedDB 塞冗余 Base64。
- **画布主题一致性**：
  - 遵循 `canvasThemes`、`useThemeStore` 与 Ant Design `ConfigProvider` token，不要硬编码在深浅色主题下失调的颜色；
  - 画布工具栏与操作按钮保持极简扁平无底色风格（仅轻微 hover 反馈），灰色 `activeBg` 仅用于选中态；
  - 图片节点尺寸尊重原始比例。
- **Agent 与消息存储纪律**：
  - Agent 消息按 `threadId`、`turnId` 与 `itemId` 归属；协议版本与消息存储版本独立管理，遇到未知版本或损坏清单拒绝覆盖原文件；
  - 所有 CLI 日志转发至浏览器前须经 `redactAgentLog` 脱敏。
- **文档与版本记录**：
  - 影响用户可感知行为的改动同步更新 `CHANGELOG.md`（按 `[新增]` / `[调整]` / `[修复]` / `[优化]` 归纳）与 `README.md` / `README_EN.md`。
