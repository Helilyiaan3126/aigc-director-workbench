## 变更摘要

<!-- 用 2–4 句话说明本次改动解决了什么问题、做了哪些调整 -->

## 改动类型

- [ ] `feat` 新增功能（Bridge / Studio-Ext / 脚本）
- [ ] `fix` 问题修复
- [ ] `docs` 文档或双语同步更新
- [ ] `refactor` / `test` 结构整理或测试补充

## 关联文档或决策（如有）

- 关联 Issue / ADR / Spec：

## 提交前自检清单（必勾）

- [ ] 已跑通零依赖隔离测试：
  - `node --test bridge/tests/bridge.test.ts bridge/tests/e2e-journey.test.ts`
  - `node --test web/tests/studio-ext/agent-defaults.test.ts web/tests/studio-ext/schema-and-cards.test.ts`
- [ ] 已跑通仓库卫生与防泄密扫描：
  - `python scripts/check_hygiene.py --root .` → `0 issues`
  - `gitleaks detect --no-git --source . --redact` → `no leaks found`
- [ ] 确认无任何真实 API Key、本机绝对路径、私有项目数据、`node_modules` 或 > 5 MB 文件进入提交
- [ ] 确认保留了上游 `basketikun/infinite-canvas` 的 MIT 版权与前端归属标识
- [ ] 如变更了环境变量、端口或对外行为，已同步更新 `README.md`、`README_EN.md` 与 `CHANGELOG.md`
