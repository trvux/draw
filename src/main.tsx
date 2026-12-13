import { StrictMode } from "react"
import { createRoot } from "react-dom/client"

import "./index.css"
import "./excalidraw-bridge.css"
import App from "./App.tsx"
import { AuthGate } from "@/components/auth-gate"
import { ConsentPage } from "@/components/consent-page"
import { ThemeProvider } from "@/components/theme-provider.tsx"

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ThemeProvider>
      <AuthGate>
        {location.pathname === "/authorize" ? <ConsentPage /> : <App />}
      </AuthGate>
    </ThemeProvider>
  </StrictMode>
)
