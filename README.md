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

Excalifont thiếu 92 chữ tiếng Việt. `scripts/vietnamese-font.py` ghép chúng từ chính nét của Excalifont (font gốc © Excalidraw, giấy phép OFL), kiểm tra không dấu nào chồng lấn, rồi sinh `public/vi/excalifont-vi.woff2`.
