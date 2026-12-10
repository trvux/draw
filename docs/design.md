# draw design system

Source of truth is `src/index.css` (tokens) and `src/components/ui/` (shadcn, style radix-nova). This page says how to use them. UI text is English.

## Tokens
- **Colour:** four base variables (`--paper`, `--surface`, `--ink`, `--brand`) set in `:root` and `.dark`. Every shadcn token (`--border`, `--muted`, `--accent`…) is a `color-mix` of ink over surface/paper, so changing a base changes everything, light and dark. Use semantic classes (`bg-popover`, `text-muted-foreground`), never hex. Learned from Rex's theme (mechanism, not surface; see ELC `PRINCIPLES.md`).
- **Accent:** `--brand` `#ff8b5d` (orange). Small and rare: text selection, caret, canvas selection frame, minimap viewport. Never a button fill.
- **Two-tone text:** hierarchy by `text-foreground` vs `text-muted-foreground`, not by bold.
- **Shape:** buttons and chips are pills (`rounded-full`); cards and popovers use `--radius` (0.875rem).
- **Mono:** metadata (times, paths, codes) uses `font-mono` (JetBrains Mono).
- **Elevation:** a 1 px border ring plus a faint drop, not blurred shadows. `shadow-island` for anything floating on the canvas or a popover; `shadow-modal` for dialogs. Nothing else casts a shadow.
- **Excalidraw's own UI** (toolbar, menu, properties panel) is themed by the block `body .excalidraw` in `src/index.css`, which maps its variables to our tokens. Change a token and both follow. Active states use a neutral tint (`--color-surface-primary-container`).
- **Type:** Geist Variable (has Vietnamese). `font-hand` (Excalifont) only for the app name and empty-state titles. Canvas overlays set `font-sans` because they sit inside Excalidraw's own font scope.

## Components
- Use the shadcn parts in `src/components/ui/`; add new ones with the shadcn CLI, not by hand.
- Dialogs and menus that must work on phones use `responsive-dialog` / `responsive-menu` (dialog or menu on desktop, drawer on mobile).
- Toasts go through `sonner` with an icon and a short description.
- Destructive actions move to trash with an Undo toast; permanent delete asks first.

## Floating canvas controls
Controls drawn over the editor share one size and one shadow so they line up with Excalidraw's own buttons.

| Variable | Value | Meaning |
|---|---|---|
| `--float-size` | 2.25rem | height/width of a floating control (matches Excalidraw's 36 px buttons) |
| `--float-edge` | 1rem | gap to the window edge |
| `--float-after-menu` | 3.5rem | left offset that clears the hamburger button |
| `--float-pill-min` | 3.75rem | narrowest the back pill gets (arrow + save dot) |
| `--float-after-history` | 15rem | left offset that clears zoom + undo/redo |
| `--toolbar-half-width` | 305px | half of Excalidraw's tool row plus a gap; floating items on the left must end before `50% - this` |

Layers: our overlays use `z-3`, below Excalidraw's UI. Open menus and the properties panel therefore cover them, but they open downward, so overlays stay on the top row (back pill) or the bottom row (minimap) and never in the left column.

Rules learned the hard way:
- Never place an overlay in the left column below the menu button: the menu and the selection panel open there.
- Check widths 390, 800, 897, 1100, 1300 before shipping any overlay change; below 1180 px the name is hidden and Rename lives in the menu.
- Hide on the mobile layout with `group-has-[.excalidraw--mobile]/editor:` and give phones their own placement.

## Layout
- Sidebar shows on every folder/home view; going Back from a drawing opens it.
- Thumbnails come from `/api/thumb`, rendered on demand for drawings the editor never saved.
- Hash routing (`#folder/name`) so the browser Back button works.

## Automated check
`bun run check:design` (runs in CI) fails on raw hex colours, arbitrary radius, shadow, text size or `z-` index in `src/components/` outside `ui/`. Use a token instead. A line that really needs a raw value (canvas drawing) ends with `// design-ok: <reason>`.

## Checklist for UI changes
1. Semantic colour, token radius and shadow.
2. Light and dark.
3. Screenshot at the widths above (headless Chromium is enough).
4. No overlap with Excalidraw's menu, panel, toolbar or zoom bar.
