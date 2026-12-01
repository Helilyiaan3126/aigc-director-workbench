---
status: accepted
---

# Profile Schema-Driven Dynamic Card Shell

Different local ComfyUI workflows require different reference inputs and parameters (for example, 4-image Ref2VA, 1-image FL2VA first-frame lock, 0-image text-to-image, or 1-video RelayVSR 2K upscale). Hardcoding one giant uniform form causes post-submit validation errors, while auto-parsing arbitrary ComfyUI node graphs into UI is brittle and leaks low-level node noise. We adopt a middle ground: the frontend renders a **uniform card shell** (dual-column prompts, candidate strip, adopt/reject, frozen provenance, reroll), while the card's **input slots and parameter controls are dynamically driven by a declarative Profile Schema** (`profile.json` paired with `*.api.json`) returned by `h3-engine`'s `/api/profiles`.

## Considered Options

- Fixed unified frontend card with static reference slots and post-submit backend error messages.
- Direct frontend parsing of raw ComfyUI UI/API JSON graphs to infer arbitrary widgets.
- Uniform card shell + declarative `Profile Schema` (`slots`, `params`, validation hints) maintained beside each `*.api.json` workflow in the engine.

## Consequences

- Agents can author and register new ComfyUI workflows (`*.api.json` + `profile.json`) following engine rules, and the workbench automatically exposes the exact reference slot count and valid controls on reload with zero frontend code changes.
- Frontend prevents invalid inputs upfront via Schema while `h3-engine` still enforces authoritative validation on compile.
