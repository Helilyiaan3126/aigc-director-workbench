---
status: accepted
---

# Three-Tier Decoupling with Local Studio Bridge

`infinite-canvas` is a static browser SPA with no direct filesystem access, while `$AIGC_STUDIO_ROOT` holds disk-backed production projects and `h3-engine` (`$H3_ENGINE_URL`, default `:8199`) is a stateless ComfyUI compiler/executor. Rather than merging project management into `h3-engine` or keeping projects trapped inside browser IndexedDB, we split responsibilities into three decoupled tiers: `$AIGC_STUDIO_ROOT` (project disk source of truth), `aigc-director-workbench` (SPA + lightweight Node/TypeScript Studio Bridge on port `17373`), and `h3-engine` (`8199`, pure workflow compilation and GPU execution).

## Considered Options

- Fold project folders, canvas JSON, assets, and provenance directly into `h3-engine` (Python monolith).
- Keep `infinite-canvas` purely in IndexedDB with manual import/export.
- Add a thin TypeScript Studio Bridge inside `bridge/` running directly on Node 24's native TypeScript runtime, sharing TypeScript domain types with `web/`.

## Consequences

- `h3-engine` stays physically isolated from project state, canvas layout, and candidate management.
- `aigc-director-workbench` uses one language (TypeScript) across frontend and Studio Bridge and isolates fork extensions under `web/src/studio-ext/` and `bridge/` to preserve upstream compatibility.
- Upstream cloud APIs (OpenAI, Gemini, Grok, NewAPI, etc.) continue working side-by-side with local Engine Profiles.
