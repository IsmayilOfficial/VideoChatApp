import express from 'express';
import fs from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';
import { createApp } from './app';
import { config } from './config/env';

async function startServer() {
  const { app, server } = createApp();
  const clientRoot = path.resolve(__dirname, '../../client');
  const clientDist = path.join(clientRoot, 'dist');

  if (config.nodeEnv !== 'production') {
    const vitePkgPath = require.resolve('vite/package.json', { paths: [clientRoot, process.cwd()] });
    const vitePkgDir = path.dirname(vitePkgPath);
    const viteEntry = pathToFileURL(path.join(vitePkgDir, 'dist/node/index.js')).href;
    const { createServer: createViteServer } = await import(viteEntry);
    const vite = await createViteServer({
      root: clientRoot,
      configFile: path.join(clientRoot, 'vite.config.ts'),
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: false,
      },
      appType: 'spa',
    });

    app.use(vite.middlewares);

    app.get('*', async (req, res, next) => {
      if (req.path.startsWith('/api') || req.path.startsWith('/socket.io')) {
        next();
        return;
      }
      try {
        const htmlPath = path.join(clientRoot, 'index.html');
        const template = fs.readFileSync(htmlPath, 'utf-8');
        const html = await vite.transformIndexHtml(req.originalUrl, template);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(html);
      } catch (err) {
        next(err);
      }
    });
  } else {
    app.use(express.static(clientDist));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api') || req.path.startsWith('/socket.io')) {
        next();
        return;
      }
      res.sendFile(path.join(clientDist, 'index.html'));
    });
  }

  server.listen(config.port, '0.0.0.0', () => {
    console.log(`[NEXORA] Server listening on http://0.0.0.0:${config.port} (${config.nodeEnv})`);
  });
}

startServer().catch((err) => {
  console.error('[NEXORA] Failed to start server:', err);
  process.exit(1);
});
