# Vaultdraw phase 1 design

A VS Code extension that edits Obsidian Excalidraw drawings in place and connects their shapes to Typed Graph, so a drawing shows which parts have drifted.

Status: written after the owner asked to proceed to implementation; not separately reviewed. Decisions and their rejected options are in `tg.md/decisions.md`.

## Goals
Safe editing; links from shapes to notes, headings and code; arrows promoted to typed edges; drift and check badges.

## Non-goals
Script execution, collaboration, PDF embedding, AI generation, a general Markdown editor, dashboards (phase 2).

## Failure conditions
A user's note is damaged; drawing needs `tg`; ordinary `.md` files are taken over.

## Approaches
- **Editor package.** `@excalidraw/excalidraw` 0.18.1 has no trace of the arrow binding form Obsidian now writes. `@zsviczian/excalidraw` (MIT) does. Picked the fork.
- **Format code.** Reuse Vsidian's (MIT) or write our own. Picked reuse, with its notice.
- **Sync.** The text document is the truth and the webview sends element patches. Picked over a binary custom editor so VS Code owns save and undo.

## Parts
- `format/`: parse and patch `.excalidraw.md`; pure.
- `links/`: parse and match link targets; pure.
- `graph/`: `tg` behind a provider, with a null provider; badge and promotion rules; pure apart from the process runner.
- `editor/`: VS Code custom editor, link resolution, promotion flow.
- `webview/`: Excalidraw, badges, buttons.

## Waiting on Typed Graph
Drawing-aware checking, `tg link` from a code symbol, and `tg unlink`. Vaultdraw detects their absence and says so; it never writes graph lines itself.
