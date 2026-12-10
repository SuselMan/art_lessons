import { defineConfig } from 'vite'

export default defineConfig({
  base: '/class-folders-lab/',
  build: { rollupOptions: { input: 'class-folders-lab.html' } },
})
