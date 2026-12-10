---
name: shapes
description: Reusable detailed shapes for draw (sun, cloud, house, tree, car, human) kept in the lib/ folder, stamped into any drawing with `use`. Use when a drawing or animation needs people, buildings, nature or vehicles, instead of drawing them crudely each time. Needs the `draw` CLI.
---

# Stamp, do not redraw

The `lib/` folder holds finished shapes. Stamp them with `pen` and place them with x,y (top-left) and a turn:

```sh
draw pen scene/town --at 0,0 <<'END'
box 0,330 900,90 f#b7e4a1 r0
use lib/sun 760,20
use lib/house 40,150
use lib/tree 290,170
use lib/human 340,210
use lib/car 470,260 r-3
END
```

| Shape | Size (px) | Notes |
|---|---|---|
| `lib/human` | 120 x 220 | front view, clean box limbs, good for animation parts |
| `lib/house` | 220 x 200 | roof, chimney, door, two windows |
| `lib/tree` | 120 x 200 | trunk and three-lobe canopy |
| `lib/cloud` | 200 x 90 | soft shadow |
| `lib/sun` | 120 x 120 | glow and rays |
| `lib/car` | 240 x 100 | red, two wheels |

`lib/person` is an older rough version: prefer `lib/human`.

For anything else, draw in layers so it has depth: base fill, a darker shape at `o40` for shadow, a lighter one for the highlight, `h#colour` hatching for texture, `r0` for clean edges, boxes and ellipses instead of freehand strokes for limbs and bodies. Save it under `lib/` so the next scene can `use` it. In `draw anim`, a stamped scene is just another drawing: `body hero = lib/human at x,y`.
