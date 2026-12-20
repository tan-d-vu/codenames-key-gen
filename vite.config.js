import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  // Relative asset paths so the build works from a GitHub Pages
  // project subpath (/<repo>/) as well as from a domain root.
  base: './',
  plugins: [react()],
})
