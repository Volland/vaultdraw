---
type: Concept
---
# Architecture

How the extension is split, and which side owns what.

## Text document is the truth

The drawing's text document holds the state; the webview sends element patches and reloads on any change it did not make.

This lets VS Code own saving and undo. A patch counts only after a user action, so fonts loading in the webview never writes to the file.

## Modules

`format` parses and patches drawings, `links` reads link targets, `graph` talks to `tg`, `editor` is the VS Code side and `webview` draws.

`format`, `links` and `graph` import nothing from VS Code. A drawing's project is the nearest folder above it that holds a `tg.md/`, `lat.md/` or `.tg/` directory; the docs index file `tg.md/tg.md` shares that name and does not count. Edges are read with `tg cypher` because `tg edges` covers code annotations only. A journal records which changes wrote or removed an edge, so only their undo and redo touch the graph.

## Dashboards are patches

A dashboard is an ordinary drawing whose title element holds the query and the ids already seen; creating and refreshing it are both one drawing patch.

It serves [[requirements#Living dashboards]]. Generated shapes carry the node or relation they stand for in `customData`, which is what refresh matches on. The seen ids are how a deleted shape stays deleted. Refresh goes through the same edit path as hand changes, so one undo takes it back, and it runs only on request.

## Cards

`graph/cards` switches a shape between box and card as one patch; `editor/cards` reads what each link holds and the webview draws it.

It serves [[requirements#Cards]]. Arrow ends move with the card's sides, because a drawing does not re-route them when it loads. A note is cut at its Mermaid blocks, which the webview draws as images. Note HTML comes from VS Code's Markdown renderer and is reduced to plain formatting tags before it is shown.

## Pictures and export

The webview sends a new picture's data with the patch that adds it, and draws exports; the editor writes both kinds of file.

It serves [[requirements#Images]] and [[requirements#Export]]. `links/pictures` is the browser side and `links/attachments` the Node side, because the webview is bundled without Node. A picture can arrive after its patch window closed, so a change with unsaved picture data counts as a user change. The canvas's image menu calls into an Obsidian host, so it is hidden and Vaultdraw has its own picture chooser.

## Formulas

`links/formulas` says what a formula line may hold, `format` reads and writes it, and `webview/formula` draws it.

The load message carries each formula's LaTeX beside the scene. The pictures are added to the canvas afterwards, which changes no element and so writes nothing; an export waits for them. MathJax's files are imported through one local module, and the build defines MathJax's version, without which it fails in a browser.

Each formula gets its own MathJax document, so labels and `\def` do not carry over. Attribute escaping is turned on in MathJax's adaptor, which otherwise writes `href` and `style` as they are and can produce an SVG that does not parse.

## Website

A single static page in `site/` explains how Vaultdraw works, and a GitHub Actions workflow publishes it to GitHub Pages on every push that changes it.

It has no build step and loads nothing from other hosts. Its screenshots come from real runs (the cards, export and formula ones from the built webview in a browser, with sample content), so retake them when the interface changes. The logo is original artwork, not the Obsidian, Excalidraw or VS Code marks.

## Extension test

`npm run test:vscode` drives the real editor in a throwaway VS Code window, sending the messages the webview would send instead of clicking.

It runs VS Code's `undo` and `redo` commands, which act on whatever has keyboard focus. The test focuses the drawing first, because a chat or search box that has focus takes the command and the drawing never changes. A real Ctrl+Z comes from the drawing itself.
