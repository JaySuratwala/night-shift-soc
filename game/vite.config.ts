import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Content lives in ../content so non-developers can edit lessons without touching code.
export default defineConfig({
  plugins: [react()],
  server: { port: 5173, fs: { allow: ['..'] } },
  build: { chunkSizeWarningLimit: 2000 },
})
