import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  root: 'web',
  plugins: [react(), tailwindcss()],
  server: {
    port: 3121,
    host: '127.0.0.1',
    proxy: {
      '/api': { target: 'http://127.0.0.1:3120', changeOrigin: true },
    },
  },
  build: { outDir: 'dist', emptyOutDir: true },
})
