import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

// The monorepo keeps one .env at the repo root (see .env.example) that both apps/api and
// apps/web read. Point Vite's envDir there so VITE_* vars (e.g. VITE_GOOGLE_CLIENT_ID) resolve;
// by default Vite only looks in apps/web, where no .env exists, silently ignoring them.
const repoEnvDir = fileURLToPath(new URL('../..', import.meta.url));

// The proxy follows the API `PORT` by default. Set API_PROXY_TARGET only when the API
// is hosted at a different address.
export default defineConfig(({ mode }) => {
  const fileEnv = loadEnv(mode, repoEnvDir, ['API_PROXY_TARGET', 'PORT']);
  const apiPort = process.env.PORT?.trim() || fileEnv.PORT?.trim() || '4000';
  const apiProxyTarget =
    process.env.API_PROXY_TARGET?.trim() ||
    fileEnv.API_PROXY_TARGET?.trim() ||
    `http://127.0.0.1:${apiPort}`;

  return {
    plugins: [react()],
    envDir: repoEnvDir,
    server: {
      port: 5173,
      watch: {
        ignored: ['**/packages/shared/dist/**'],
      },
      // Proxy API calls to the local API server so the browser stays same-origin in development.
      // This removes the cross-origin/CORS dependency that made sign-in fail as a "network" error.
      proxy: {
        '/api': {
          target: apiProxyTarget,
          changeOrigin: true,
          // When MongoDB is unavailable, apps/api exits before listening. Return a clean 503 in
          // the API error contract instead of Vite's empty-bodied proxy error.
          configure: (proxy) => {
            proxy.on('error', (_err, _req, res) => {
              if (!('writeHead' in res) || res.headersSent || res.writableEnded) return;
              res.writeHead(503, { 'Content-Type': 'application/json' });
              res.end(
                JSON.stringify({
                  error: {
                    code: 'SERVICE_UNAVAILABLE',
                    message: 'API is unavailable. Start apps/api and ensure MongoDB is running.',
                  },
                }),
              );
            });
          },
        },
      },
    },
  };
});
