import { defineConfig } from 'vite';

const target = 'http://127.0.0.1:' + (process.env.API_PORT || '5000');
export default defineConfig({
  server: { strictPort: true, proxy: { '/api': target } },
});
