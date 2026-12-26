---
type: Requirement
---
# Requirements

What Vaultdraw must do.

## Safe editing

Opening a drawing SHALL NOT change it, and an edit SHALL change only the parts of the file it touches.

A file that cannot be parsed is shown read-only. Ordinary `.md` files are not taken over, and drawing works without `tg`.

## Shape links

A shape SHALL link to a note, a heading or a code symbol, and opening the link goes there.

Links are ordinary element links, so Obsidian reads them. They never point outside the project.

## Typed edges from arrows

An arrow between two linked shapes SHALL become a typed edge only after the user confirms the exact line.

- depends_on:: [[requirements#Shape links]] {strength: hard}

The edge lives in the source's file and the arrow only refers to it. Code sources and edge removal need changes in Typed Graph.

## Drift badges

A linked shape SHALL show a badge with the reason when `tg drift` or `tg check` reports on its node.

- depends_on:: [[requirements#Shape links]] {strength: hard}

## Left tab

A Vaultdraw tab in the activity bar SHALL list drawings, their problems, the open drawing's links, and the drawings that link to the open file.

- depends_on:: [[requirements#Shape links]] {strength: hard}
- depends_on:: [[requirements#Drift badges]] {strength: soft}

Clicking a problem opens the drawing at the shape. A link to a missing file is listed even without `tg`, and nothing in the tab writes to a file.

## Living dashboards

A drawing SHALL be generated from a graph query and refreshed in place, keeping the user's layout and additions.

- refines:: [[requirements#Drift badges]]
- depends_on:: [[requirements#Shape links]] {strength: hard}

Refresh adds what is new, draws what vanished as dashed, and leaves out what the user deleted. Deleting a generated arrow never offers to edit the source. A query returning more than 50 nodes is refused.

## Cards

A shape linked to a note or code SHALL be shown on request as a card with that content, stored as an Obsidian embed that holds only the link.

- depends_on:: [[requirements#Shape links]] {strength: hard}

Switching to a card and back keeps the shape's id, link and arrows. No file content is written to the drawing, and web pages are not embedded.

## Mermaid diagrams

Mermaid text SHALL be insertable as ordinary shapes, and a Mermaid block in a note card SHALL be drawn as a diagram.

- refines:: [[requirements#Cards]]

A diagram type that only converts to a picture is inserted as a picture. A card stores nothing but its link, whatever the note holds.

## Negated edges

An arrow SHALL be promotable to a negated edge, written `-type::`, and a negated edge SHALL look different from the edge it negates.

- refines:: [[requirements#Typed edges from arrows]]

The arrow is red and dashed. Drift badges, undo, removal and dashboards tell the two signs apart.

## Images

A picture pasted, dropped or inserted SHALL be saved as a file and embedded in the drawing as Obsidian does it.

- depends_on:: [[requirements#Safe editing]] {strength: hard}

PNG, JPEG, GIF, SVG and WebP are kept. An existing file is never overwritten, and undo leaves the picture file in place.

## Formulas

A formula SHALL be shown, exported and insertable as Obsidian Excalidraw stores it: an image element and a `$$latex$$` line.

- depends_on:: [[requirements#Safe editing]] {strength: hard}

No image file is written for a formula, except that one pasted from elsewhere whose LaTeX does not fit on one line is kept as a picture rather than lost. Opening a drawing that has one writes nothing. LaTeX containing `$$` or an unescaped `%` is refused, because a formula is written on one line. LaTeX that cannot be rendered shows as its source in red. A formula is not edited in place, and formulas inside cards are not typeset.

## Export

A drawing SHALL be exportable to PNG and SVG with the content of its cards as they appear on screen.

- depends_on:: [[requirements#Cards]] {strength: soft}
- depends_on:: [[requirements#Images]] {strength: soft}

An SVG viewer without `foreignObject` support shows cards empty; PNG does not have this limit.
