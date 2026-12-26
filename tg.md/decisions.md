---
type: Decision
---
# Decisions

Choices made for Vaultdraw, with their reasons and the alternatives rejected.

## Graph features target the tg.md folder first

Drift badges and typed edges work first for drawings in a repo's `tg.md/` folder. Plain editing and note links work in any folder.

The graph features need code and git history next to the drawing.

<option id="tg-folder" outcome="chosen">

Drawings live in the repo's `tg.md/` folder.

</option>

<option id="vault-first" outcome="deferred">

Drawings live in an Obsidian vault with the code elsewhere. It needs a way to find the repo.

</option>

<option id="both-at-once" outcome="rejected">

Support both from the start. It doubles link resolution before either is proven.

</option>

<consequence kind="risk">

In `tg` 0.45.0 a drawing in the docs folder fails `tg check`, and edge syntax typed as drawing text becomes a real edge.

</consequence>

## Typed Graph reads a drawing as one node

A drawing in `tg.md/` is one graph node. Its links are checked, but its contents never create edges. Typed Graph does this from 0.46.0.

- motivated_by:: [[decisions#Graph features target the tg.md folder first]]

A file with `excalidraw-plugin` in its frontmatter is a drawing. It is exempt from section-structure rules and may be typed `Drawing`. Drawings may later serve as dashboards and graph views of the docs.

<option id="drawing-aware" outcome="chosen">

Typed Graph recognizes drawings as above.

</option>

<option id="ignore-drawings" outcome="rejected">

Typed Graph skips drawings entirely, so broken shape links go unnoticed and drawings cannot be queried.

</option>

<option id="outside-folder" outcome="rejected">

Keep drawings outside `tg.md/`. It reverses the folder choice.

</option>

## Dashboards are refreshable drawings in phase 2

A dashboard drawing remembers its query, and a manual refresh adds new nodes and marks vanished ones while keeping hand layout. Phase 1 scope is unchanged.

- motivated_by:: [[decisions#Typed Graph reads a drawing as one node]]

Phase 1 only has to preserve `customData`, where the query would live.

Built after phase 1, in Vaultdraw first; `graph/dashboard` imports no VS Code code, so it can move into Typed Graph as a `tg` command later.

<option id="refreshable" outcome="chosen">

Refresh on request and keep positions and hand-drawn additions.

</option>

<option id="snapshot" outcome="rejected">

Place query results once. New nodes never appear.

</option>

<option id="generated" outcome="rejected">

Rebuild the canvas on every open. It loses layout and changes the file on open.

</option>

## tg link writes code comments

Arrows from code symbols are promoted in one click: `tg link` is extended to write `@tg:` comments, so all graph writes stay in Typed Graph. Typed Graph does this from 0.46.0.

`implements` starts at code, so without this the most natural arrow could not be promoted. The work covers comment syntax per language and placement above the declaration, and it comes before code arrows can be promoted in phase 1.

<option id="extend-tg-link" outcome="chosen">

Extend `tg link` to take a code symbol as the source.

</option>

<option id="copy-comment" outcome="rejected">

Show the comment for the user to paste.

</option>

<option id="docs-only" outcome="rejected">

Promote only arrows that start at a `tg.md/` section.

</option>

## tg unlink removes edges in phase 1

Typed Graph gains `tg unlink`, which removes a typed edge from a doc section or an `@tg:` comment with the same preview and `--base` check as `tg link`. It ships in 0.46.0.

- motivated_by:: [[decisions#tg link writes code comments]]

Deleting a promoted arrow asks whether to remove the edge too, and defaults to removing only the drawing, so "Keep the edge" is the first button and Enter leaves the source alone. Moving an arrow previews the removal and the addition together.

<option id="add-unlink" outcome="chosen">

Add `tg unlink` and use it from Vaultdraw.

</option>

<option id="hand-delete" outcome="rejected">

Open the file and let the user delete the line. The drawing and graph disagree until they do.

</option>

## Undo reverts the arrow and its edge together

Ctrl+Z after a promotion returns the arrow to ink and removes the edge, and redo restores both. Only the one edge line changes, never the rest of the file.

- motivated_by:: [[decisions#tg unlink removes edges in phase 1]]

If the edge line can no longer be matched, or its file has unsaved edits, Vaultdraw leaves the file alone and says so. Closing a drawing without saving keeps the edge, and promoting the arrow again reconnects it.

<option id="revert-both" outcome="chosen">

One undo covers the drawing and the edge.

</option>

<option id="drawing-only" outcome="rejected">

Undo only the drawing and offer to remove the edge.

</option>

## Negated edges and relation lists in phase 1

Negated edges stay out of phase 1. A project with no ontology is offered the relations it already uses, then free text.

With an ontology, the offered relations are those whose ends fit both shapes. `tg` reports an end that takes any type as `null`, not as a type name.

Phase 1 shipped before Vaultdraw used the `--negative` flag that `tg` 0.46.0 has.

## Use the Excalidraw fork Obsidian uses

The editor is built on `@zsviczian/excalidraw` (MIT), because the standard package has no trace of the arrow attachment form Obsidian writes.

- motivated_by:: [[constraints#Obsidian rewrites drawings when it saves]]

It is a published MIT package, not code from the AGPL plugin.

<option id="fork" outcome="chosen">

The fork, at 0.18.156.

</option>

<option id="upstream" outcome="rejected">

`@excalidraw/excalidraw` 0.18.1, which risks detaching arrows.

</option>

## Reuse the Vsidian format code

Parsing and patching `.excalidraw.md` comes from vsidian-excalidraw (MIT), with its notice kept and Obsidian's line wrapping added.

- motivated_by:: [[constraints#Obsidian rewrites drawings when it saves]]

It imports nothing from Vsidian and writes back only what changed.

## Cards are Obsidian embeds

A card is an `embeddable` element holding only a wiki link, so the file stays one the Obsidian plugin reads, and the content is never stale.

- motivated_by:: [[constraints#Obsidian rewrites drawings when it saves]]

It serves [[requirements#Cards]]. Vaultdraw renders the content itself, because the plugin's renderer is AGPL and tied to Obsidian. What switching to a box must restore is kept in `customData`. Obsidian has not yet opened a card made here, so how it shows one, above all a code link, is unverified.

<option id="live-card" outcome="chosen">

Read the section or symbol when the drawing is shown.

</option>

<option id="text-copy" outcome="rejected">

Copy the first paragraph into the box. It goes stale.

</option>

## Mermaid without posing as Obsidian

The converter is called from Vaultdraw's own panel, and cards draw diagrams with `pele`, because the canvas fork gets Mermaid only from an Obsidian host.

It serves [[requirements#Mermaid diagrams]]. The canvas menu item still opens it. A diagram in a card is shown as an image, so its SVG cannot run anything.

<option id="own-panel" outcome="chosen">

Call the MIT converter directly and render with `pele`, which has no dependencies.

</option>

<option id="fake-host" outcome="rejected">

Register as an Obsidian host. It means implementing the plugin's whole contract and changes zoom, fonts and keys with it.

</option>

## Negated edges carry a sign

The arrow's edge reference holds `negative: true`, and `tg link --negative` writes the line, so no new relation names are needed.

- supersedes:: [[decisions#Negated edges and relation lists in phase 1]] {reason: "negated edges are in; the relation lists are unchanged"}

It serves [[requirements#Negated edges]].

<option id="sign" outcome="chosen">

A sign on the reference, matching the graph's own.

</option>

<option id="own-names" outcome="rejected">

A relation per disagreement, which invents names the ontology forbids.

</option>

## Pictures are vault files

A pasted picture is written to the attachment folder and listed under `## Embedded Files`, because that is what Obsidian reads.

- motivated_by:: [[constraints#Obsidian rewrites drawings when it saves]]

It serves [[requirements#Images]]. The folder is the one `.obsidian/app.json` names, else the drawing's. Obsidian has not yet opened a picture added here.

<option id="vault-file" outcome="chosen">

A file and an embed line.

</option>

<option id="inline-data" outcome="rejected">

Data in the drawing JSON, which grows the file and is not what Obsidian expects.

</option>

## Export overlays card HTML

The canvas export draws shapes and pictures, and each card is laid over it as HTML inside `foreignObject`.

It serves [[requirements#Export]]. The webview renders, because only it can.

<option id="overlay" outcome="chosen">

Looks like the screen.

</option>

<option id="cards-as-text" outcome="rejected">

Plain canvas text opens everywhere but loses headings, tables and diagrams.

</option>

## Dashboards also run from tg

`tg dashboard` holds a copy of the dashboard and drawing code, checked against a fixture both repositories draw.

- motivated_by:: [[decisions#Dashboards are refreshable drawings in phase 2]]

Vaultdraw keeps its own refresh, which must work on unsaved drawings with undo. A change to `graph/dashboard` or `format` that affects output means updating `test/fixtures/dashboard-result.json` in both.

<option id="copy" outcome="chosen">

A copy in Typed Graph and a shared fixture.

</option>

<option id="package" outcome="rejected">

A third package to publish.

</option>

## Formulas are drawn by MathJax in the webview

The webview turns each formula line into an SVG picture with MathJax, loaded only when a drawing first needs it.

It serves [[requirements#Formulas]]. The rendered SVG carries its LaTeX in an attribute, so the editor can tell a formula from a picture and write the line instead of a file, also after a paste from another drawing. Excalidraw rewrites SVG it takes in, so the attribute is looked for anywhere in the root tag.

<option id="webview-mathjax" outcome="chosen">

Works on the canvas and in exports with no new messages for drawing. Adds about 1.8 MB to the webview.

</option>

<option id="host-mathjax" outcome="rejected">

Keeps the webview small, but the live preview would need a round trip.

</option>

<option id="katex" outcome="rejected">

Smaller, but it produces HTML and fonts, which the canvas cannot take as a picture.

</option>
