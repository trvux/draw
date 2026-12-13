# draw design system

Source of truth: `src/index.css` (tokens; Excalidraw overrides live in `src/excalidraw-bridge.css` and only point at tokens) and `src/components/ui/` (shadcn, radix-nova). **Everything visible goes through a `ui/` component** (add the shadcn one with `bunx shadcn@latest add <name>` if it is missing): no raw `<button>/<input>/<label>/<textarea>/<select>`, no `role="group"` segmented controls (use `ToggleGroup`), floating surfaces use `Island` or the `float` variants, never `shadow-island`/`bg-popover` by hand. `check:design` fails on these ✓. Method follows Rex's theme and ELC `PRINCIPLES.md`: learn mechanisms, never copy surfaces. UI text is English. `bun run check:design` (CI) enforces the rules marked ✓.

## 1. Colour
- Four base variables: `--paper`, `--surface`, `--ink`, `--brand` (`:root`, `.dark`). Every shadcn token is a `color-mix` of ink over surface/paper, so a base change changes everything, light and dark.
- Two-tone text: `text-foreground` vs `text-muted-foreground`. No bold ✓.
- Brand `#ff8b5d`: text selection, caret, canvas selection frame, minimap viewport. Never a button fill.
- Status: `success`, `warning`, `info`, `destructive` (`bg-success`…). Save dot: saved = success, saving = warning, error = destructive. No raw palette classes (`bg-green-500`) ✓.
- Raw hex/rgb only in `index.css`; canvas code reads tokens through `getComputedStyle` ✓.

## 2. Shape: concentric radius
**Outer radius = inner radius + padding.**

| Role | Class | Value | Used by |
|---|---|---|---|
| Control (inside a container) | `rounded-lg` | 10px | menu items, inputs, sidebar items, tiles |
| Container (padding 4px) | `rounded-xl` | 14px = 10 + 4 | cards, popovers, menus, command palette, Excalidraw islands |
| Dialog | `rounded-dialog` | 24px | dialogs, alert dialogs |
| Standalone pill | `rounded-pill` | `--radius-pill` (9999px) | buttons, toolbars, segmented controls, islands |
| True circle | `rounded-full` | – | dots, avatars, slider thumbs (only inside `ui/` or marked `design-ok`) |

Rules:
- A container whose children are pills is itself a pill (back/name bar, minimap button).
- Containers that hold controls use 4px padding (`p-1`); wider padding means a wider radius by the formula.
- Excalidraw is mapped: island = `radius-xl`, its buttons = `radius-md` (8) + its 6px padding.
- `rounded-sm/md/2xl/3xl/none` are not allowed ✓.

## 3. Elevation
A 1px border ring plus a faint drop (`shadow-island`) for anything floating; `shadow-modal` for dialogs. Nothing else casts a shadow.

## 4. Type
Geist Variable; JetBrains Mono for metadata (times, paths, codes); Excalifont (`font-hand`) for the wordmark and empty titles.

| Role | Class | Size / line |
|---|---|---|
| Caption | `text-xs` | 12 / 16 |
| Body | `text-sm` | 14 / 20 |
| Title | `text-base` | 16 / 24 |
| Heading | `text-xl font-medium tracking-tight` | 20 / 28 |
| Wordmark | `text-3xl font-hand` | only the logo |

Other sizes and `font-bold/semibold` are not allowed ✓.

## 5. Spacing and density
4px base (Tailwind default). Allowed steps: 1, 2, 3, 4, 6, 8, 12, 16 (4–64px). Gaps inside a control 2–3, between siblings 2–4, between sections 6–8. Density: compact (rows 36px, `--float-size`).

## 6. Motion
One duration (200ms) and one curve `cubic-bezier(.2,.8,.2,1)` for every transition (`--default-transition-*`). Page change = view-transition fade; honour `prefers-reduced-motion`.

## 7. Layers
| Layer | z | Notes |
|---|---|---|
| Canvas | auto | Excalidraw |
| Canvas overlays (back bar, minimap) | `z-3` | below Excalidraw UI so its menu/panel cover them |
| Excalidraw UI | 4 | toolbar, menu, panel |
| App popovers / dialogs / toasts | `z-50` | shadcn |
Arbitrary `z-[..]` not allowed ✓.

## 8. Icons
lucide-react. `size-4` (16) in controls, `size-5` (20) for page-level actions, `size-8` icon tiles. Stroke is the lucide default.

## 9. Control states
| State | Rule |
|---|---|
| Hover | `bg-accent` (ink 8%) |
| Active/pressed | `translate-y-px`; selected = ink 12% tint |
| Focus | ring ink 40%, 3px, only `:focus-visible` |
| Disabled | opacity 50%, no pointer events |
| Loading | `animate-pulse` on the control or a skeleton |
| Invalid | destructive border + 20% ring |

## 10. Breakpoints (named, `src/index.css`)
`compact` 731px: below it Excalidraw uses its phone layout, minimap hidden, bar moves under the menu. `wide` 1180px: the drawing name shows in the back bar (below it: arrow + save dot; Rename is in the menu).

## 11. Floating canvas components
| Component | Place | Shape |
|---|---|---|
| Back bar (arrow, name, save dot) | right of menu button, top row | pill, `--float-size` high |
| Toolbar (`toolbar.tsx`) | top row, centred | pill; active tool = default (ink) pill button; tooltips show shortcuts |
| Properties panel (`properties-panel.tsx`) | left column under the top row, 14rem wide | `rounded-xl` container, pill choice buttons, swatches `rounded-lg` |
| Zoom + history (`zoom-bar.tsx`) | bottom left | two pills |
| Help | bottom right | circle |
| Library button | top right | secondary pill; calls `toggleSidebar`, stock trigger hidden |

Choice groups in the panel are segmented controls: `rounded-pill bg-muted p-0.5` track (`ToggleGroup variant="segmented"`) (off = muted text, on = `bg-background` + island ring, never solid ink). Options show a preview icon (`prop-icons.tsx`) with the name in `title`/`aria-label`.
| Minimap toggle | right of undo/redo, bottom row | circle |
| Minimap panel | above its toggle | `rounded-xl` |

Layout variables: `--float-size` 2.25rem, `--float-edge` 1rem, `--float-after-menu` 3.5rem, `--float-pill-min` 3.75rem, `--float-after-history` 15rem, `--toolbar-half-width` 275px. Never put an overlay in the left column under the menu button: the menu and properties panel open there.

## Stock Excalidraw UI
On desktop the stock toolbar, properties panel, zoom/undo bar and help button are hidden by CSS (`body .excalidraw:not(.excalidraw--mobile) :is(...)` in `index.css`) and replaced by the components above, driven by the Excalidraw API. Zoom, undo, redo and help call the hidden stock buttons because the API does not expose them. Phones keep the stock UI. Stroke/background swatches use canvas colours from `src/lib/palette.ts` (same as Excalidraw), not UI tokens.

## 12. Shadcn first
Build with `components/ui/` parts (add via the shadcn CLI), then style only through tokens and the classes above. A new look comes from tokens, not per-component overrides.

## Checklist for UI changes
1. Semantic colour, scale radius, scale type.
2. Concentric: outer = inner + padding.
3. Light and dark.
4. Screenshot at 390, 731, 800, 897, 1100, 1300.
5. No overlap with Excalidraw's menu, panel, toolbar, zoom.
6. `bun run check:design`.

## Previewing locally
`./scripts/serve-local.sh` (after `bun run build`) serves the build on `PORT` (default 3000); open `http://localhost:<PORT>/api/dev-login` once to sign in without the password. The route exists only when `DEV_LOGIN=1` (set by that script) and the host is localhost/127.0.0.1. Preview every UI change there before merging.
