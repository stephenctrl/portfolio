import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  createRateLimiter,
  isSecretaryConfigured,
  runSecretaryChat,
  streamSecretaryChat,
} from './server/secretary.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(express.json({ limit: '32kb' }));

  const allowRequest = createRateLimiter(20, 60_000);

  app.get('/api/chat/status', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json({ available: isSecretaryConfigured() });
  });

  app.post('/api/chat', async (req, res) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (!allowRequest(clientIp)) {
      res.status(429).json({
        error: 'Too many messages sent in a short time. Please wait a moment and try again.',
      });
      return;
    }

    const wantsStream =
      req.headers.accept?.includes('text/event-stream') ||
      Boolean(req.body && typeof req.body === 'object' && (req.body as { stream?: unknown }).stream === true);

    if (!wantsStream) {
      const result = await runSecretaryChat(req.body);
      res.status(result.status).json(result.body);
      return;
    }

    let aborted = false;
    let headersSent = false;
    res.on('close', () => {
      if (!res.writableEnded) aborted = true;
    });

    await streamSecretaryChat(req.body, {
      isAborted: () => aborted || res.writableEnded,
      onHeaders: (status) => {
        if (headersSent || res.writableEnded) return;
        headersSent = true;
        res.status(status);
        res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache, no-transform');
        res.setHeader('Connection', 'keep-alive');
        res.setHeader('X-Accel-Buffering', 'no');
        res.flushHeaders?.();
      },
      onDelta: (text) => {
        if (res.writableEnded || aborted) return;
        res.write(`data: ${JSON.stringify({ delta: text })}\n\n`);
      },
      onDone: (cached) => {
        if (res.writableEnded || aborted) return;
        res.write(`data: ${JSON.stringify({ done: true, cached: Boolean(cached) })}\n\n`);
        res.end();
      },
      onError: (status, error) => {
        if (res.writableEnded || aborted) return;
        if (!headersSent) {
          res.status(status).json({ error });
          return;
        }
        res.write(`data: ${JSON.stringify({ error })}\n\n`);
        res.end();
      },
    });
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    const indexHtml = path.join(distDir, 'index.html');
    app.use(
      express.static(distDir, {
        setHeaders: (res, filePath) => {
          if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          } else if (filePath.includes(`${path.sep}previews${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=604800, stale-while-revalidate=86400');
          } else if (filePath.endsWith('.html')) {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      })
    );
    app.use((req, res, next) => {
      if (req.method !== 'GET' || req.path.startsWith('/api/')) {
        next();
        return;
      }
      if (fs.existsSync(indexHtml)) {
        res.setHeader('Cache-Control', 'no-cache');
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Tabletop portfolio server running at http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
