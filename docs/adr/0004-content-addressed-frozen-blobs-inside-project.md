---
status: accepted
---

# Project-Local JSON State and Content-Addressed Frozen Blobs

Each Project must remain self-contained and portable as a single folder under `<AIGC_STUDIO_ROOT>/projects/<project_id>/`, and historical Frozen Runs must remain visually accurate even if a user later replaces a reference image in place (for example, redrawing `char_hero_ref.png`). Therefore, all workbench metadata lives inside `<project>/.workbench/` as human-readable JSON (`project.json`, `canvases/`, `cards/`), and every generation submission snapshots its actual reference media by SHA-256 hash into `<project>/.workbench/frozen-blobs/<sha256>.<ext>`.

## Considered Options

- Store all projects in one global SQLite database or browser IndexedDB.
- Store only relative file paths in Frozen Runs without snapshotting file bytes.
- Store readable per-project JSON plus deduplicated SHA-256 Frozen Blobs inside `<project>/.workbench/`.

## Consequences

- Copying, backing up, or archiving a Project folder preserves its canvases, dual-column prompts, candidate history, and exact visual provenance without database lock issues.
- Reusing the same reference image across 100 runs stores only one blob on disk, while replacing or deleting the live Project Asset never mutates historical Frozen Runs.
