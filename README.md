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
```

`put` does not replace an existing drawing unless you add `--force`. Close the drawing in the browser first:
an open editor saves over it. `DRAW_URL` points the command at another server.

## MCP

For AI apps: add `https://<your server>/mcp` as a remote MCP server. The app opens your browser; sign in and press
**Allow**. It offers two tools, `put` and `get`.

Claude Code: `claude mcp add --transport http draw https://<your server>/mcp`, then `/mcp` to sign in.

Apps without sign-in can send a token from the account menu → Connect apps as `Authorization: Bearer <token>`.

The server runs the `draw` binary for this; the Docker image includes it. Locally, install the command line first.
