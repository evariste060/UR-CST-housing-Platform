import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { loadEnv } from 'vite';
import { defineConfig } from 'vitest/config';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');

  return {
    plugins: [react(), tailwindcss()],
    build: {
      // Flags stay separate files, so only the ones on screen are downloaded.
      assetsInlineLimit: (file: string) =>
        file.includes('country-flag-icons') ? false : undefined,
    },
    server: {
      port: 5173,
      strictPort: true,
      // Lets an ngrok tunnel share the dev server without deploying.
      allowedHosts: ['.ngrok-free.app', '.ngrok-free.dev', '.ngrok.app'],
      proxy: {
        '/api': env.API_PROXY_TARGET || 'http://localhost:4000',
        '/uploads': env.API_PROXY_TARGET || 'http://localhost:4000',
      },
    },
    test: {
      environment: 'jsdom',
      include: ['src/**/*.test.{ts,tsx}'],
      setupFiles: ['./src/test/setup.ts'],
      // Page tests click through whole journeys; a full run on a busy laptop needs more than 5s.
      testTimeout: 20_000,
    },
  };
});
