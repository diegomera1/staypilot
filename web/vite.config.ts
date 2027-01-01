import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [react()],
  server: {
    host: '127.0.0.1',
    port: 6211,
    strictPort: true,
    proxy: {
      '/api/': {
        target: process.env.API_ORIGIN ?? 'http://127.0.0.1:6311',
        changeOrigin: false,
      },
    },
  },
  build: { sourcemap: false },
  test: { include: ['src/**/*.test.ts'] },
})
