import { defineConfig } from 'vite'

export default defineConfig({
  server: {
    host: true,
    allowedHosts: true     // This fixes the "Blocked request" error with Pinggy
  }
})