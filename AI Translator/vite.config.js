import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: './',
  build: {
    outDir: '../popup-translation-extension/translator',
    emptyOutDir: true
  },
  plugins: [
    react(),
    {
      name: 'api-translate-dev-server',
      configureServer(server) {
        server.middlewares.use(async (req, res, next) => {
          if (req.url?.startsWith('/api/') && req.method === 'POST') {
            const apiName = req.url.replace('/api/', '').split('?')[0];
            let bodyStr = '';
            req.on('data', chunk => { bodyStr += chunk; });
            req.on('end', async () => {
              try {
                req.body = bodyStr ? JSON.parse(bodyStr) : {};
                const mockRes = {
                  statusCode: 200,
                  headers: {},
                  setHeader(k, v) { res.setHeader(k, v); },
                  status(c) {
                    res.statusCode = c;
                    return mockRes;
                  },
                  json(data) {
                    res.setHeader('Content-Type', 'application/json');
                    res.end(JSON.stringify(data));
                  },
                  end() { res.end(); }
                };

                let handler;
                if (apiName === 'translate') {
                  const mod = await import('./api/translate.js');
                  handler = mod.default;
                } else if (apiName === 'notion') {
                  const mod = await import('./api/notion.js');
                  handler = mod.default;
                } else {
                  res.statusCode = 404;
                  res.setHeader('Content-Type', 'application/json');
                  res.end(JSON.stringify({ error: { message: 'Not Found' } }));
                  return;
                }

                await handler(req, mockRes);
              } catch (e) {
                res.statusCode = 500;
                res.setHeader('Content-Type', 'application/json');
                res.end(JSON.stringify({ error: { message: e.message } }));
              }
            });
            return;
          }
          next();
        });
      }
    }
  ],
  server: {
    port: 5050
  }
});
