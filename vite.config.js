import { defineConfig } from 'vite';
import { configDefaults } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: process.env.GITHUB_PAGES ? '/Mygr8/' : '/',
  plugins: [react()],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: './src/setupTests.js',
    // supabase/tests/** are integration tests against a live local Supabase
    // stack (docker + env vars), run via their own config
    // (supabase/vitest.config.js), not swept into the default `npm test`.
    exclude: [...configDefaults.exclude, 'supabase/**'],
  },
});
