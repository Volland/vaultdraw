# Vaultdraw

Edit Obsidian Excalidraw drawings in VS Code and connect them to [Typed Graph](https://github.com/Volland/typedgraph).

[How it works](https://volland.github.io/vaultdraw/)

## Use
- `*.excalidraw.md` files open as drawings. For other drawing files use **Vaultdraw: Open as Drawing**.
- Select a shape and choose **Link shape…** to point it at a note, heading or code symbol.
- In a project with a `tg.md/` or `lat.md/` folder: draw an arrow between two linked shapes, select it, and choose **Make typed edge…**. Badges show drift and broken links.

## Cards

Select a shape linked to a note or code and choose **Show as card** to read the section or symbol inside it; **Show as box** turns it back. The drawing stores only the link, as an Obsidian embed. Click the middle of a card to scroll it. Cards are larger than boxes, so you may need to move neighbours apart, and are not scrolled in an export.

## Mermaid

**Mermaid to Excalidraw** in the toolbar's extra tools opens a panel that turns Mermaid text into ordinary shapes. Diagram types that only convert to a picture are inserted as a picture. A Mermaid block inside a note card is drawn as a diagram.

## Pictures

Paste or drop a picture, or choose **Insert picture…**. It is saved as a file in the folder Obsidian's settings name for attachments, or beside the drawing, and embedded by name. Deleting it from the drawing leaves the file.

## Formulas

Formulas made in Obsidian are shown and exported. **Insert formula…** takes LaTeX, previews it and saves it as Obsidian does, with no image file. To change one, delete it and insert it again.

## Negated edges

In **Make typed edge…**, choose **Negate a relation…** to write `-type::`, a disagreement. The arrow turns red and dashed.

## Export

**Vaultdraw: Export as PNG** or **Export as SVG** writes the whole drawing with the content of its cards. Some desktop vector editors cannot show cards in SVG; use PNG there.

## The Vaultdraw tab

The tab in the activity bar has four lists:

- **Drawings:** every `*.excalidraw.md` file in the workspace.
- **Problems:** links to files that do not exist and, with `tg`, drift, check findings and arrows whose edge is gone. Clicking one opens the drawing at that shape.
- **This drawing:** the links and typed edges of the open drawing.
- **Appears in drawings:** the drawings that link to the file you have open.

The tab only reads. A missing heading or code symbol inside an existing file is not detected without `tg`.

## Dashboards

**Vaultdraw: New Dashboard** (also a button in the Drawings list) draws the result of a graph query: a linked box for each node and a labelled arrow for each relation. Pick a ready-made query, everything around the open file, or write your own openCypher.

**Refresh dashboard** runs the query again. Your positions and hand-drawn additions stay, new nodes appear below, vanished ones turn dashed, and what you deleted stays deleted. Deleting a generated arrow never edits your notes. A query returning more than 50 nodes is refused. Needs `tg`.

From a script or CI, `tg dashboard <file> --write` creates or refreshes the same drawing. It needs Typed Graph 0.47.0 or later.

## Current limits
- Cards, pasted pictures, inserted formulas and converted Mermaid shapes have not yet been checked in Obsidian.
- Promoting an arrow that starts at code, removing an edge, and keeping a drawing inside `tg.md/` need Typed Graph 0.46.0 or later (`npm install -g @typedgraph/cli`). With an older `tg` you get the line to copy, and `tg check` fails on such a drawing. To use a build from source instead, set `vaultdraw.tgPath` to its `packages/cli/dist/tg.mjs`.
- Formulas inside note cards are not typeset, and Obsidian's LaTeX macros are not loaded.
- VS Code save settings such as `files.insertFinalNewline` also apply to drawings.

## Develop
    npm install
    npm test            # unit and tg integration tests
    npm run test:vscode # opens a throwaway VS Code window
    npm run build

To try it, build and run `code --extensionDevelopmentPath="$PWD"` to try it.

## Credits
Format code adapted from [vsidian-excalidraw](https://github.com/ONEGAYI/vsidian-excalidraw) (MIT). Editor: [`@zsviczian/excalidraw`](https://www.npmjs.com/package/@zsviczian/excalidraw) (MIT). Mermaid: [`@excalidraw/mermaid-to-excalidraw`](https://www.npmjs.com/package/@excalidraw/mermaid-to-excalidraw) and [`pele`](https://github.com/obsidianmd/pele) (MIT). Formulas: [MathJax](https://www.mathjax.org) (Apache-2.0). MIT licensed.
