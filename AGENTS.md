# AGENTS.md

Guidance for AI coding agents (Codex, Claude Code, Cursor, etc.) working in this
repository. The goal is high-quality changes with **lightweight default
validation** — do the minimum that proves the change is sound, and let the human
do final browser validation. Only reach for heavy checks when the task actually
needs them.

---

## Project Overview

**Teach Bound** is a browser-based digital whiteboard for educators and teams.
It is a single-page React app with a separate Node WebSocket server that powers
real-time collaboration.

- **Frontend:** React 19 on **Create React App** (`react-scripts` 5). Plain
  JavaScript (no TypeScript), function components + hooks only.
- **Canvas:** three stacked HTML5 2D canvases with device-pixel-ratio (high-DPI)
  scaling — paper (the background), ink (committed elements) and a live layer
  for the stroke, selection and cursors under the pointer. The board pans and
  zooms. Input is **Pointer Events** (stylus pressure, palm rejection, pinch).
- **Collaboration:** [Yjs](https://yjs.dev) CRDT shared over `y-websocket`.
  Currently switched off in the UI (`ENABLE_COLLABORATION` in `src/features.js`).
- **Styling:** Hand-written CSS per component, Open Sans font, Lucide icons.
- **Backend:** two interchangeable servers speaking the same y-websocket wire
  protocol — `server/` (Node + `ws`, ESM) for local dev/self-hosting, and
  `worker/` (Cloudflare Workers + Durable Objects) for free production hosting.
- **Deploy:** Frontend on Vercel; collaboration server via `worker/` (see
  `worker/README.md`). Point the frontend at it with `REACT_APP_COLLAB_URL`.

---

## React / CRA Project Rule

This repo uses **React 19 on Create React App**. Do not introduce assumptions
from other stacks (Next.js, Vite, the App Router, RSC, etc.).

- Use **function components and hooks** only. Do not add class components.
- Do not introduce TypeScript, a new bundler, or eject CRA without being asked.
- Follow existing patterns before reaching for new libraries. This project keeps
  its dependency list deliberately small — prefer the platform and what is
  already installed.
- ESLint runs through `react-scripts` (the `react-app` config). There is no
  standalone `lint` or `typecheck` script — do not invent one.

---

## Default Workflow: Edit → Validate (light) → Stop

Unless the user explicitly says otherwise, every task uses this workflow:

1. Make the requested change with the **smallest practical diff**.
2. Keep edits **immutable** — never mutate elements or history in place
   (see *Coding Conventions* below).
3. Run **lightweight validation only** (see *Validation Rules*).
4. Report results using the *Final Response Format*. Then **stop**.

Do **not**, by default:

- Run `npm run build` (heavy; CRA build is for release/build-surface work).
- Run the full test suite in watch mode, or add new test infra.
- Run `load-test.js` or any load/stress testing.
- Start long-running dev servers and leave them running.
- Create branches, commits, PRs, or push (see *Git & GitHub*).
- Refactor unrelated code or chase pre-existing lint warnings.

If validation fails, fix **only** failures caused by the current change.

---

## Validation Rules

This is a JavaScript CRA project, so there is no `typecheck` and no standalone
`lint` step. Default validation is intentionally light:

```bash
# Run the relevant test(s) ONCE (not in watch mode) and exit:
CI=true npm test -- --watchAll=false

# Scope to a single file when possible:
CI=true npm test -- --watchAll=false src/App.test.js
```

> **CRA gotcha:** plain `npm test` opens an interactive **watch** session and
> never exits. Always pass `CI=true` (or `--watchAll=false`) in an agent context.

After light validation passes, **the human validates in the browser**. Do not
spin up browser automation or smoke tests unless explicitly asked.

**Escalate to heavier validation only when the task warrants it**, e.g.:

- Build-surface changes (CRA config, `public/`, service worker, env handling)
  → run `npm run build` to confirm it compiles and ESLint passes.
- Canvas rendering / export logic → ask the human to verify visually, or add a
  focused unit test.
- Collaboration / Yjs / server changes → see *Real-Time Collaboration*.

---

## Run & Develop

```bash
npm install              # install frontend deps
cd server && npm install # install collaboration server deps (separate package)

npm start                # frontend (:3000) + backend (:1234) together
npm run start:frontend   # CRA dev server only (http://localhost:3000)
npm run start:backend    # collab server only (nodemon, ws on :1234)
npm run server           # collab server, plain node (no reload)
```

The frontend talks to the collaboration server over WebSocket; the server port
defaults to `1234` (`PORT` env overrides it).

---

## Architecture Map

`App.js` owns the document and the current tool; `Canvas.js` paints and handles
the pointer; everything else is small and single-purpose.

| Area | File | Responsibility |
| --- | --- | --- |
| App shell | `src/App.js` | Board state (`useReducer`), tool settings, the text draft, wiring |
| Document | `src/board/boardReducer.js` | Pages, per-page immutable undo/redo history |
| Element operations | `src/board/elementOps.js` | Pure ops: clone, nudge, reorder, recolour, describe a selection |
| Groups | `src/board/groups.js` | Pure ops for grouping (a shared `groupId`) |
| Storage | `src/board/storage.js` | Load/save to `localStorage`, board files, sanitising loaded elements |
| Images | `src/board/imageImport.js` | Reading and downscaling image files |
| Text lists | `src/board/textLists.js` | Bullet/numbered list formatting |
| Drawing surface | `src/Canvas.js` | Layers, pan/zoom, pointer input, selection, right-click hit testing |
| Geometry | `src/canvas/geometry.js` | Bounds, hit testing, handles, resize/move/rotate maths |
| Painting | `src/canvas/renderElements.js` | Draws elements, selection outlines, cursors, laser trail |
| Export | `src/canvas/exportBoard.js` | PNG and print/PDF, repainted from elements |
| Toolbar | `src/Toolbar.js` | Brand + tagline, tool buttons, menus |
| Toolbar data | `src/toolbar/toolConfig.js` | Tools, shortcuts, palettes, per-tool options — one source of truth |
| Tool options row | `src/toolbar/ToolOptions.js` | Colours, widths, sizes, selection actions, save status |
| Toolbar menus | `src/toolbar/Menus.js` | Shapes, Paper, File and Settings panels |
| Right-click menu | `src/BoardContextMenu.js` | What the board's context menu lists |
| Text editing | `src/TextEditor.js` | Textarea overlay for text and sticky notes |
| Pages | `src/PageBar.js` | Page navigation, add/duplicate/delete |
| Zoom | `src/ZoomControls.js` | Zoom buttons and fit-to-screen |
| Board readouts | `src/BoardReadouts.js` | Visible board size and FPS counter, stacked above the zoom controls; maths in `src/canvas/readouts.js` |
| Shortcuts sheet | `src/ShortcutsDialog.js` | The `?` dialog |
| Shared UI | `src/ui/` | `Popover`, `ContextMenu`, `MenuItem`, `Toast`, `keepFocus`, `platform` |
| Preferences | `src/preferences.js` | Toolbar display mode, theme and which readouts show, persisted |
| Hooks | `src/hooks/` | `useBoardPersistence`, `useBoardClipboard`, `useKeyboardShortcuts`, `useCollabSync` |
| Collaboration hook | `src/hooks/useCollaboration.js` | Wires React state to the Yjs document; join/leave |
| Room codes | `src/roomCode.js` | Speakable codes (`swift-otter-42`) + validation |
| Share dialog | `src/ShareDialog.js` | Start/join a session, copy code or link |
| Board backgrounds | `src/boardBackgrounds.js` | Grid/graph/ruled/handwriting/dots/staff paper + grid snapping |
| Teaching tools | `src/TeachingTools.js` | Countdown timer and spotlight overlays |
| Collab server (Node) | `server/index.js` | y-websocket protocol relay over `ws` |
| Collab server (edge) | `worker/src/index.js` | Same protocol on Cloudflare Durable Objects |

> `Canvas.js` is large. Prefer extracting focused modules (as `canvas/geometry.js`
> and `canvas/renderElements.js` did) over growing it further, but keep diffs
> minimal and behavior identical unless the task is an explicit refactor.

### Interaction state must be ref-backed

Pointer handlers close over the render that created them. A fast flick can fire
`pointerdown`, `pointermove` and `pointerup` inside a single frame, before React
re-renders — so everything a handler reads lives in a ref: the gesture in
progress (`interactionRef`), the selection (`selectionRef`), the view
(`viewRef`) and the latest props (`latestRef`). **Handlers read refs; rendering
reads state.** Reading state directly inside a handler silently drops fast
input. Painting is ref-driven too: call `invalidate('paper' | 'ink' | 'live')`
and the layers repaint once on the next animation frame.

### Canvas coordinates

`toBoardPoint` converts window coordinates to board coordinates through a
cached bounding rect and the current view (`{ scale, x, y }`). The rect is
re-measured on every `pointerdown` and invalidated by resize, scroll and a
`ResizeObserver`. The board can move without a window resize — the toolbar
wrapping onto another row changes its height — so never cache the rect across
an interaction. Elements are stored in board coordinates; only painting and
hit-test tolerances know about zoom.

---

## Coding Conventions

- **Immutability (critical):** never mutate `elements` or history in place.
  Produce new objects/arrays. Every edit goes through `applyElements` in
  `App.js` (a `boardReducer` `apply` action), which is what makes it undoable —
  preserve that flow. Updaters passed to it must be pure.
- **Element shape:** every drawable has `id` (from `createElementId`), `type`
  (`stroke | sticky | text | image | rectangle | circle | triangle | line | arrow`)
  plus type-specific fields (path, position, size, colours, text). Pen,
  highlighter and eraser are all `stroke`s (`isHighlighter`, `isEraser`). An
  optional `groupId` ties elements into a group. Anything loaded from storage
  or a board file passes through `sanitizeElements`.
- **High-DPI canvas:** keep the device-pixel-ratio scaling in `Canvas.js` intact;
  exports repaint all elements onto an offscreen canvas at scale with the same
  paint code as the board.
- **Styling:** component-scoped CSS in `[Component].css`, shared pieces in
  `ui/ui.css`, design tokens (`--tb-*`, light and dark) in `index.css`, Open
  Sans throughout. Keep colors accessible (high-contrast palettes are defined
  in `toolbar/toolConfig.js`). The paper is always white, in both themes.
- **Naming:** `camelCase` for vars/functions, `PascalCase` for components,
  `use`-prefixed custom hooks, `is/has/should/can` for booleans.
- Keep files focused and functions small; prefer early returns over deep nesting.

### Adding a new drawing tool

1. Add the tool to `toolbar/toolConfig.js` (`MAIN_TOOLS` or `SHAPE_TOOLS`) with
   its shortcut; the keyboard handler and shortcut sheet pick it up from there.
   Give it an icon in `Toolbar.js`.
2. Implement its gesture in `Canvas.js` (`beginToolInteraction`, the move
   handler, `finishInteraction`).
3. List its options in `TOOL_OPTIONS` (or a hint in `TOOL_HINTS`).
4. Paint it in `canvas/renderElements.js` and give it bounds and hit testing in
   `canvas/geometry.js`, so it appears on the board **and** in exports.
5. Accept it in `board/storage.js` (`SANITIZERS`) so it survives a reload.

---

## Real-Time Collaboration (Yjs)

- The **client** depends on `yjs` ^13 and `y-websocket` ^3 (root `package.json`).
- Both **servers** implement the y-websocket relay directly against `yjs` ^13 +
  `y-protocols` + `lib0` — the same stable versions as the client. They do not
  depend on a helper package: `y-websocket@1.x`'s `bin/utils` is unmaintained
  and pulls vulnerable transitive deps, and `@y/websocket-server` only depends
  on Yjs **14 prereleases**, which would put client and server on different
  major protocol versions.
- Keep `yjs` in `server/`, `worker/` and the root in lockstep. Do not let any of
  them drift onto a Yjs 14 prerelease.
- When touching collaboration, verify a two-client sync (see *Validation Rules*).

---

## Git & GitHub

> **Deliberate divergence from the sample:** this project does **not** auto-push
> to `main`. Be conservative with version control.

- **Commit/push only when the user explicitly asks.** Default to leaving changes
  in the working tree for the human to review.
- The default branch is `main`. When asked to commit, **branch off `main`**
  (e.g. `feat/<short-slug>`) rather than committing directly to it; push with
  `-u` and open a PR.
- Stage only files relevant to the current task; never sweep up unrelated
  working-tree changes.
- Commit message format: `<type>: <description>` where type is one of
  `feat | fix | refactor | docs | test | chore | perf | ci`.
- Before committing: `git branch --show-current` and `git status --short`; review
  scope with `git diff --cached --stat`.
- Do not run history rewrites (`rebase`, force-push), branch cleanup, or merges
  unless explicitly asked.

Remote: `https://github.com/sai-educ/TeachBound.git`.

---

## Token Discipline

Be operationally concise.

- Do not narrate every command or dump full diffs; prefer `git diff --stat` and
  compact file lists.
- Do not re-explore the whole repo — read only what the task touches.
- Do not inspect deploy/CI/remote state unless the task requires it.
- Stop once the change is made and lightly validated.

---

## Security & Quality Gates (before any commit)

- No hardcoded secrets, API keys, or tokens.
- Validate/sanitize any user-provided content rendered to the DOM or canvas.
- No leftover `console.log`/debug statements in committed code.
- Errors are handled explicitly; nothing silently swallowed.

---

## Final Response Format

Keep the final answer concise and structured:

```text
Done.

Changed:
- <files / what changed>

Validation:
- tests: passed / failed / not run (why)
- browser check: deferred to user

Not done (by default):
- production build
- full E2E / load testing
- commit / branch / PR / push (unless asked)
```
