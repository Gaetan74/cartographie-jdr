import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// GitHub Pages sert le site sous /cartographie-jdr/
export default defineConfig({
  base: process.env.GITHUB_PAGES ? '/cartographie-jdr/' : '/',
  plugins: [react()],
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
});
