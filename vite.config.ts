import { resolve } from "node:path"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vite"
import { vietnameseFont } from "./scripts/vite-vietnamese-font.ts"

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss(), vietnameseFont()],
  optimizeDeps: { rolldownOptions: { plugins: [vietnameseFont()] } },
  define: { "process.env.IS_PREACT": JSON.stringify("false") },
  server: { proxy: { "/api": "http://localhost:3000" } },
  resolve: {
    alias: {
      "@": resolve(import.meta.dirname, "./src"),
    },
  },
})
