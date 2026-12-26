# Vaultdraw formulas design

Formulas made in Obsidian are shown and exported, and new ones can be inserted.

## Goals
A drawing with formulas looks the same in VS Code as in Obsidian, and adding a formula does not need Obsidian.

## Non-goals
Editing a formula's LaTeX (delete it and insert it again), formulas inside note cards or ordinary text, LaTeX packages or macros configured in Obsidian.

## Storage
As the Obsidian Excalidraw plugin does it: an image element, and one line `fileId: $$latex$$` under `## Embedded Files`. No image is stored in the drawing or the vault.

## Approaches
- **MathJax in the webview, drawn as an SVG picture.** Works on the canvas and in PNG and SVG export with no new path through the editor. Adds a large library, loaded only when a formula is needed. Picked.
- **MathJax in the extension host.** Keeps the webview small, but inserting and previewing need a round trip and new messages.
- **KaTeX.** Smaller, but it produces HTML and fonts, which the canvas cannot take as a picture.

## How
- **Library:** `mathjax-full` 3 with SVG output and glyphs as paths, so the picture needs no fonts. Imported on first use, so drawings without formulas do not load it.
- **Show:** the load message carries `formulas: { id, latex }[]`. The webview renders each and adds it as a file under that id. The element keeps its own size. Opening writes nothing.
- **Insert:** **Insert formula…** opens a small panel like the Mermaid one: a LaTeX box, a live preview, an error line. Insert is off while the LaTeX does not render. The new shape is sized so the formula matches 20 px text.
- **Save:** the rendered SVG carries its LaTeX in an attribute. When the canvas reports a new picture that has it, the editor writes the `$$…$$` line and no file. This also holds for a formula pasted from another drawing.
- **One line:** line breaks become spaces. LaTeX containing `$$` or an unescaped `%` is refused, because it would not survive on one line. A formula pasted from another drawing that cannot fit is saved as a picture instead, with a warning.
- **Errors:** a formula that fails to render is drawn as its LaTeX source in red. The file is left as it is.
- **Undo:** removes the shape and its line, as for pictures.
- **Look:** drawn in the default stroke colour, and readable in the dark theme.

## Tests
- Unit: reading `$$…$$` records from the Obsidian-made fixture; writing one; a formula is never saved as a file.
- VS Code test: insert a formula, undo, redo, export PNG and SVG.
- Browser check: a formula from Obsidian appears on open and the file is unchanged.

## To check while building
- How Obsidian writes a formula with several lines, so reading it works.
- That Obsidian shows a formula inserted here. Not verified until someone opens one.
