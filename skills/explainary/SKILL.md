---
name: explainary
description: Explain an image (code screenshot, diagram, error, UI) to the user by annotating it on a draw canvas with boxes, arrows, notes and pen strokes, then check the result and share the link. Use when the user sends an image and asks what it means, why it fails, or to explain it visually. Needs the `draw` CLI (or the draw MCP).
---

# Explainary

Put the image on a canvas and explain it where it is: point at the exact spot, say one short thing per spot.

## Steps

1. **Read the image first.** Decide the 3 to 6 things worth saying, in order. More than 6 is noise.
2. **Place it:** `draw img <folder/name> <file>`. It prints `image at X,Y size WxH`: that is the size it is drawn at.
   No file path (an image you only see in the chat)? Ask for the path, do not guess one.
3. **Annotate in the image's own coordinates:** `draw pen <folder/name> --at image` with lines on stdin.
   Coordinates are pixels of the drawn size `WxH`, origin top-left, y grows down. If the image looks larger or smaller than `WxH`, scale what you read off it by `W / looked-at-width`.
4. **Check:** `draw down <folder/name> -o /tmp/e.png`, then read the PNG. Move what covers the image or points at the wrong place and run `pen` again only for the fixes (the old lines stay: use a new drawing name and redo if a lot is off).
5. **Hand over the link** that `pen` printed, with a one-line summary. For a step by step walkthrough: `draw video <folder/name> -o <file>.mp4`. Elements appear in the order you drew them.

## Pen lines

```
box x,y w,h #e03131 f#ffe3e3             highlight a region (outline; f#rrggbb adds a solid fill)
text x,y "1" 22 #e03131                  a number marker just outside the box corner
text x,y "1. short note" 20 #e03131      the matching note, in the margin (size and colour optional)
arrow x1,y1 x2,y2 #e03131                only over empty space, never across the image
#2f9e44 w3 M10 10 Q60 -10 110 10          a stroke: underline, circle, squiggle (SVG path: M L H V C S Q T Z, no arcs; a closed stroke can take f#rrggbb)
```

## Rules that make it readable

- **Order = story.** Draw note 1 first, then note 2: the video follows it.
- **Notes live outside the image**: at `x = W + 24` (right margin) or `y = H + 24` (below). Notes on top of the thing they explain hide it.
- **One colour per meaning:** red `#e03131` problem, green `#2f9e44` fine or fix, blue `#1971c2` explanation. Do not use more.
- **Number, do not draw long arrows.** An arrow from the margin to a box crosses the code or picture and hides it. Put a red `1` next to the box and the note `1. ...` in the margin. Arrows only where there is empty space (between notes, or from a note to a box on the image edge).
- **Short notes**, in the user's language, 8 words or fewer, `\n` for a second line. Number them (`1.`, `2.`) so the order is clear.
- **Point precisely:** the box wraps just the line or token. Your first guess of where text sits is off by a few pixels: that is what step 4 is for.
- A circle: `M cx-r cy C cx-r cy-r*1.3 cx+r cy-r*1.3 cx+r cy C cx+r cy+r*1.3 cx-r cy+r*1.3 cx-r cy Z` (fill in the numbers).
- Errors name the line (`line 3: ...`): fix that line only.
