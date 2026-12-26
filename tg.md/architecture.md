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

## Website

A single static page in `site/` explains how Vaultdraw works, and a GitHub Actions workflow publishes it to GitHub Pages on every push that changes it.

It has no build step and loads nothing from other hosts. Its screenshots come from a real run, so retake them when the interface changes. The logo is original artwork, not the Obsidian, Excalidraw or VS Code marks.
