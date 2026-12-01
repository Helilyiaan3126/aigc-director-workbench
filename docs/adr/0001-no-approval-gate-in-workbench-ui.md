---
status: accepted
---

# No Approval Gate in Workbench UI

Earlier first-generation local workbenches enforced a mandatory per-version approval step before dispatching video generation, which caused repeated friction during interactive human iteration. In `aigc-director-workbench`, the canvas and `/video` UI will **not** enforce any built-in approval gate: clicking Generate or Reroll dispatches immediately.

## Considered Options

- Keep the UI approval button and require re-approval on every edit.
- Remove the UI gate and let Studio Bridge auto-sequence `compile → approve → run` for interactive user triggers while leaving `h3-engine`'s existing HTTP contract intact.

## Consequences

- Pre-shoot prompt/reference discipline when an Agent populates the canvas remains an Agent-side responsibility, not a blocking frontend control.
- `h3-engine` (`$H3_ENGINE_URL`, default `:8199`) keeps its existing `409` gate on `/api/batches/<id>/run` so CLI and Agent workflows under `$AIGC_STUDIO_ROOT` remain unbroken, while Studio Bridge performs `compile → approve → run` transparently on user-initiated workbench dispatches.
