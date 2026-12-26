# Vaultdraw cards design

A shape that links to a note or code can be shown as a card with the content inside it, stored so the Obsidian Excalidraw plugin keeps opening the same file.

## Goals
Read a decision or its code without leaving the board. Never break the drawing for Obsidian.

## Non-goals
Editing inside a card, web embeds, rendering Obsidian's image-style Markdown embeds, card content in PNG export.

## Approaches
- **Live card.** An `embeddable` element whose link is the wiki link; content is read on open. Picked.
- **Text snapshot.** Copy the first paragraph into the box. Smaller, but goes stale.

## How
- The file holds only the element and its link, under `## Element Links`. No file content is stored.
- Boxes stay the default. **Show as card** and **Show as box** switch one shape, keeping its id, link and arrows.
- The extension reads the section or symbol and sends it to the webview. Markdown is rendered by VS Code's built-in renderer and reduced to an allow-list of tags.

## Not yet verified
Obsidian has not opened a card made here: how it renders one, above all a code link, and what it rewrites on save.
