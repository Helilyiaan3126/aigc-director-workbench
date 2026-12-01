# AIGC Director Workbench Glossary

A local-first visual production control center built on top of `basketikun/infinite-canvas` (MIT) that manages disk-backed AIGC projects under `$AIGC_STUDIO_ROOT`, bridges browser workflows to the local filesystem, and dispatches schema-driven generation jobs to local ComfyUI engines (`h3-engine`) alongside cloud APIs.

## Language

### Project & Storage

**Project**:
A self-contained production unit backed by a physical directory under `<AIGC_STUDIO_ROOT>/projects/<project_id>/`, owning its assets, documents, canvases, video cards, shots, outputs, and `.workbench/` metadata.
_Avoid_: Workspace, folder, canvas project, album

**Active Project**:
The single Project currently selected across the workbench and synchronized bidirectionally with `<AIGC_STUDIO_ROOT>/studio.json` (`active_project`).
_Avoid_: Current workspace, default canvas

**Project Asset**:
A real file living inside a Project's disk directories (`assets/`, `docs/`, `outputs/`), indexed live by the Studio Bridge rather than stored exclusively in browser IndexedDB.
_Avoid_: Upload cache, favorite, local blob

**Global Asset**:
A cross-project reusable text, image, or video item stored outside any single Project for shared personal reference across productions.
_Avoid_: Project asset, shared folder

**Canvas**:
A freeform 2D spatial board belonging to one Project (one Project may own multiple Canvases) that arranges assets, notes, and generation cards and stores its layout under `<project>/.workbench/canvases/`.
_Avoid_: Project, workspace

### Production & Cards

**Shot**:
An optional, ordered production slot within a Project identified by `shot_id` (for example `S01`–`S20`) that aggregates linked Video Cards in the Shot Board for director-level progress tracking.
_Avoid_: Take, clip, node

**Shot Board**:
The per-Project ordered grid view ("产物平铺 / 分镜看板") listing Shots by `shot_id` with current status, Adopted Candidate preview, candidate count, and canvas jump actions.
_Avoid_: Gallery, asset list, history panel

**Video Card**:
The single authoritative generation entity shared by both a `/canvas` video node and the `/video` workbench view, holding dual-column prompts, selected Engine Profile, live slot bindings, parameter values, and all Candidates produced for that card.
_Avoid_: Generation log, task item, node-only card

**Primary Prompt**:
The authoritative prompt field ("生成正文") sent verbatim to the target model or engine, written in whichever language that Engine Profile expects (Chinese or English).
_Avoid_: English-only prompt, draft note

**Reference Translation**:
The companion review field ("中文对照 / 导演备注") paired beside the Primary Prompt for human review, Chinese translation of English prompts, or director notes; never replaces the Primary Prompt unless explicitly copied.
_Avoid_: System prompt, negative prompt

**Candidate**:
A single generated video result (or pending/failed attempt) produced by running or rerolling a Video Card, attached permanently to that card's candidate strip.
_Avoid_: Version, revision, log row

**Adopted Candidate**:
The single Candidate currently marked as the locked final pick ("采用 / 定稿") for a Video Card (at most one per Video Card), surfaced as that Shot's representative output on the Shot Board.
_Avoid_: Approved batch, published video

**Rejected Candidate**:
A Candidate hidden from the default card view ("淘汰") while keeping its `.mp4` file and Frozen Run intact on disk so the user can inspect or re-adopt it later.
_Avoid_: Deleted video, archived file

### Provenance & Execution

**Frozen Run**:
An immutable provenance snapshot ("冻结溯源 / 本次输入") captured at job submission time, recording the exact Primary Prompt, Reference Translation, Engine Profile, parameters, actual seed, and content-addressed Frozen Blobs actually fed to the model.
_Avoid_: Live card state, draft snapshot

**Frozen Blob**:
A deduplicated copy or hardlink of a reference media file stored by SHA-256 hash under `<project>/.workbench/frozen-blobs/<sha256>.<ext>` so later in-place file replacement or deletion never alters a Frozen Run's visual history.
_Avoid_: Thumbnail cache, IndexedDB blob

**Engine Profile**:
A registered local ComfyUI pipeline exposed by the H3 Engine, consisting of an executable `*.api.json` workflow graph and a declarative `profile.json` capability manifest.
_Avoid_: Raw ComfyUI workflow, preset, model channel

**Profile Schema**:
The declarative contract returned by an Engine Profile specifying its media kind, typed input slots (count, labels, required/optional), allowed parameter controls, and front-end validation hints so the uniform card shell renders exact inputs without frontend code changes.
_Avoid_: Node graph, UI JSON, hardcoded form

**Studio Bridge**:
The lightweight local TypeScript service inside `bridge/` that mediates between the browser SPA, the `$AIGC_STUDIO_ROOT` filesystem, `.workbench/` JSON state, Frozen Blobs, and local execution engines.
_Avoid_: H3 Engine, ComfyUI server, CORS proxy

**H3 Engine**:
The stateless local compilation and execution service configured via `H3_ENGINE_URL` (default `http://127.0.0.1:8199`) that holds Engine Profiles, validates parameters, compiles Shot Specs into ComfyUI API graphs, enforces single-GPU serialization, and runs generation or 2K upscaling.
_Avoid_: Studio Bridge, workbench backend
