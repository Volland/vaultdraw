# Vaultdraw

Edit Obsidian Excalidraw drawings in VS Code and connect them to [Typed Graph](https://github.com/Volland/typedgraph).

## Use
- `*.excalidraw.md` files open as drawings. For other drawing files use **Vaultdraw: Open as Drawing**.
- Select a shape and choose **Link shape…** to point it at a note, heading or code symbol.
- In a project with a `tg.md/` or `lat.md/` folder: draw an arrow between two linked shapes, select it, and choose **Make typed edge…**. Badges show drift and broken links.

## Current limits
- Promoting an arrow that starts at code, removing an edge, and keeping a drawing inside `tg.md/` need Typed Graph 0.46.0 or later (`npm install -g @typedgraph/cli`). With an older `tg` you get the line to copy, and `tg check` fails on such a drawing. To use a build from source instead, set `vaultdraw.tgPath` to its `packages/cli/dist/tg.mjs`.
- Formulas are kept in the file but not rendered, and images cannot be added.
- VS Code save settings such as `files.insertFinalNewline` also apply to drawings.

## Develop
    npm install
    npm test            # unit and tg integration tests
    npm run test:vscode # opens a throwaway VS Code window
    npm run build

To try it, build and run `code --extensionDevelopmentPath="$PWD"` to try it.

## Credits
Format code adapted from [vsidian-excalidraw](https://github.com/ONEGAYI/vsidian-excalidraw) (MIT). Editor: [`@zsviczian/excalidraw`](https://www.npmjs.com/package/@zsviczian/excalidraw) (MIT). MIT licensed.
