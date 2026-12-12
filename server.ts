import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import type { Request, Response } from 'express';
import {
  handleAdminCodeStatus,
  handleAdminSession,
  handleCheckAdminCode,
  handleClaimAdmin,
  handleEmailOtpStatus,
  handleSendEmailOtp,
  handleSendPasswordReset,
  handleSetupAdminCode,
  handleVerifyEmailOtp,
} from './api/_lib/auth';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);

async function startServer(): Promise<void> {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '16kb' }));

  app.get('/api/auth/email-otp-status', async (_req: Request, res: Response) => {
    await handleEmailOtpStatus(res);
  });

  app.post('/api/auth/send-email-otp', async (req: Request, res: Response) => {
    await handleSendEmailOtp(req, res);
  });

  app.post('/api/auth/verify-email-otp', async (req: Request, res: Response) => {
    await handleVerifyEmailOtp(req, res);
  });

  app.post('/api/auth/send-password-reset', async (req: Request, res: Response) => {
    await handleSendPasswordReset(req, res);
  });

  app.get('/api/auth/admin-code-status', async (_req: Request, res: Response) => {
    await handleAdminCodeStatus(res);
  });

  app.post('/api/auth/setup-admin-code', async (req: Request, res: Response) => {
    await handleSetupAdminCode(req, res);
  });

  app.post('/api/auth/check-admin-code', async (req: Request, res: Response) => {
    await handleCheckAdminCode(req, res);
  });

  app.post('/api/auth/claim-admin', async (req: Request, res: Response) => {
    await handleClaimAdmin(req, res);
  });

  app.get('/api/auth/admin-session', async (req: Request, res: Response) => {
    await handleAdminSession(req, res);
  });

  app.delete('/api/auth/admin-session', async (req: Request, res: Response) => {
    await handleAdminSession(req, res);
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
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

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://localhost:${PORT}`);
  });
}

void startServer();
