import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig(({ command, mode }) => {
  // A missing or malformed API URL would bake "undefined/api/v1" into the bundle; fail the build.
  const { VITE_API_URL = '' } = loadEnv(mode, process.cwd(), 'VITE_');
  if (command === 'build' && !/^https?:\/\/[^/\s]+$/.test(VITE_API_URL)) {
    throw new Error('VITE_API_URL must be an origin such as https://api.example.com (no path)');
  }
  return {
    plugins: [react(), tailwindcss()],
    resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  };
});
