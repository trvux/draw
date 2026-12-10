---
name: anim
description: Make a physics animation video on a draw canvas - characters, backgrounds and props as drawings, simulated with real mass, gravity, ropes and bounce, rendered to mp4. Use when the user wants a video of something moving (a swing, a bouncing ball, a chain reaction, a character crossing a scene). Needs the `draw` CLI.
---

# Animate with draw (layers + real physics)

1. **Draw the parts once**, each as its own drawing (`draw pen folder/name`), in detail:
   - Build depth with layers of shapes: base fill, a darker shadow shape (`o40`), a lighter highlight, then outline and texture (`h#colour` hatching, thin `w1` lines). Use `ellipse`/`circle` for round things, curves for organic ones, `r0` for clean architectural edges.
   - Put a `transparent w1 M0 0 L<w> <h>` line first so every pose of a figure has the same box. Note where a rope should attach (the hand, a hook) in drawing coordinates.
   - Make a second drawing for each pose that changes (arm up, legs tucked), same size.
2. **Write the script** (`draw` usage lists every command): `layer` for backgrounds (`fit`, `parallax 0.3` for far things), `body` for what moves (`at` is its centre; `density`, `friction`, `restitution`), `ground`/`wall` for floors, `point` + `rope`/`pin`/`spring` for anything hanging, `at 1.5 cut web`, `at 1.5 pose hero fly`, `at 1.5 kick hero 120,-300`, `camera follow hero`.
   Machines: a `pin` with `motor <rad/s>` is a motor (gear, arm, conveyor roller: a roller with high `friction` carries what lies on it, v = rad/s x radius); `hold` bodies stay fixed until `at T drop name` (hoppers, timed releases); `at T spin pin -3` changes a motor; `hz 60` for a 1/60 s step. A scene can have up to 300 bodies and 300 joints.
   Many objects: never write them one by one. `repeat 30 as i` ... `end` with `{expr}` (`{100+i%10*88}`, `{rand(0.2,0.9)}`, `{pick(a,b,c)}`, `{floor(i/10)}`) and `seed N` give the same scene every time; 143 bodies fit in 4 KB. Moving platforms: `kinematic` body plus `at T move name vx,vy`.
3. **Check before rendering:** `draw anim --check < story.anim` prints each body's position every 0.5 s. Adjust the times of `cut`/`rope`/`kick`/`pose` until the motion reads right (a rope that is released too early or too late shows up as a body falling short).
4. **Render:** `draw anim -o story.mp4 < story.anim`, then look at frames (`ffmpeg -ss 2 -i story.mp4 -frames:v 1 f.png`) and fix.

Physics is real (Rapier, fixed 1/240 s step, same script gives the same video). Positions are pixels, `scale 100` means 100 px per metre, gravity 9.81 m/s2. A body's mass comes from its drawing size times `density`, so a big crate is heavier than a small ball unless you say otherwise. Keep bodies roughly 0.3 to 3 m so the engine stays stable.
