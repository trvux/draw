import { resolve } from "node:path"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vite"
import { vietnameseLocale } from "./locales/vite-plugin.ts"

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss(), vietnameseLocale()],
  define: { "process.env.IS_PREACT": JSON.stringify("false") },
  server: { proxy: { "/api": "http://localhost:3000" } },
  resolve: {
    alias: {
      "@": resolve(import.meta.dirname, "./src"),
    },
  },
})
