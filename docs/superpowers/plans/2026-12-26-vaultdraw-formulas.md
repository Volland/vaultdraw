# Formulas Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Show, export and insert LaTeX formulas the way Obsidian Excalidraw stores them.

**Architecture:** The drawing keeps `fileId: $$latex$$` under `## Embedded Files`. The webview renders each to an SVG picture with MathJax, loaded on first use. A rendered SVG carries its LaTeX in `data-latex`, so the editor writes a formula line, not a file.

**Tech Stack:** `mathjax-full` 3 (SVG output, `fontCache: 'local'`, liteAdaptor), existing webview and format code.

**Spec:** `docs/superpowers/specs/2026-12-26-vaultdraw-formulas-design.md`

Commit steps are left out: commits happen when the user asks.

## Global Constraints
- Opening a drawing writes nothing.
- No image file is written for a formula.
- LaTeX containing `$$` or an unescaped `%` is refused; line breaks become spaces.
- MathJax is imported only when a formula is needed.
- Inserted formulas are sized to match 20 px text, drawn in `#1e1e1e`.

## Review Focus
- A formula over several lines, as Obsidian may write it: read whole.
- LaTeX MathJax cannot render (an Obsidian macro): its source shows in red; the file is untouched.
- Export right after opening: waits for the formulas.
- A formula pasted into another drawing: becomes a formula line there, not a file.
- LaTeX with `<`, `&`, quotes or non-Latin text: survives the trip through the attribute.

---

### Task 1: Read and write formula lines
**Files:** Modify `src/format/format.ts`; create `src/links/formulas.ts`; test `test/formulas.test.ts`
**Produces:** `oneLine(latex: string): string | undefined`, `latexOf(dataURL: string): string | undefined`; `readDrawing().formulas: Map<string, string>`; `DrawingPatch.attachments: ({ id, target } | { id, latex })[]`

- [ ] Failing tests: `oneLine(' a\n+ b ') === 'a + b'`; `oneLine('a % c')`, `oneLine('a $$ b')`, `oneLine('')` are `undefined`; `oneLine('50\\%')` is kept. A written `{ id, latex: 'E=mc^2' }` gives the line `<id>: $$E=mc^2$$` and reads back; a hand-written two-line `$$…$$` record reads whole; a `[[dot.png]]` record beside it is still an attachment, not a formula.
- [ ] `node --test test/formulas.test.ts` fails; implement; passes.

### Task 2: Render
**Files:** Create `src/webview/formula.ts`; modify `package.json`; test `test/formulas.test.ts`
**Consumes:** `latexOf`
**Produces:** `renderFormula(latex): Promise<{ dataURL, width, height, error?: string }>` (never rejects), `formulaFile(id, latex): Promise<{ id, dataURL, mimeType: 'image/svg+xml', created }>`

- [ ] Failing tests: `latexOf((await renderFormula(s)).dataURL) === s` for `'E=mc^2'` and `'a<b \\& "c" π'`; `\\frac{a}{b}` is taller than `x`; `\\nope` gives `error` matching /Undefined control sequence/, its picture still carries the LaTeX and is red; an ordinary SVG has no `latexOf`.
- [ ] Fail, implement (packages: all but `bussproofs`, `noundefined`, `noerrors`; 1ex = 9px), pass.

### Task 3: Editor saves formulas and sends them
**Files:** Modify `src/editor/extension.ts`, `src/webview/protocol.ts`
**Consumes:** Task 1
**Produces:** load message `formulas: { id: string; latex: string }[]`

- [ ] `saveImages` yields `{ id, latex }` when an SVG has `latexOf` and `oneLine` accepts it; ids already in `formulas` are skipped; refused LaTeX warns.
- [ ] `load` sends `formulas`. `npm run typecheck` passes.

### Task 4: Show and insert
**Files:** Modify `src/webview/main.tsx`, `main.css`; create `src/webview/formula-panel.tsx`
**Consumes:** Tasks 2, 3

- [ ] After a load, render `formulas` and `addFiles`; `exportAs` waits for that.
- [ ] **Insert formula…** button opens `FormulaPanel({ insert, close })`: LaTeX box, live preview, error line; Insert off while invalid. `fileId` is the SHA-1 of the SVG; inserted through the existing `insert(shapes, files)`.
- [ ] Extend `test/vscode/run.cjs`: a formula patch writes its line and no file; undo and redo; the exported SVG holds a picture with `data-latex` after reopening (proves rendering inside the real webview).
- [ ] Browser check: Obsidian fixture shows the formula and posts no patch; panel inserts; dark theme readable.

### Task 5: Docs
**Files:** `tg.md/requirements.md`, `decisions.md`, `architecture.md`, `README.md`, `CHANGELOG.md`

- [ ] Requirement `Formulas`, decision with the three approaches, `@tg:` links from code; `tg check`, `tg ontology check`.
