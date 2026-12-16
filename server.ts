import 'dotenv/config';
import { createServer } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import type { Request, Response } from 'express';
import {
  handleAdminSessionDelete,
  handleAdminSessionGet,
  handleCancelEmailOtp,
  handleEmailOtpStatusGet,
  handleSendEmailOtp,
  handleSendPasswordReset,
  handleVerifyEmailOtp,
} from './api/_lib/auth.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);

async function startServer(): Promise<void> {
  const app = express();
  const httpServer = createServer(app);
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '16kb' }));

  app.get('/api/auth/email-otp-status', async (req: Request, res: Response) => {
    await handleEmailOtpStatusGet(req, res);
  });

  app.post('/api/auth/send-email-otp', async (req: Request, res: Response) => {
    await handleSendEmailOtp(req, res);
  });

  app.post('/api/auth/verify-email-otp', async (req: Request, res: Response) => {
    await handleVerifyEmailOtp(req, res);
  });

  app.post('/api/auth/cancel-email-otp', async (req: Request, res: Response) => {
    await handleCancelEmailOtp(req, res);
  });

  app.post('/api/auth/send-password-reset', async (req: Request, res: Response) => {
    await handleSendPasswordReset(req, res);
  });

  app.get('/api/auth/admin-session', async (req: Request, res: Response) => {
    await handleAdminSessionGet(req, res);
  });

  app.delete('/api/auth/admin-session', async (req: Request, res: Response) => {
    await handleAdminSessionDelete(req, res);
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const hmrDisabled = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      plugins: hmrDisabled
        ? [
            {
              name: 'disable-vite-client-hmr-ws',
              enforce: 'post',
              transform(code: string, id: string) {
                if (id.replace(/\\/g, '/').endsWith('vite/dist/client/client.mjs')) {
                  return {
                    code: code.replace(
                      /let wsTransport = createWebSocketModuleRunnerTransport\(\{[\s\S]*?\}\);/,
                      'let wsTransport = { async connect() {}, async disconnect() {}, send() {} };'
                    ),
                    map: null,
                  };
                }
                return null;
              },
            },
          ]
        : [],
      server: {
        middlewareMode: true,
        ...(hmrDisabled ? { hmr: false, ws: false } : { ws: { server: httpServer } }),
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://localhost:${PORT}`);
  });
}

void startServer();
