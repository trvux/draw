# draw

Excalidraw tự host, có project/folder. Mỗi bản vẽ là một file `.excalidraw` trên server.

## Chạy local

```sh
bun install
bun run server   # API ở :3000
bun run dev      # giao diện
```

## Quy trình

issue → branch → PR → CI xanh → squash merge vào `main`.

| Sự kiện | Kết quả |
|---|---|
| Merge vào `main` | image `:staging`, lên draw-staging.phren.dev |
| Publish release `vX.Y.Z` | image `:latest`, lên draw.phren.dev |

Server tự kéo image mới mỗi phút (`deploy/`). Rollback: sửa tag trong `compose.yml` thành phiên bản cũ.

## Chữ tiếng Việt

Excalifont thiếu phần lớn chữ tiếng Việt. `scripts/vietnamese-font.py` ghép chúng vào chính font Latin gốc (© Excalidraw, giấy phép OFL), lấy dấu và chỗ đặt dấu từ các chữ `á â ă` có sẵn, giữ nguyên kerning, và báo lỗi nếu dấu chồng lấn. Kết quả `public/vi/excalifont.woff2` được `scripts/vite-vietnamese-font.ts` cắm vào Excalidraw lúc build, nên ảnh SVG xuất ra cũng có đủ chữ.

## Accounts

Anyone can create an account; each person only sees their own drawings. `vux` is the admin and can remove members.

Settings, in `/opt/draw/.env` on the server:

| Variable | What it is |
|---|---|
| `PASSWORD_HASH` | Admin password. Set it with `/opt/draw/set-password`. |
| `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` | Cloudflare Turnstile widget. Without them sign-up stays closed. |

To try it locally: `bun run build && ./scripts/serve-local.sh` (test password in `.env.example`).

## Command line

Made for LLMs and scripts: every command reads stdin and prints a link or a file path.

```sh
cd cli && go build -o ~/.local/bin/draw .
draw login   # paste a token from the account menu → Connect apps
```

`DRAW_URL` points the commands at another server. `put` does not replace an existing drawing unless you add `--force`; close the drawing in the browser first, an open editor saves over it.

### Diagrams from text

```sh
draw put work/auth <<'END'
web "Web app" -> api : HTTPS
api -> db "Postgres" : SQL
END
draw get             # list drawings
draw get work/auth   # read one back as text, including hand edits
draw rm work/old     # move a drawing or folder to the trash (restore it from the app)
draw down work/auth  # save as auth.png (--format svg|excalidraw, -o file, -o - for stdout)
```

### Drawing by hand: `pen`

One instruction per line, coordinates relative to `--at x,y` (default: free space right of the content).

| Line | Draws |
|---|---|
| `#e03131 w3 f#ffd8a8 M10 10 C20 0 40 0 50 10 Z` | freehand stroke from SVG path data (colour, width, fill optional) |
| `box 10,10 200,80 f#d3f9d8` | rectangle x,y,width,height |
| `ellipse 60,40 30,20` / `circle 60,40 25` | centre and radii |
| `arrow 10,10 120,60` | arrow |
| `text 40,200 "Hello" 24 #1971c2` | text: x,y, size, colour |
| `use folder/name 40,60 r30` | stamp another drawing, turned 30 degrees: draw a figure once, reuse it |

Any line also takes `o40` (opacity 1-100), `h#ffd8a8` (hatched fill instead of solid) and `r0` (roughness 0-2: clean to sketchy). Depth comes from layering: a base fill, a darker shape at `o40` for shadow, a lighter one for the highlight, then hatching for texture.

```sh
draw pen pets/cat <<'END'
circle 100,120 50 f#ffd8a8
circle 100,120 50 h#f08c00 o40 r0
text 70,200 "meow" 28 #e03131
END
draw get pets/cat --pen   # read it back as pen lines to edit and resend (coordinates start at 0,0; images are skipped, turned elements come back unturned)
draw pen b --base a   # a new drawing that starts as a copy of a (shared background)
```

Finished shapes live in `lib/` (`human`, `house`, `tree`, `cloud`, `sun`, `car`): `use lib/house 40,150`. See `skills/shapes`.

### Explain an image

```sh
draw img notes/code ./screenshot.png          # put it on the canvas
draw pen notes/code --at image <<'END'        # annotate in the image's own coordinates
box 20,40 300,24 #e03131
arrow 340,52 420,90 #e03131
text 430,90 "this loop is O(n²)" 20 #e03131
END
```

### Video and animation

`draw video a b c` turns drawings into scenes of an mp4 (`--tween N` morphs between scenes of the same structure, `--ease smooth`, `--fps`); `draw video a` reveals one drawing step by step.

`draw anim < story.anim` simulates real physics (Rapier, fixed step, deterministic) and composites layers into an mp4. `--check` only simulates and prints where each body is every 0.5 s, to tune timing before rendering. The script (see `draw` usage and `skills/anim`) has layers with parallax, rigid bodies (density, friction, bounce), ground and walls, ropes, pins with motors, springs, kinematic platforms, timed events and a camera. `repeat`, `seed` and `{expressions}` generate many objects from a few lines.

Limits: script 64 KB, 1920x1080, 60 s and 1800 frames, 300 bodies, 300 joints, 5000 lines after `repeat`. A 1080p 60 fps 5 s scene with 40 bodies renders in about 13 s on the production server.

## MCP

For AI apps: add `https://<your server>/mcp` as a remote MCP server. The app opens your browser; sign in and press
**Allow**. It offers two tools, `put` and `get`.

Claude Code: `claude mcp add --transport http draw https://<your server>/mcp`, then `/mcp` to sign in.

Apps without sign-in can send a token from the account menu → Connect apps as `Authorization: Bearer <token>`.

The server runs the `draw` binary for this; the Docker image includes it. Locally, install the command line first.
