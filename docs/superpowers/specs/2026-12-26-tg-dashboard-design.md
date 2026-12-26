# tg dashboard design

`tg dashboard` creates or refreshes a dashboard drawing without an editor, so a script or CI can keep one current.

## Goals
Same file as Vaultdraw writes. Preview first, write only when asked.

## Non-goals
Rendering pictures, watching for changes, replacing Vaultdraw's own refresh (it must keep unsaved edits and undo).

## Approaches
- **A command in Typed Graph** with its own copy of the dashboard and drawing-format code. Picked.
- **A command shipped by Vaultdraw.** No copy, but users of `tg` would need the extension's repository.
- **A shared package.** No copy, but it needs a third thing to publish for about 400 lines.

## How
- `tg dashboard <file> [--query <cypher>] [--title <text>] [--write] [--base <hash>]`.
- A new or empty file needs `--query`. An existing dashboard uses its stored query; anything else is left alone.
- Exit codes follow `tg link`: 0 written, previewed or up to date; 1 the file changed since the preview; 2 bad input.
- Vaultdraw and Typed Graph test against the same fixture result, so the two copies cannot drift unnoticed.
