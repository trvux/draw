package main

const usage = `draw put <folder/name> [--force]   draw the diagram read from stdin
draw get [folder/name] [--pen]     print a diagram as text, or list drawings; --pen prints a pen drawing as pen lines
draw down <folder/name> [-o file] [--format png|svg|excalidraw]
                                   save a drawing as an image or file (png by default; -o - prints it)
draw pen <folder/name> [--at x,y|image] [--base other]
                                   add pen strokes, text, boxes, arrows from stdin (see below)
draw img <folder/name> <file> [--at x,y|image] [--width N]
                                   put a PNG/JPEG/GIF on the canvas, then annotate it with pen --at image
draw video <folder/name>... [-o file] [--step seconds] [--tween N] [--ease smooth] [--fps N]
                                   mp4: one drawing revealed step by step, or several as scenes (0.8 s each);
                                   --tween N adds N moving frames between scenes of the same structure;
                                   --ease smooth curves the motion through the scenes (no stop at each), --fps 5-30
draw anim [-o file] [--check]      physics animation from a script on stdin: layers, bodies (mass, friction,
                                   bounce), ropes, camera; --check only prints where things end up (see below)
draw rm <folder/name>              move a drawing or folder to the trash (recoverable in the app)
draw login                         save the API token read from stdin

  web "Web app" -> api -> db "Postgres" : SQL
  api -> auth : verify

pen lines (coordinates are relative to --at; default is free space right of the content):
  #e03131 w3 f#ffd8a8 M10 10 C20 0 40 0 50 10 Z   stroke: SVG path data; colour, width, fill (f#rrggbb) optional
  text 40,200 "Hello" 24 #1971c2           text x,y, size, colour
  box 10,10 200,80 f#d3f9d8                rectangle x,y,width,height (fill optional)
  use folder/name 40,60 r30                stamp another drawing at x,y, turned 30 degrees clockwise (r optional)
  arrow 10,10 120,60                       arrow from x,y to x,y
  ellipse 60,40 30,20 h#a5d8ff             ellipse centre x,y radii rx,ry; circle 60,40 25 too
  any line also takes: o40 (opacity), h#rrggbb (hatched fill), r0 (roughness 0-2: clean to sketchy)

anim script (one command per line, // comments; units: pixels, seconds, gravity in m/s2 with scale px per metre):
  size 1280,720   fps 30   hz 240   time 6   gravity 9.81   scale 100   background #0b1330
        (hz = physics steps per second: 60, 120, 240 or 480; fps must divide it. up to 300 bodies, 300 joints)
  layer sky = folder/sky [fit] [at x,y] [scale s] [parallax 0.5]    a drawing behind or in front, in this order
  body ball = folder/ball at 300,60 [circle] [density 1] [friction 0.5] [restitution 0.8] [vel 160,0] [rot 30]
        [scale s] [lock] [hold] [damping d] [attach hand=93,12]    a rigid body: at = its centre; hold keeps it fixed until "drop"
  pose ball dent = folder/ball2                                     another look for the same body
  point A = 225,250                                                 a fixed anchor
  ground 640 [friction f] [restitution r]      wall x,y,w,h [friction f] [restitution r]
  rope web = ball.hand A [len 230] [color #fff] [width 3]           also: pin (hinge) [motor rad/s] [force f], spring [stiffness k] [damping d]
  at 1.5 cut web   at 1.5 pose ball dent   at 1.5 kick ball 120,-300   at 2 rope web2 = ball.hand B
  repeat 30 as i ... end   seed 7   {expr} in any line: {i*0.1+3} {rand(0.2,0.9)} {pick(a,b,c)} {floor(i/10)} (+ - * / % pi sin cos min max abs)
  body plat = folder/p at 400,500 kinematic vel 90,0       a moving platform (not pushed by anything); at 2 move plat -90,0 [spin rad/s]
  at 3 drop ball (releases a held body)   at 1 spin axle -4.7 (new motor speed: gears, conveyor rollers, arms)
  camera follow ball [lag 0.2] [zoom 1]    camera at x,y [zoom 1]
`
