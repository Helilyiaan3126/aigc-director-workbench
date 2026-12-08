# CHANGELOG

本仓库基于开源 [basketikun/infinite-canvas](https://github.com/basketikun/infinite-canvas)（MIT，`v0.20.0` / `9cd3dea`）衍生构建，以下记录导演总控台扩展版本及上游基线摘要。

## 未发布

- `[修复]` 视频卡派单前校验冻结参考文件的 SHA-256。重开历史候选时，若冻结副本丢失或损坏，仅用内容匹配的原素材恢复；无法恢复时提示具体槽位并终止派单。

## [0.1.0] - 2026-12-01

### 导演总控台核心增量（基于上游 `v0.20.0`）

- `[新增]` **零依赖本地 Studio Bridge（`bridge/`，默认 `:17373`）**：基于 Node 22.18+ / Node 24+ 原生 TypeScript 实现项目发现、标准剧组目录脚手架创建、与 `<AIGC_STUDIO_ROOT>/studio.json` 双向原子同步、防路径穿越安全文件读取与 `HTTP 206 Range` 视频流播放。
- `[新增]` **多项目总览（`/projects`）与顶栏项目切换器**：支持搜索、一键新建磁盘项目与跨路由上下文切换；升级 `/assets` 直连当前项目真实目录（上传写盘、原位替换、删除后引用告警），同时保留「全局公共」资产库。
- `[新增]` **项目级多画布持久化**：画布状态以可读 JSON 原子写入 `<project>/.workbench/canvases/`，隔离不同项目避免串台与冗余 Base64 膨胀，支持复制与 `?focusNode` 节点聚焦跳转。
- `[新增]` **Profile Schema 动态卡面与统一视频卡**：消费 H3 Engine 下发的 `slots`/`params`/`hints` 清单动态渲染 0/1/4 参考槽位与参数控件；内置 MiniMax H3 `17k+5` 帧网格吸附与慢动作禁词实时校验；`/canvas` 与 `/video` 共享同一份带双栏提示词（正文 + 中文对照备注）的 `Video Card`。
- `[新增]` **SHA-256 冻结溯源与同卡候选生命周期**：生成提交前将参考素材按内容哈希去重固化至 `.workbench/frozen-blobs/` 生成不可变 `FrozenRun`；支持无 UI 审批门禁直发（Bridge 自动串行 `compile → approve → run`）、同卡多候选对比、单定稿采用（Adopted）、不删文件可反悔淘汰（Rejected）及「基于此版重开」。
- `[新增]` **分镜看板（`/shots`）与一键 2K 超分**：按 `shot_id` 自然序平铺镜头进度、内联对比候选、一键跳回画布对应节点，并支持触发 `RelayVSR` 2K 超分回写。
- `[新增]` **本地生图工作流与 Canvas Agent 联动**：新增 `/api/engine/image-dispatch`（`engine:` 模型前缀）对接本地生图工作流；Windows 一键启停脚本（`start-workbench.ps1` / `stop-workbench.ps1`）支持端口身份防冲突校验与非阻塞服务探测。
- `[安全]` **洁净室开源化与全环境变量参数化**：全面剥离本机盘符绝对路径与私密示例名，改为 `$AIGC_STUDIO_ROOT` / `$H3_ENGINE_URL` / `$WORKBENCH_*_PORT` 环境变量注入；配齐 `.env.example`、`t3.example.json`、便携脱敏扫描 `scripts/check_hygiene.py`、`scripts/health-check.ps1 -Offline` 与 16 项零依赖隔离单测，严格保留上游 MIT 版权与前端归属标识。

---

## 上游基线摘要（`basketikun/infinite-canvas`）

### v0.20.0 - 2026-10-10（当前继承上游基线）

- `[修复]` 已选模型或所属渠道被移除时保留原选择并阻止误切默认渠道；修复画布尺寸测量、聚焦定位、参考连线复制粘贴及 HTTP 环境本地存储统计降级问题。
- `[新增]` 画布元素列表缩略图视图、底部工具栏居中聚焦、生成偏好默认分辨率（1K / 2K / 4K 与宽高比解耦）及 5 档图像质量选项。
- `[调整]` 优化新建节点与连线菜单紧凑尺寸，完善 Gemini `imageConfig.imageSize` 传参。

### v0.15.0 – v0.19.0（历史核心里程碑）

- WebP 768px 缩略图本地预览与按视口裁剪的画布连线渲染性能优化。
- 新增 `@basketikun/canvas-proxy` 本地纯转发代理、多选节点一键打组/组引用、视频节点首尾/当前帧截取与局部遮罩标注编辑。
- 新增 `canvas-agent` 本地 Codex / Claude Code MCP 画布协同服务与凭据日志脱敏（`redactAgentLog`）。
- 上游开源协议自 `v0.15.1` 起采用 MIT License。
