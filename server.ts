import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import type { Request, Response } from 'express';
import nodemailer from 'nodemailer';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const OTP_TTL_MS = 10 * 60 * 1000;
const OTP_RESEND_COOLDOWN_MS = 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;

const OTP_SIGNING_SECRET =
  process.env.OTP_SIGNING_SECRET?.trim() || crypto.randomBytes(32).toString('hex');

interface OtpRecord {
  hash: Buffer;
  email: string;
  expiresAt: number;
  resendAvailableAt: number;
  attemptsLeft: number;
}

const otpStore = new Map<string, OtpRecord>();

const ADMIN_RATE_LIMIT_MAX_ATTEMPTS = 5;
const ADMIN_RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;

interface ClaimedAdminCodeRecord {
  salt: string;
  hash: Buffer;
}

interface RateLimitRecord {
  failures: number;
  lockedUntil: number;
}

let claimedAdminCodeRecord: ClaimedAdminCodeRecord | null = null;
const adminCodeRateLimits = new Map<string, RateLimitRecord>();
const verifiedAdminUids = new Set<string>();

function getEnvAdminCode(): string {
  return process.env.ADMIN_ACCESS_CODE?.trim() || '';
}

function isAdminCodeConfigured(): boolean {
  return Boolean(getEnvAdminCode() || claimedAdminCodeRecord);
}

function verifySubmittedAdminCode(candidateCode: string): boolean {
  const envCode = getEnvAdminCode();
  if (envCode) {
    const a = crypto.createHmac('sha256', OTP_SIGNING_SECRET).update(envCode).digest();
    const b = crypto.createHmac('sha256', OTP_SIGNING_SECRET).update(candidateCode).digest();
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }
  if (claimedAdminCodeRecord) {
    const candidateHash = crypto.scryptSync(candidateCode, claimedAdminCodeRecord.salt, 64);
    return (
      candidateHash.length === claimedAdminCodeRecord.hash.length &&
      crypto.timingSafeEqual(claimedAdminCodeRecord.hash, candidateHash)
    );
  }
  return false;
}

function checkRateLimitLocked(key: string): number | null {
  const now = Date.now();
  const entry = adminCodeRateLimits.get(key);
  if (!entry) return null;
  if (entry.lockedUntil > now) {
    return Math.max(1, Math.ceil((entry.lockedUntil - now) / 1000));
  }
  if (entry.lockedUntil > 0 && entry.lockedUntil <= now) {
    adminCodeRateLimits.delete(key);
  }
  return null;
}

function recordAdminCodeFailure(key: string): number | null {
  const now = Date.now();
  const existing = adminCodeRateLimits.get(key) || { failures: 0, lockedUntil: 0 };
  existing.failures += 1;
  if (existing.failures >= ADMIN_RATE_LIMIT_MAX_ATTEMPTS) {
    existing.lockedUntil = now + ADMIN_RATE_LIMIT_WINDOW_MS;
    existing.failures = 0;
    adminCodeRateLimits.set(key, existing);
    return Math.ceil(ADMIN_RATE_LIMIT_WINDOW_MS / 1000);
  }
  adminCodeRateLimits.set(key, existing);
  return null;
}

function clearAdminCodeFailures(key: string): void {
  adminCodeRateLimits.delete(key);
}

function readFirebaseApiKey(): string {
  try {
    const raw = fs.readFileSync(path.join(__dirname, 'firebase-applet-config.json'), 'utf8');
    const parsed = JSON.parse(raw) as { apiKey?: string };
    return typeof parsed.apiKey === 'string' ? parsed.apiKey.trim() : '';
  } catch {
    return '';
  }
}

const FIREBASE_API_KEY = readFirebaseApiKey();

function pruneExpiredOtps(): void {
  const now = Date.now();
  for (const [uid, record] of otpStore.entries()) {
    if (record.expiresAt <= now) {
      otpStore.delete(uid);
    }
  }
}

function hashOtp(uid: string, email: string, code: string): Buffer {
  return crypto
    .createHmac('sha256', OTP_SIGNING_SECRET)
    .update(`${uid}:${email.toLowerCase()}:${code}`)
    .digest();
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getEmailTransportStatus(): {
  configured: boolean;
  provider: 'smtp' | 'resend' | null;
} {
  const smtpUser = process.env.SMTP_USER?.trim();
  const smtpPass = process.env.SMTP_PASS?.trim();
  if (smtpUser && smtpPass) {
    return { configured: true, provider: 'smtp' };
  }
  if (process.env.RESEND_API_KEY?.trim()) {
    return { configured: true, provider: 'resend' };
  }
  return { configured: false, provider: null };
}

interface VerifiedFirebaseUser {
  uid: string;
  email: string;
  displayName?: string;
}

async function verifyFirebaseBearerToken(req: Request): Promise<VerifiedFirebaseUser | null> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const idToken = authHeader.slice('Bearer '.length).trim();
  if (!idToken || idToken.length > 8192 || !FIREBASE_API_KEY) {
    return null;
  }

  try {
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(FIREBASE_API_KEY)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );
    if (!resp.ok) {
      return null;
    }
    const data = (await resp.json()) as {
      users?: Array<{
        localId?: string;
        email?: string;
        displayName?: string;
        disabled?: boolean;
      }>;
    };
    const user = data.users?.[0];
    if (!user?.localId || !user.email || user.disabled) {
      return null;
    }
    return {
      uid: user.localId,
      email: user.email.trim().toLowerCase(),
      displayName: user.displayName?.trim(),
    };
  } catch {
    return null;
  }
}

async function sendVerificationCodeEmail(params: {
  toEmail: string;
  recipientName?: string;
  code: string;
}): Promise<void> {
  const { toEmail, recipientName, code } = params;
  const safeName = escapeHtml(recipientName || 'Customer');
  const safeCode = escapeHtml(code);
  const subject = `${code} is your Arefin Mart verification code`;

  const textBody = [
    `Hello ${recipientName || 'Customer'},`,
    '',
    `Your Arefin Mart 6-digit email verification code is: ${code}`,
    '',
    'Copy this code and paste it on the website to verify your email address.',
    'This code expires in 10 minutes. If you did not request this code, you can ignore this email.',
    '',
    'Arefin Mart',
  ].join('\n');

  const htmlBody = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background:#09090b; color:#fafafa; padding:32px 20px;">
      <div style="max-width:460px; margin:0 auto; background:#111114; border:1px solid rgba(255,20,40,0.35); border-radius:16px; padding:28px;">
        <p style="margin:0 0 6px; font-size:12px; letter-spacing:0.12em; text-transform:uppercase; color:#ff4d5d; font-weight:700;">
          Arefin Mart
        </p>
        <h1 style="margin:0 0 14px; font-size:20px; font-weight:700; color:#ffffff;">
          Verify your email address
        </h1>
        <p style="margin:0 0 18px; font-size:14px; line-height:1.6; color:#a1a1aa;">
          Hello ${safeName}, copy the 6-digit verification code below and paste it back into the Arefin Mart verification box:
        </p>
        <div style="margin:0 0 18px; padding:16px; background:#050507; border:1px solid rgba(255,255,255,0.12); border-radius:12px; text-align:center;">
          <span style="font-family:'Courier New', monospace; font-size:32px; font-weight:700; letter-spacing:0.25em; color:#ffffff;">
            ${safeCode}
          </span>
        </div>
        <p style="margin:0; font-size:12px; line-height:1.5; color:#71717a;">
          This code expires in 10 minutes and can only be used once. If you did not request this verification code, please ignore this email.
        </p>
      </div>
    </div>
  `;

  const rawSmtpUser = process.env.SMTP_USER?.trim();
  const rawSmtpPass = process.env.SMTP_PASS?.trim();
  if (rawSmtpUser && rawSmtpPass) {
    const host = process.env.SMTP_HOST?.trim() || 'smtp.gmail.com';
    const port = Number(process.env.SMTP_PORT || 465);
    const fromAddress = process.env.SMTP_FROM?.trim() || `"Arefin Mart" <${rawSmtpUser}>`;
    const normalizedPass = host.toLowerCase().includes('gmail.com')
      ? rawSmtpPass.replace(/\s+/g, '')
      : rawSmtpPass;

    const transporter = nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      auth: {
        user: rawSmtpUser,
        pass: normalizedPass,
      },
    });

    await transporter.sendMail({
      from: fromAddress,
      to: toEmail,
      subject,
      text: textBody,
      html: htmlBody,
    });
    return;
  }

  const resendKey = process.env.RESEND_API_KEY?.trim();
  if (resendKey) {
    const fromAddress = process.env.SMTP_FROM?.trim() || 'Arefin Mart <onboarding@resend.dev>';
    const resp = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromAddress,
        to: [toEmail],
        subject,
        text: textBody,
        html: htmlBody,
      }),
    });
    if (!resp.ok) {
      throw new Error(`Email provider rejected request (${resp.status})`);
    }
    return;
  }

  throw new Error('EMAIL_TRANSPORT_NOT_CONFIGURED');
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '16kb' }));

  app.get('/api/auth/email-otp-status', (_req: Request, res: Response) => {
    const status = getEmailTransportStatus();
    res.json({
      configured: status.configured,
    });
  });

  app.post('/api/auth/send-email-otp', async (req: Request, res: Response) => {
    pruneExpiredOtps();

    const verifiedUser = await verifyFirebaseBearerToken(req);
    if (!verifiedUser) {
      res.status(401).json({
        ok: false,
        error: 'Please sign in first before requesting a verification code.',
      });
      return;
    }

    const transport = getEmailTransportStatus();
    if (!transport.configured) {
      res.status(503).json({
        ok: false,
        code: 'EMAIL_TRANSPORT_NOT_CONFIGURED',
        error:
          'Gmail verification email sender is not configured yet. Add SMTP_USER and a Gmail App Password (SMTP_PASS) in Settings -> Secrets to send real verification codes.',
      });
      return;
    }

    const now = Date.now();
    const existing = otpStore.get(verifiedUser.uid);
    if (existing && now < existing.resendAvailableAt) {
      const retryAfterSec = Math.max(1, Math.ceil((existing.resendAvailableAt - now) / 1000));
      res.status(429).json({
        ok: false,
        code: 'RESEND_COOLDOWN',
        retryAfterSec,
        error: `Please wait ${retryAfterSec}s before requesting another code.`,
      });
      return;
    }

    const code = String(crypto.randomInt(100000, 1000000));
    const record: OtpRecord = {
      hash: hashOtp(verifiedUser.uid, verifiedUser.email, code),
      email: verifiedUser.email,
      expiresAt: now + OTP_TTL_MS,
      resendAvailableAt: now + OTP_RESEND_COOLDOWN_MS,
      attemptsLeft: OTP_MAX_ATTEMPTS,
    };
    otpStore.set(verifiedUser.uid, record);

    try {
      await sendVerificationCodeEmail({
        toEmail: verifiedUser.email,
        recipientName: verifiedUser.displayName,
        code,
      });

      res.json({
        ok: true,
        email: verifiedUser.email,
        cooldownSeconds: Math.round(OTP_RESEND_COOLDOWN_MS / 1000),
        expiresInSeconds: Math.round(OTP_TTL_MS / 1000),
      });
    } catch {
      otpStore.delete(verifiedUser.uid);
      res.status(502).json({
        ok: false,
        code: 'EMAIL_SEND_FAILED',
        error:
          'We could not deliver the verification email right now. Please verify the email server configuration and try again.',
      });
    }
  });

  app.post('/api/auth/verify-email-otp', async (req: Request, res: Response) => {
    pruneExpiredOtps();

    const verifiedUser = await verifyFirebaseBearerToken(req);
    if (!verifiedUser) {
      res.status(401).json({
        ok: false,
        error: 'Session expired. Please sign in again.',
      });
      return;
    }

    const rawCode =
      typeof (req.body as { code?: unknown } | undefined)?.code === 'string'
        ? (req.body as { code: string }).code
        : '';
    const digits = rawCode.replace(/\D/g, '');
    if (digits.length !== 6) {
      res.status(400).json({
        ok: false,
        error: 'Please enter the exact 6-digit verification code sent to your email.',
      });
      return;
    }

    const record = otpStore.get(verifiedUser.uid);
    if (!record || record.email !== verifiedUser.email) {
      res.status(400).json({
        ok: false,
        error: 'No active verification code found. Click "Resend Code" to receive a new code.',
      });
      return;
    }

    if (Date.now() > record.expiresAt) {
      otpStore.delete(verifiedUser.uid);
      res.status(400).json({
        ok: false,
        error: 'Your verification code has expired. Click "Resend Code" to get a new one.',
      });
      return;
    }

    if (record.attemptsLeft <= 0) {
      otpStore.delete(verifiedUser.uid);
      res.status(429).json({
        ok: false,
        error: 'Too many failed attempts. Request a fresh verification code.',
      });
      return;
    }

    const candidateHash = hashOtp(verifiedUser.uid, verifiedUser.email, digits);
    const isValid =
      candidateHash.length === record.hash.length &&
      crypto.timingSafeEqual(record.hash, candidateHash);

    if (!isValid) {
      record.attemptsLeft -= 1;
      if (record.attemptsLeft <= 0) {
        otpStore.delete(verifiedUser.uid);
        res.status(429).json({
          ok: false,
          error: 'Too many incorrect attempts. Please click "Resend Code" for a new code.',
        });
        return;
      }
      res.status(400).json({
        ok: false,
        error: `Incorrect verification code. ${record.attemptsLeft} attempt${
          record.attemptsLeft === 1 ? '' : 's'
        } remaining.`,
      });
      return;
    }

    otpStore.delete(verifiedUser.uid);
    res.json({
      ok: true,
      email: verifiedUser.email,
      verifiedAt: new Date().toISOString(),
    });
  });

  app.get('/api/auth/admin-code-status', (_req: Request, res: Response) => {
    const source = getEnvAdminCode() ? 'env' : claimedAdminCodeRecord ? 'claimed' : 'none';
    res.json({
      configured: isAdminCodeConfigured(),
      source,
    });
  });

  app.post('/api/auth/setup-admin-code', async (req: Request, res: Response) => {
    const verifiedUser = await verifyFirebaseBearerToken(req);
    if (!verifiedUser || !verifiedAdminUids.has(verifiedUser.uid)) {
      res.status(403).json({
        ok: false,
        error: 'Only an active verified admin can configure the signup admin access code.',
      });
      return;
    }

    if (getEnvAdminCode()) {
      res.status(409).json({
        ok: false,
        error: 'ADMIN_ACCESS_CODE is already configured in server Secrets.',
      });
      return;
    }

    if (claimedAdminCodeRecord) {
      res.status(409).json({
        ok: false,
        error: 'A signup admin access code has already been claimed for this server session.',
      });
      return;
    }

    const rawCode =
      typeof (req.body as { code?: unknown } | undefined)?.code === 'string'
        ? (req.body as { code: string }).code.trim()
        : '';
    if (!/^\d{6}$/.test(rawCode)) {
      res.status(400).json({
        ok: false,
        error: 'Admin access code must be an exact 6-digit number.',
      });
      return;
    }

    const salt = crypto.randomBytes(16).toString('hex');
    const hash = crypto.scryptSync(rawCode, salt, 64);
    claimedAdminCodeRecord = { salt, hash };
    res.json({ ok: true, configured: true });
  });

  app.post('/api/auth/check-admin-code', (req: Request, res: Response) => {
    const ipKey = `ip:${req.ip || 'unknown'}`;
    const lockedSec = checkRateLimitLocked(ipKey);
    if (lockedSec !== null) {
      res.status(429).json({
        ok: false,
        code: 'RATE_LIMITED',
        error: `Too many invalid admin code attempts. Try again in ${Math.ceil(lockedSec / 60)} minute(s).`,
      });
      return;
    }

    if (!isAdminCodeConfigured()) {
      res.status(503).json({
        ok: false,
        code: 'ADMIN_CODE_NOT_CONFIGURED',
        error:
          'Admin access code is not configured on the server yet. Ask the store owner to add ADMIN_ACCESS_CODE in Secrets (or clear the Admin Code box to register as a customer).',
      });
      return;
    }

    const rawCode =
      typeof (req.body as { code?: unknown } | undefined)?.code === 'string'
        ? (req.body as { code: string }).code.trim()
        : '';
    if (!/^\d{6}$/.test(rawCode)) {
      res.status(400).json({
        ok: false,
        code: 'INVALID_ADMIN_CODE',
        error: 'Admin access code must be 6 digits (or leave it empty for a customer account).',
      });
      return;
    }

    if (!verifySubmittedAdminCode(rawCode)) {
      const lockSeconds = recordAdminCodeFailure(ipKey);
      res.status(lockSeconds ? 429 : 400).json({
        ok: false,
        code: lockSeconds ? 'RATE_LIMITED' : 'INVALID_ADMIN_CODE',
        error: lockSeconds
          ? 'Too many incorrect admin code attempts. Please try again in 15 minutes or leave the field blank.'
          : 'Invalid 6-digit admin access code. Clear the Admin Code field to create a customer account.',
      });
      return;
    }

    clearAdminCodeFailures(ipKey);
    res.json({ ok: true });
  });

  app.post('/api/auth/claim-admin', async (req: Request, res: Response) => {
    const verifiedUser = await verifyFirebaseBearerToken(req);
    if (!verifiedUser) {
      res.status(401).json({
        ok: false,
        error: 'Authentication required to claim admin access.',
      });
      return;
    }

    const limitKey = `uid:${verifiedUser.uid}`;
    const lockedSec = checkRateLimitLocked(limitKey);
    if (lockedSec !== null) {
      res.status(429).json({
        ok: false,
        code: 'RATE_LIMITED',
        error: `Too many invalid attempts. Try again in ${Math.ceil(lockedSec / 60)} minute(s).`,
      });
      return;
    }

    if (!isAdminCodeConfigured()) {
      res.status(503).json({
        ok: false,
        code: 'ADMIN_CODE_NOT_CONFIGURED',
        error: 'Admin access code is not configured on the server.',
      });
      return;
    }

    const rawCode =
      typeof (req.body as { code?: unknown } | undefined)?.code === 'string'
        ? (req.body as { code: string }).code.trim()
        : '';
    if (!/^\d{6}$/.test(rawCode) || !verifySubmittedAdminCode(rawCode)) {
      const lockSeconds = recordAdminCodeFailure(limitKey);
      res.status(lockSeconds ? 429 : 403).json({
        ok: false,
        code: lockSeconds ? 'RATE_LIMITED' : 'INVALID_ADMIN_CODE',
        error: 'Invalid 6-digit admin access code.',
      });
      return;
    }

    clearAdminCodeFailures(limitKey);
    verifiedAdminUids.add(verifiedUser.uid);
    res.json({
      ok: true,
      uid: verifiedUser.uid,
      isAdmin: true,
    });
  });

  app.get('/api/auth/admin-session', async (req: Request, res: Response) => {
    const verifiedUser = await verifyFirebaseBearerToken(req);
    if (!verifiedUser) {
      res.status(401).json({ ok: false, isAdmin: false });
      return;
    }
    res.json({
      ok: true,
      isAdmin: verifiedAdminUids.has(verifiedUser.uid),
    });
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
