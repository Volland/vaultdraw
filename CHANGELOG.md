# Changelog

## 0.5.0 — 2026-12-26

- Formulas made in Obsidian are shown and exported, and **Insert formula…** adds new ones.

## 0.4.0 — 2026-12-26

- Pictures: paste or drop them, or choose **Insert picture…**; they are saved as files and embedded as Obsidian does it. Mermaid diagrams that convert to a picture can now be inserted.
- Negated edges: turn an arrow into `-type::`, drawn red and dashed. Dashboards show them too.
- Export as PNG or SVG, including the content of cards.
- With Typed Graph 0.47.0 or later, `tg dashboard` creates and refreshes dashboards from the command line.

## 0.3.0 — 2026-12-26

- Mermaid: convert Mermaid text into shapes, and draw Mermaid blocks in note cards.
- Cards: show a linked note section or code symbol inside a shape, stored as an Obsidian embed.

## 0.2.0 — 2026-12-26

- Dashboards: draw the result of a graph query and refresh it in place.
- Fixed: clicking a problem, or a drawing under "Appears in drawings", did not jump to the shape.
- Fixed: links into `.mts` and `.cts` files are read as code links.

## 0.1.2 — 2026-12-26

- New extension icon, the same as on the website.

## 0.1.1 — 2026-12-26

- **Make typed edge** no longer fails with "Cannot read properties of null" on an ontology with relations that take any type.
- Drawings inside `tg.md/` or `lat.md/` find the project root, so code links open and code arrows can be promoted.
- When a promoted arrow is deleted, the default choice now keeps the edge in your source.

## 0.1.0 — 2026-12-26

First release.

- Edit Obsidian Excalidraw drawings in place. Opening a drawing changes nothing, and an edit changes only what it touches.
- Link shapes to notes, headings and code symbols.
- Turn an arrow between two linked shapes into a Typed Graph edge, after you confirm the line.
- Badges on shapes with drift or check findings.
- A Vaultdraw tab with all drawings, their problems, the open drawing's links, and the drawings that link to the open file.
