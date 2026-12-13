import { createCn } from "cn/config"

/** Gộp class Tailwind. Biết thêm các bán kính riêng của design system (`--radius-pill`, `--radius-dialog` trong index.css) để `rounded-lg` ở nơi gọi ghi đè đúng `rounded-pill` của component. */
export const cn = createCn({
  extend: { classGroups: { rounded: [{ rounded: ["pill", "dialog"] }] } },
})
