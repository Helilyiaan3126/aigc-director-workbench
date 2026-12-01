# 参与贡献指南 (`CONTRIBUTING.md`)

欢迎为 `aigc-director-workbench` 提交 Issue 与 Pull Request！本仓库在保留上游 `basketikun/infinite-canvas`（MIT）全部能力的基础上扩展本地导演总控台功能，请遵循以下协作约定以保持代码整洁、可维护与上游友好。

---

## 一、开发前准备

1. **运行环境要求**：
   - `Node.js >= 22.18`（推荐 `Node 24+`，支持零依赖直接运行 `bridge/` 与 `node --test`）
   - `bun` 或 `npm`（用于 `web/`、`canvas-agent/`、`plugins/` 依赖安装与构建）
   - `Python 3.10+`（用于运行仓库卫生扫描 `scripts/check_hygiene.py`）
   - 推荐安装 `gitleaks` 用于提交前秘钥扫描
2. **拷贝环境变量模板**：
   ```bash
   cp .env.example .env
   ```
   本地 `.env` 已被 `.gitignore` 屏蔽，切勿强制提交。

---

## 二、分支命名与提交约定

### 1. 分支命名

从最新 `main` 切出独立功能分支，禁止直接向 `main` 强推：

- `feat/<short-name>`：新增功能（例如 `feat/shot-board-filter`）
- `fix/<short-name>`：缺陷修复（例如 `fix/bridge-range-header`）
- `docs/<short-name>`：文档或双语同步更新
- `refactor/<short-name>`：不改变外部行为的结构整理
- `test/<short-name>`：补充隔离单元测试或回归用例

### 2. Commit Message 规范（Conventional Commits）

采用 `<type>(<scope>): <subject>` 格式，例如：

- `feat(bridge): support custom portrait presets in card dispatch`
- `fix(studio-ext): prevent duplicate profile reload while offline`
- `docs(readme): sync env variable defaults between zh and en`
- `test(bridge): cover optimistic revision conflict on card update`

---

## 三、上游隔离与代码范围约定

- **保留上游署名**：请保留 `LICENSE` 原作者声明及前端页面原有 `infinite-canvas` 标识。
- **隔离放置扩展代码**：
  - 桥接服务改动放 `bridge/`；
  - 导演总控台前端改动放 `web/src/studio-ext/` 与 `web/tests/studio-ext/`；
  - 修改上游 `web/src/` 文件时请尽量保持最小挂钩点，方便日后合并上游更新。
- **测试完全隔离**：新增测试必须使用临时目录与内存/本地假桩，严禁依赖外部网络、真实项目文件夹或本地 GPU。

---

## 四、提 PR 前必跑门禁

提交 PR 前，请在本机依次跑通以下命令并全部通过：

```powershell
# 1. Studio Bridge 契约与全链路 E2E 隔离测试
node --test bridge/tests/bridge.test.ts bridge/tests/e2e-journey.test.ts

# 2. Studio-Ext 前端规则、帧网格与 Agent 默认值单测
node --test web/tests/studio-ext/agent-defaults.test.ts web/tests/studio-ext/schema-and-cards.test.ts

# 3. Windows 离线综合体检（或手动跑下一步 Python 扫描）
pwsh -NoProfile -ExecutionPolicy Bypass -File scripts/health-check.ps1 -Offline

# 4. 仓库脱敏、路径与单文件体积门禁（目标：0 issues）
python scripts/check_hygiene.py --root .

# 5. 秘钥泄漏扫描（目标：no leaks found）
gitleaks detect --no-git --source . --redact
```

如改动涉及双语文档、环境变量或外部接口，请同步更新 `README.md`、`README_EN.md` 与 `CHANGELOG.md`。

---

## 五、如何启用 GitHub Actions 云端 CI

本仓库默认将 CI 工作流模板存放在 [`.github/ci.yml.example`](./.github/ci.yml.example)（避免使用无 `workflow` scope 的个人 Token 推送时被 GitHub 拦截）。

如果你在拥有 `workflow` 权限的环境或 GitHub Web UI 中希望开启自动化 CI：

1. 将 `.github/ci.yml.example` 复制并重命名为 `.github/workflows/ci.yml`；
2. 推送到仓库后，GitHub Actions 将在每次 Push 与 Pull Request 时自动运行 Node 24 隔离单测与 `scripts/check_hygiene.py` 门禁检查。
