# Vaultdraw export design

A drawing can be exported to PNG or SVG with the content of its cards.

## Goals
Share a board with someone who has no repository.

## Non-goals
Exporting a selection, PDF, headless export without the editor, scrolling content: a card shows what fits in its box.

## Approaches
- **Canvas export with card HTML laid over it** in `foreignObject`. Looks like the screen. Picked.
- **Cards turned into plain canvas text before export.** Opens in every SVG viewer, but loses headings, lists, tables and diagrams.

## How
- **Vaultdraw: Export as PNG** and **Export as SVG** ask where to save, next to the drawing by default.
- The webview draws the file, because only it can render shapes; the extension writes it.
- PNG is the same SVG painted at twice the size.
- The canvas menu's own save and export entries are hidden, because downloads do not work in a VS Code webview.

## Limits
An SVG viewer without `foreignObject` support, such as some desktop vector editors, shows cards empty. PNG does not have this limit.
