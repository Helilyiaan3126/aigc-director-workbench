# AIGC Director Workbench (`aigc-director-workbench`)

English | [简体中文](./README.md)

![Visibility: Public](https://img.shields.io/badge/Visibility-Public-1f6feb)
![Built on: infinite-canvas](https://img.shields.io/badge/Built%20on-basketikun%2Finfinite--canvas-0ea5e9)
![Runtime: Node 22.18%2B / React 19](https://img.shields.io/badge/Runtime-Node%2022.18%2B%20%7C%20React%2019-3776ab)
![Isolated Tests: 16 Passed](https://img.shields.io/badge/Isolated%20Tests-16%20Passed-2ea043)
![License: MIT](https://img.shields.io/badge/License-MIT-f97316)

> Built on top of [basketikun/infinite-canvas](https://github.com/basketikun/infinite-canvas) (MIT License, baseline `v0.20.0` / `9cd3dea`). All original upstream MIT copyright notices, author credits, and frontend attribution links are strictly preserved.
>
> **One-Line Positioning**: A local-first director production workbench that extends `infinite-canvas` via a minimally invasive isolation layer (`bridge/` + `web/src/studio-ext/`), adding **disk-backed multi-project management, a live filesystem asset library, Profile Schema-driven dynamic video cards, SHA-256 frozen provenance, and a Shot Board view** while keeping every upstream cloud workflow intact.
>
> **Why This Fork Exists**: Upstream `infinite-canvas` excels at freeform canvas ideation and multi-provider cloud generation, but stores state primarily in browser `IndexedDB` without project-folder boundaries, shot-level director tracking, or immutable provenance. `aigc-director-workbench` acts as a local production desk: each film/short lives inside a portable directory under `$AIGC_STUDIO_ROOT`, and every video generation snapshots its exact reference inputs into content-addressed `SHA-256` blobs so later in-place asset redraws never corrupt historical takes.

---

## Table of Contents

- [1. Upstream Capabilities vs. Our Extensions](#1-upstream-capabilities-vs-our-extensions)
- [2. Architecture & Core Mechanics](#2-architecture--core-mechanics)
- [3. 5-Minute Quick Start (Two Run Modes)](#3-5-minute-quick-start-two-run-modes)
- [4. Environment Variables (`.env.example`)](#4-environment-variables-envexample)
- [5. Repository Layout & Git Ignore Boundaries](#5-repository-layout--git-ignore-boundaries)
- [6. API & CLI Cookbook](#6-api--cli-cookbook)
- [7. Development, Security & Known Limits](#7-development-security--known-limits)
- [8. Documentation Index & License](#8-documentation-index--license)

---

## 1. Upstream Capabilities vs. Our Extensions

All custom backend and frontend extensions are isolated under `bridge/`, `web/src/studio-ext/`, and root operational scripts with minimal hook points into upstream pages:

| Capability Area | Upstream `infinite-canvas` (Preserved) | `aigc-director-workbench` Extensions | Primary Source Files |
| :--- | :--- | :--- | :--- |
| **Canvas & Multimodal Cloud Gen** | Infinite 2D canvas, text/image/video/audio nodes, OpenAI/Gemini/custom script providers, prompt center, WebDAV sync, remote node plugin SDK | Fully preserved; cloud providers work side-by-side with local engine profiles | `web/src/pages/`, `web/src/components/canvas/`, `plugins/canvas/` |
| **Disk-Backed Multi-Project Control** | Browser `IndexedDB` canvas lists | `/projects` overview page, persistent top-bar Project Switcher, standard directory scaffolding, bidirectional atomic sync with `<AIGC_STUDIO_ROOT>/studio.json` | `bridge/src/projects.ts`, `web/src/studio-ext/pages/projects-page.tsx`, `components/project-switcher.tsx` |
| **Live Project Asset Library** | Browser-local "My Assets" | Upgrades `/assets` to live-index `<project>/{assets,docs,outputs}/` with `HTTP 206 Range` video scrubbing, direct upload/replace/delete, live reference counts, plus a "Global Assets" tab | `bridge/src/assets.ts`, `web/src/studio-ext/components/project-assets-view.tsx` |
| **Project-Scoped Multi-Canvas** | Browser storage only | Multiple canvases per project persisted as human-readable `<project>/.workbench/canvases/*.json`, avoiding cross-project leakage and redundant base64 bloat | `bridge/src/canvases.ts`, `web/src/studio-ext/canvas-persistence.ts` |
| **Dynamic Video Card & Schema Shell** | Fixed cloud video generation form | Dynamically renders 0/1/4 image or video slots and valid controls from engine `Profile Schema`; enforces MiniMax H3 `17k+5` frame snapping, slow-motion forbidden-phrase warnings, dual-column prompts (primary + reference translation/notes); shared between `/canvas` and `/video` | `bridge/src/cards.ts`, `bridge/src/engine-client.ts`, `web/src/studio-ext/components/video-card/`, `schema-helpers.ts` |
| **SHA-256 Frozen Provenance** | Flat generation logs | Hashes and deduplicates reference media into `.workbench/frozen-blobs/<sha256>.<ext>` before dispatch (`FrozenRun`); supports per-card multi-candidate comparison, single `Adopted` pick, non-destructive `Rejected` hiding, and one-click restore/reroll | `bridge/src/cards.ts`, `video-card/frozen-run-drawer.tsx`, `video-card/candidate-strip.tsx` |
| **Shot Board & 2K Upscale** | No shot-level grid | `/shots` ordered Shot Board grouped by natural `shot_id` (`S01`–`S20`) with status stats, canvas node focus jump, and one-click `RelayVSR` 2K upscale writeback | `web/src/studio-ext/pages/shots-board-page.tsx`, `bridge/src/server.ts` |
| **Local Image Workflows & Agent** | Standalone `canvas-agent/` (MCP) & `canvas-proxy/` | `/api/engine/image-dispatch` (`engine:` model prefix) for local ComfyUI image profiles; Windows launcher with port-identity verification for Bridge, Web, Agent, and optional H3 Engine | `bridge/src/image-dispatch.ts`, `web/src/studio-ext/image-engine.ts`, `start-workbench.ps1` |

---

## 2. Architecture & Core Mechanics

### 1. Three-Tier Decoupled Architecture

```mermaid
flowchart LR
    subgraph L1["L1 Disk Source of Truth ($AIGC_STUDIO_ROOT)"]
        SJ["studio.json<br/>(active_project pointer)"]
        PROJ["projects/&lt;project_id&gt;/<br/>assets/ · docs/ · outputs/"]
        WB[".workbench/<br/>canvases/ · cards/ · frozen-blobs/"]
    end

    subgraph L2["L2 Director Workbench (This Repository)"]
        WEB["Workbench Web SPA<br/>Vite + React 19 (:17372)<br/>/projects · /canvas · /shots · /assets"]
        BR["Studio Bridge<br/>Zero-dep Node 24 TS (:17373)<br/>Filesystem & Engine Mediator"]
        CA["Canvas Agent (:17371)<br/>Local Codex / Claude MCP Bridge"]
    end

    subgraph L3["L3 Stateless Execution Engine (Optional)"]
        H3["H3 Engine ($H3_ENGINE_URL / :8199)<br/>Profile Schema + Compiler + GPU Queue"]
        COMFY["ComfyUI (:8188)<br/>Local Video/Image Render & 2K Upscale"]
    end

    CLOUD["Cloud OpenAI / Gemini Compatible APIs<br/>(Direct Browser Calls or via canvas-proxy)"]

    WEB -- "HTTP JSON / Range Stream" --> BR
    WEB -- "MCP / SSE" --> CA
    WEB -- "Cloud Requests" --> CLOUD
    BR -- "Atomic JSON / SHA-256 Blobs" --> L1
    BR -- "Profiles / compile->approve->run" --> H3
    H3 -- "Serialized API Graph" --> COMFY
```

### 2. Core Engineering Decisions (See `docs/adr/`)

1. **Gate-Free UI Passthrough vs. Engine `409` Discipline (`ADR-0001`)**: Clicking Generate/Reroll in the UI never triggers blocking approval modals; Studio Bridge sequences `POST /api/compile` → `POST /api/batches/:id/approve` → `POST /api/batches/:id/run` transparently. Meanwhile, `h3-engine` retains its `409` unapproved-batch guard for unattended CLI/Agent runs.
2. **Uniform Card Shell + Declarative Profile Schema (`ADR-0003`)**: Instead of hardcoding ComfyUI node IDs in React, the card UI reads `slots`, `params`, and `hints` from `GET /api/engine/profiles`. Registering a new `*.api.json` + `profile.json` on the engine side exposes exact slots and guardrails (e.g., MiniMax H3 `17k+5` frame grid snapping where `k ∈ [2, 21]`, and forbidden slow-motion phrase checks) with zero frontend edits.
3. **Self-Contained Portable Projects + Optimistic Locking (`ADR-0004`)**: Every project stores canvases, video cards, candidates, and deduplicated `SHA-256` `frozen-blobs/` inside `<project>/.workbench/`. Writes use temp-file + atomic rename with `expectedRevision` conflict checks, so archiving or moving a single folder preserves the entire visual history.
   When rerolling a video candidate, the Bridge verifies each frozen reference. It can restore a missing or damaged copy from the original asset if its bytes match the recorded hash. Otherwise it reports the affected slot and stops before dispatch.
4. **Deterministic Code vs. Human / Agent Responsibilities**:
   - **Deterministic (`bridge/` & `studio-ext/`)**: Path-traversal containment, atomic persistence, reference counting, schema validation, `SHA-256` blob freezing, real engine log/step passthrough, single-adopted invariant, non-destructive soft rejection.
   - **Human Director / AI Agents**: Storyboarding, dual-column prompt writing, selecting cloud vs. local profiles, reviewing candidates, adopting final takes, and triggering 2K upscales.

---

## 3. 5-Minute Quick Start (Two Run Modes)

> **Prerequisites**: `Node.js >= 22.18` (recommended `Node 24+` with native TypeScript execution so Studio Bridge requires **zero `node_modules`**), `bun` or `npm` for the React frontend, and `Python 3.10+` for running `scripts/check_hygiene.py`.

### Mode A: Pure Upstream Frontend Canvas Only (Cloud APIs, No Bridge/Engine Required)

```bash
git clone https://github.com/Helilyiaan3126/aigc-director-workbench.git
cd aigc-director-workbench
cd web
bun install && bun run dev
# Or with npm:
# npm install && npm run dev
```

Or build and run the static frontend via Docker (`http://localhost:3000`):

```bash
docker compose -f docker-compose.local.yml up -d --build
```

Open Settings in the top-right corner and enter your OpenAI/Gemini-compatible `Base URL` and `API Key` (stored locally in the browser).

### Mode B: Full Local Director Workbench (Frontend + Studio Bridge + Optional H3 Engine / Agent)

```powershell
# 1. Clone and prepare local .env (git-ignored)
git clone https://github.com/Helilyiaan3126/aigc-director-workbench.git
cd aigc-director-workbench
Copy-Item .env.example .env

# 2. Verify all 16 zero-dependency isolated tests + hygiene scan immediately
node --test bridge/tests/bridge.test.ts bridge/tests/e2e-journey.test.ts
node --test web/tests/studio-ext/agent-defaults.test.ts web/tests/studio-ext/schema-and-cards.test.ts
pwsh -NoProfile -ExecutionPolicy Bypass -File scripts/health-check.ps1 -Offline

# 3. Install frontend dependencies once
cd web && npm install && cd ..

# 4. Launch Studio Bridge (:17373) + Workbench Web (:17372)
$env:AIGC_STUDIO_ROOT = ".\demo_studio"
$env:H3_ENGINE_URL = "http://127.0.0.1:8199"
pwsh -NoProfile -ExecutionPolicy Bypass -File .\start-workbench.ps1 -SkipAgent

# Stop only workbench-spawned processes (leaves user browser & ComfyUI untouched):
pwsh -NoProfile -ExecutionPolicy Bypass -File .\stop-workbench.ps1
```

> **macOS / Linux (Two Terminals)**:
> - Terminal 1 (Studio Bridge): `AIGC_STUDIO_ROOT=./demo_studio WORKBENCH_BRIDGE_PORT=17373 node bridge/src/index.ts`
> - Terminal 2 (Frontend): `cd web && VITE_STUDIO_BRIDGE_URL=http://127.0.0.1:17373 npm run dev -- --host 127.0.0.1 --port 17372`

---

## 4. Environment Variables (`.env.example`)

| Variable | Default | Purpose |
| :--- | :--- | :--- |
| `AIGC_STUDIO_ROOT` | `./demo_studio` | L1 disk root for `studio.json` and `projects/<id>/` (also honors legacy `STUDIO_ROOT`) |
| `WORKBENCH_WEB_PORT` | `17372` | Vite frontend dev server port |
| `WORKBENCH_BRIDGE_PORT` | `17373` | Studio Bridge HTTP port (also honors legacy `STUDIO_BRIDGE_PORT`) |
| `STUDIO_BRIDGE_HOST` | `127.0.0.1` | Bind address for Studio Bridge (keep loopback-only) |
| `VITE_STUDIO_BRIDGE_URL` | `http://127.0.0.1:17373` | Bridge base URL consumed by the React SPA |
| `H3_ENGINE_URL` | `http://127.0.0.1:8199` | Optional L3 H3 Engine endpoint; offline state never blocks cloud/project features |
| `H3_ENGINE_DIR` | *(empty)* | Optional local H3 Engine directory for launcher auto-start |
| `H3_ENGINE_PYTHON` | *(empty)* | Optional Python binary path for launching local H3 Engine |
| `WORKBENCH_AGENT_PORT` | `17371` | Optional local `canvas-agent` HTTP/MCP port |
| `CANVAS_AGENT_DEFAULT_MODEL` | `gpt-6.2-astra` | Optional default model ID for Canvas Agent |
| `CANVAS_AGENT_DEFAULT_EFFORT` | `medium` | Optional default reasoning effort (`low` / `medium` / `high`) |

---

## 5. Repository Layout & Git Ignore Boundaries

```text
aigc-director-workbench/
├── bridge/                  # Zero-dependency Node 24 TypeScript Studio Bridge (:17373) + 7 tests
├── web/
│   ├── src/studio-ext/      # Isolated director workbench UI, stores, schema helpers, Shot Board
│   ├── tests/studio-ext/    # 9 isolated unit tests (node:test)
│   └── src/                 # Upstream infinite-canvas frontend (minimal hook points)
├── canvas-agent/            # Upstream local Codex / Claude MCP agent bridge
├── canvas-proxy/            # Upstream local HTTP/SSE forwarder
├── plugins/                 # Upstream canvas node plugin SDK & Codex app plugin
├── docs/                    # HANDOFF.md, ADR-0001..0004, v1 Spec, upstream docs site
├── scripts/
│   ├── health-check.ps1     # Toolchain, service identity, isolated tests & hygiene runner
│   └── check_hygiene.py     # Portable zero-dependency secret/path/size hygiene gate
├── start-workbench.ps1      # Windows launcher with port-owner safety checks
├── stop-workbench.ps1       # Graceful PID-scoped shutdown
├── .env.example             # Placeholder environment template
└── t3.example.json          # Placeholder T3 Code quick-script manifest
```

**Never commit** `.env`, `node_modules/`, `**/dist/`, `.workbench-runtime.json`, `.workbench-logs/`, `demo_studio/`, `data/`, `t3.json`, `*.db`, `*.sqlite*`, `*.key`, `*.pem`, `*cookie*`, or `*.log`.

---

## 6. API & CLI Cookbook

- **Health & Projects**: `GET /api/health`, `GET|POST /api/projects`, `POST /api/projects/active`
- **Assets & Range Stream**: `GET /api/projects/:id/assets`, `POST .../assets/upload`, `PUT|DELETE .../assets/file`, `GET .../file?relPath=...`
- **Canvases & Video Cards**: `GET|POST /api/projects/:id/canvases`, `GET|PUT|DELETE .../canvases/:cid`, `GET|POST /api/projects/:id/cards`, `POST .../cards/:cardId/dispatch`
- **Candidate Lifecycle & Shot Board**: `POST .../candidates/:candId/{sync,complete,fail,adopt,reject,restore,upscale}`, `GET /api/projects/:id/shots`
- **Engine Profiles & Image Dispatch**: `GET /api/engine/profiles`, `POST /api/engine/profiles/reload`, `POST /api/engine/image-dispatch`

```powershell
# Offline verification suite (tests + hygiene scanner)
pwsh -NoProfile -ExecutionPolicy Bypass -File .\scripts\health-check.ps1 -Offline

# Restart workbench without opening browser or starting optional services
pwsh -NoProfile -ExecutionPolicy Bypass -File .\start-workbench.ps1 -Restart -NoBrowser -SkipEngine -SkipAgent
```

---

## 7. Development, Security & Known Limits

### Pre-PR Verification Gates

```bash
node --test bridge/tests/bridge.test.ts bridge/tests/e2e-journey.test.ts
node --test web/tests/studio-ext/agent-defaults.test.ts web/tests/studio-ext/schema-and-cards.test.ts
python scripts/check_hygiene.py --root .
gitleaks detect --no-git --source . --redact
```

### Security & Known Limits

- **Loopback Only**: Studio Bridge reads/writes `$AIGC_STUDIO_ROOT` without multi-tenant auth. Never bind it to `0.0.0.0` or expose it to public networks.
- **Browser API Keys & Remote Plugins**: Cloud API keys stay in local browser storage; install third-party canvas node plugins only from trusted sources (see [`SECURITY.md`](./SECURITY.md)).
- **External Engine Decoupling**: This repository does not bundle GPU weights, ComfyUI custom nodes, or the optional Python `h3-engine` backend.
- **Launcher OS Scope**: `start-workbench.ps1` / `stop-workbench.ps1` target Windows PowerShell / `pwsh`; macOS and Linux users can start Bridge and Vite directly via Node/npm.
- **Phase 2 Roadmap**: One-click staged canvas layout (references / keyframes / video cards), project-level Director Memo & prompt recipes, and deeper `canvas-agent` MCP integration with disk-backed Video Cards.

---

## 8. Documentation Index & License

- [GLOSSARY.md](./GLOSSARY.md) · [docs/HANDOFF.md](./docs/HANDOFF.md) · [docs/spec/aigc-workbench-v1.md](./docs/spec/aigc-workbench-v1.md) · [docs/adr/](./docs/adr/) · [AGENTS.md](./AGENTS.md) · [CONTRIBUTING.md](./CONTRIBUTING.md) · [CHANGELOG.md](./CHANGELOG.md)

Licensed under the [MIT License](./LICENSE):
- Original upstream work: `Copyright (c) 2026 basketikun` ([basketikun/infinite-canvas](https://github.com/basketikun/infinite-canvas)).
- Director Workbench extensions: `Copyright (c) 2026 HeLilyian3126`.
