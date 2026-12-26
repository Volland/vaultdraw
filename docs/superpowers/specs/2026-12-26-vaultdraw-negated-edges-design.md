# Vaultdraw negated edges design

An arrow can stand for a negated edge, written `-type::`, so a disagreement shows on the board.

## Goals
Write, show, check and remove negated edges with the same preview and undo as other edges.

## Non-goals
Negating an edge already written without removing it first, a setting for the colour.

## Approaches
- **A sign on the arrow's edge reference** (`negative: true`), passed to `tg link --negative`. Picked: `tg` 0.46.0 already writes and removes negated edges.
- **A separate relation name per disagreement.** Invents synonyms the ontology forbids.

## How
- **Make typed edge** offers the fitting relations and then **Negate a relation…**.
- A negated arrow is drawn red and dashed, and its label in the tab and prompts starts with `-`.
- Edges read from `tg` carry their sign, so `x` and `-x` between the same ends are different edges.
- Dashboards draw negated edges red and dashed, with `-type` on the label.
