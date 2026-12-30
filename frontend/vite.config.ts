import { defineConfig } from 'vite'

export default defineConfig({
  build: {
    outDir: '../src/scyes/server/static',
    emptyOutDir: true,
  },
  server: {
    proxy: {
      '/agent': 'http://localhost:8000',
      '/adk-agent': 'http://localhost:8000',
    },
  },
})
