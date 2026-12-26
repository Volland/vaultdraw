---
type: Constraint
source: Obsidian Excalidraw plugin 2.30.1, observed by saving a test drawing on 2026-12-26
---
# Constraints

Behaviour of other tools that Vaultdraw has to live with.

## Obsidian rewrites drawings when it saves

On save, Obsidian keeps element links and `customData` but adds its own `customData` keys, compresses plain JSON and writes arrow bindings in a newer form.

- constrains:: [[decisions#Graph features target the tg.md folder first]] {note: "drawings are shared with Obsidian"}

Vaultdraw must therefore merge into `customData` and never replace it. Bindings come back as `mode` and `fixedPoint` rather than `focus` and `gap`, so the editor must read both. Checked in Obsidian on one uncompressed drawing only; the compressed, formula, image and body-text drawings have not been saved there yet.
