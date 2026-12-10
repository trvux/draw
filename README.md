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

Draw box-and-arrow diagrams from a few lines of text, made for LLMs and scripts.

```sh
cd cli && go build -o ~/.local/bin/draw .
draw login   # paste a token from the account menu → Connect apps

draw put work/auth <<'END'
web "Web app" -> api : HTTPS
api -> db "Postgres" : SQL
END

draw get             # list drawings
draw get work/auth   # read one back as text, including hand edits
draw down work/auth  # save work/auth as auth.png (--format svg|excalidraw, -o file, -o - for stdout)
draw anim < story.anim      # physics animation: layers, rigid bodies (mass, friction, bounce), ropes, camera -> mp4
draw anim --check < story.anim   # only simulate: prints where each body is every 0.5 s, to tune timing before rendering
draw video a b c            # several drawings become scenes, one per drawing
draw video a b c --tween 14  # + 14 moving frames between scenes of the same structure (smooth motion)
# tween also morphs strokes with the same number of points (a web pivots on its anchor, limbs change pose)
# --ease smooth curves the motion through the scenes (speed stays continuous); --fps 5-30; use ... r30 turns a stamped figure
# in pen: "use folder/name x,y [r30]" stamps another drawing (draw a figure once, reuse it)
draw pen b --base a          # a new drawing that starts as a copy of a (shared background)
draw video work/auth # make auth.mp4 that reveals the drawing step by step (--step 0.8, -o file)

# Freehand: strokes are SVG path data (f#rrggbb fills a closed one); text, box and arrow take x,y numbers.
draw pen pets/cat <<'END'
#1e1e1e w3 M60 120 C60 60 140 60 140 120 C140 170 60 170 60 120 Z
text 70,190 "meow" 28 #e03131
END

# Explain an image: put it on the canvas, then annotate in its own coordinates.
draw img notes/code ./screenshot.png
draw pen notes/code --at image <<'END'
box 20,40 300,24 #e03131
arrow 340,52 420,90 #e03131
text 430,90 "this loop is O(n²)" 20 #e03131
END
```

`put` does not replace an existing drawing unless you add `--force`. Close the drawing in the browser first:
an open editor saves over it. `DRAW_URL` points the command at another server.

## MCP

For AI apps: add `https://<your server>/mcp` as a remote MCP server. The app opens your browser; sign in and press
**Allow**. It offers two tools, `put` and `get`.

Claude Code: `claude mcp add --transport http draw https://<your server>/mcp`, then `/mcp` to sign in.

Apps without sign-in can send a token from the account menu → Connect apps as `Authorization: Bearer <token>`.

The server runs the `draw` binary for this; the Docker image includes it. Locally, install the command line first.
