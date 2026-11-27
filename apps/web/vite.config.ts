import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    {
      name: 'redirect-localhost-to-loopback',
      configureServer(server) {
        server.middlewares.use((req, res, next) => {
          const host = req.headers.host || '';
          const match = /^localhost:(\d+)$/.exec(host);
          if (match && (req.method === 'GET' || req.method === 'HEAD')) {
            const parsed = new URL(req.url || '/', 'http://127.0.0.1');
            res.writeHead(302, {Location: `http://127.0.0.1:${match[1]}${parsed.pathname}${parsed.search}`});
            res.end();
            return;
          }
          next();
        });
      }
    }
  ],
  server: {
    host: '127.0.0.1',
    port: 4173,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:4174',
        changeOrigin: false
      }
    }
  }
});
