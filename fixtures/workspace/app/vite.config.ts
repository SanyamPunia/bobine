import react from "@vitejs/plugin-react"
import { defineConfig } from "vite"

/* the runner serves the whole workspace, so the build lives under /app/dist */
export default defineConfig({ plugins: [react()], base: "/app/dist/" })
