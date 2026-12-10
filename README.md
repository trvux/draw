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
