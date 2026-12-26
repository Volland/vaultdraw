---
type: Requirement
---
# Requirements

What phase 1 of Vaultdraw must do.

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

A diagram type that only converts to a picture is refused with a message, because pictures cannot be saved yet. A card stores nothing but its link, whatever the note holds.
