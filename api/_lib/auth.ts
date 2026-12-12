import crypto from 'node:crypto';
import fs from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';
import nodemailer from 'nodemailer';
import {
  buildEmailVerificationTemplate,
  buildPasswordResetTemplate,
} from './emailTemplates';
import {
  getFirebaseAdminAuth,
  isAdminSdkPermissionOrCredentialError,
} from './firebaseAdmin';

export const OTP_TTL_MS = 5 * 60 * 1000;
export const OTP_RESEND_COOLDOWN_MS = 60 * 1000;
export const OTP_MAX_ATTEMPTS = 5;
export const RESET_RESEND_COOLDOWN_MS = 60 * 1000;

const ADMIN_RATE_LIMIT_MAX_ATTEMPTS = 5;
const ADMIN_RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;

export interface ApiRequest extends IncomingMessage {
  body?: unknown;
  ip?: string;
}

export type ApiResponse = ServerResponse<IncomingMessage>;

export interface VerifiedFirebaseUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  displayName?: string;
}

interface OtpRecord {
  jti: string;
  hash: Buffer;
  email: string;
  expiresAt: number;
  resendAvailableAt: number;
  attemptsLeft: number;
}

interface SignedOtpPayload {
  v: 1;
  jti: string;
  uid: string;
  email: string;
  otpHash: string;
  iat: number;
  exp: number;
  resendAt: number;
  attemptsLeft: number;
}

interface ClaimedAdminCodeRecord {
  salt: string;
  hash: Buffer;
}

interface RateLimitRecord {
  failures: number;
  lockedUntil: number;
}

interface SharedAuthMemoryState {
  otpStore: Map<string, OtpRecord>;
  consumedJtis: Map<string, number>;
  jtiAttemptsLeft: Map<string, number>;
  passwordResetCooldowns: Map<string, number>;
  claimedAdminCodeRecord: ClaimedAdminCodeRecord | null;
  adminCodeRateLimits: Map<string, RateLimitRecord>;
  verifiedAdminUids: Set<string>;
  ephemeralFallbackSecret: string | null;
}

const globalForAuth = globalThis as typeof globalThis & {
  __arefinMartAuthState?: SharedAuthMemoryState;
};

const authState: SharedAuthMemoryState =
  globalForAuth.__arefinMartAuthState ||
  (globalForAuth.__arefinMartAuthState = {
    otpStore: new Map<string, OtpRecord>(),
    consumedJtis: new Map<string, number>(),
    jtiAttemptsLeft: new Map<string, number>(),
    passwordResetCooldowns: new Map<string, number>(),
    claimedAdminCodeRecord: null,
    adminCodeRateLimits: new Map<string, RateLimitRecord>(),
    verifiedAdminUids: new Set<string>(),
    ephemeralFallbackSecret: null,
  });

function cleanEnvSecret(value?: string): string {
  let cleaned = typeof value === 'string' ? value.trim() : '';
  while (
    cleaned.length >= 2 &&
    ((cleaned.startsWith('"') && cleaned.endsWith('"')) ||
      (cleaned.startsWith("'") && cleaned.endsWith("'")))
  ) {
    cleaned = cleaned.slice(1, -1).trim();
  }
  return cleaned;
}

export function readFirebaseApiKey(): string {
  const envKey =
    cleanEnvSecret(process.env.FIREBASE_API_KEY) ||
    cleanEnvSecret(process.env.VITE_FIREBASE_API_KEY);
  if (envKey) return envKey;

  const candidates = [
    path.resolve(process.cwd(), 'firebase-applet-config.json'),
    path.resolve(process.cwd(), '../firebase-applet-config.json'),
    path.resolve(process.cwd(), '../../firebase-applet-config.json'),
  ];
  for (const filePath of candidates) {
    try {
      if (!fs.existsSync(filePath)) continue;
      const raw = fs.readFileSync(filePath, 'utf8');
      const parsed = JSON.parse(raw) as { apiKey?: string };
      if (typeof parsed.apiKey === 'string' && parsed.apiKey.trim()) {
        return parsed.apiKey.trim();
      }
    } catch {
      // Try next candidate
    }
  }
  return '';
}

function getOtpSigningSecret(): string {
  const explicit = cleanEnvSecret(process.env.OTP_SIGNING_SECRET);
  if (explicit) return explicit;

  // In stateless serverless environments (e.g. Vercel), derive a consistent
  // server-only HMAC key from server-side secrets so send/verify lambdas align.
  const smtpPass = cleanEnvSecret(process.env.SMTP_PASS);
  const smtpUser = cleanEnvSecret(process.env.SMTP_USER);
  const resendKey = cleanEnvSecret(process.env.RESEND_API_KEY);
  const adminCode = cleanEnvSecret(process.env.ADMIN_ACCESS_CODE);
  const apiKey = readFirebaseApiKey();

  if (smtpPass || resendKey || adminCode) {
    return crypto
      .createHmac('sha256', smtpPass || resendKey || adminCode)
      .update(`arefin-mart-otp-v1:${smtpUser}:${apiKey}`)
      .digest('hex');
  }

  if (!authState.ephemeralFallbackSecret) {
    authState.ephemeralFallbackSecret = crypto.randomBytes(32).toString('hex');
  }
  return authState.ephemeralFallbackSecret;
}

export function sendJson(res: ApiResponse, statusCode: number, payload: unknown): void {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(payload));
}

export async function readJsonBody<T extends Record<string, unknown>>(req: ApiRequest): Promise<T> {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
    return req.body as T;
  }
  if (typeof req.body === 'string') {
    try {
      return JSON.parse(req.body) as T;
    } catch {
      return {} as T;
    }
  }

  return await new Promise<T>((resolve) => {
    const chunks: Buffer[] = [];
    let totalBytes = 0;
    const maxBytes = 16 * 1024;
    let settled = false;

    const finish = (val: T) => {
      if (!settled) {
        settled = true;
        resolve(val);
      }
    };

    req.on('data', (chunk: Buffer | string) => {
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      totalBytes += buf.length;
      if (totalBytes > maxBytes) {
        finish({} as T);
        return;
      }
      chunks.push(buf);
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) {
        finish({} as T);
        return;
      }
      try {
        finish(JSON.parse(raw) as T);
      } catch {
        finish({} as T);
      }
    });
    req.on('error', () => finish({} as T));
  });
}

export function getClientIp(req: ApiRequest): string {
  if (typeof req.ip === 'string' && req.ip) return req.ip;
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim();
  }
  if (Array.isArray(fwd) && fwd[0]) {
    return fwd[0].trim();
  }
  return req.socket?.remoteAddress || 'unknown';
}

export function getEmailTransportStatus(): {
  configured: boolean;
  provider: 'smtp' | 'resend' | null;
} {
  const smtpUser = cleanEnvSecret(process.env.SMTP_USER);
  const smtpPass = cleanEnvSecret(process.env.SMTP_PASS);
  if (smtpUser && smtpPass) {
    return { configured: true, provider: 'smtp' };
  }
  if (cleanEnvSecret(process.env.RESEND_API_KEY)) {
    return { configured: true, provider: 'resend' };
  }
  return { configured: false, provider: null };
}

function sanitizeOriginCandidate(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
}

export function resolveAppBaseUrl(req: ApiRequest): string {
  const envAppUrl = sanitizeOriginCandidate(cleanEnvSecret(process.env.APP_URL));

  const originHeader = Array.isArray(req.headers.origin)
    ? req.headers.origin[0]
    : req.headers.origin;
  const fromOrigin = sanitizeOriginCandidate(originHeader);
  if (fromOrigin) return fromOrigin;

  const forwardedHost = req.headers['x-forwarded-host'];
  const rawHost = Array.isArray(forwardedHost)
    ? forwardedHost[0]
    : forwardedHost || req.headers.host;
  if (typeof rawHost === 'string') {
    const host = rawHost.split(',')[0].trim();
    if (/^[a-zA-Z0-9.-]+(:\d{1,5})?$/.test(host)) {
      const forwardedProto = req.headers['x-forwarded-proto'];
      const rawProto = Array.isArray(forwardedProto)
        ? forwardedProto[0]
        : forwardedProto;
      const proto =
        rawProto === 'http' || host.startsWith('localhost') || host.startsWith('127.0.0.1')
          ? 'http'
          : 'https';
      const fromHost = sanitizeOriginCandidate(`${proto}://${host}`);
      if (fromHost) return fromHost;
    }
  }

  return envAppUrl || 'https://arefinmart.vercel.app';
}

export async function verifyFirebaseBearerToken(req: ApiRequest): Promise<VerifiedFirebaseUser | null> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const idToken = authHeader.slice('Bearer '.length).trim();
  if (!idToken || idToken.length > 8192) {
    return null;
  }

  try {
    const decoded = await getFirebaseAdminAuth().verifyIdToken(idToken);
    if (!decoded?.uid || !decoded?.email) {
      return null;
    }
    return {
      uid: decoded.uid,
      email: decoded.email.trim().toLowerCase(),
      emailVerified: Boolean(decoded.email_verified),
      displayName: typeof decoded.name === 'string' ? decoded.name.trim() : undefined,
    };
  } catch (adminErr) {
    const adminCode =
      typeof adminErr === 'object' && adminErr !== null && 'code' in adminErr
        ? String((adminErr as { code?: unknown }).code || '').toLowerCase()
        : '';
    if (
      adminCode.includes('id-token-expired') ||
      adminCode.includes('id-token-revoked') ||
      adminCode.includes('argument-error') ||
      adminCode.includes('invalid-id-token') ||
      adminCode.includes('user-disabled')
    ) {
      return null;
    }
  }

  const firebaseApiKey = readFirebaseApiKey();
  if (!firebaseApiKey) {
    return null;
  }

  try {
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseApiKey)}`,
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
        emailVerified?: boolean;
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
      emailVerified: Boolean(user.emailVerified),
      displayName: user.displayName?.trim(),
    };
  } catch {
    return null;
  }
}

function hashOtp(uid: string, email: string, jti: string, code: string): Buffer {
  return crypto
    .createHmac('sha256', getOtpSigningSecret())
    .update(`${uid}:${email.toLowerCase()}:${jti}:${code}`)
    .digest();
}

function signChallengePayload(payload: SignedOtpPayload): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getOtpSigningSecret())
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyChallengeToken(token: string): SignedOtpPayload | null {
  if (!token || typeof token !== 'string' || token.length > 2048) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', getOtpSigningSecret())
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as Partial<SignedOtpPayload>;
    if (
      parsed.v !== 1 ||
      typeof parsed.jti !== 'string' ||
      typeof parsed.uid !== 'string' ||
      typeof parsed.email !== 'string' ||
      typeof parsed.otpHash !== 'string' ||
      typeof parsed.exp !== 'number' ||
      typeof parsed.resendAt !== 'number' ||
      typeof parsed.attemptsLeft !== 'number'
    ) {
      return null;
    }
    return parsed as SignedOtpPayload;
  } catch {
    return null;
  }
}

function pruneExpiredOtps(): void {
  const now = Date.now();
  for (const [uid, record] of authState.otpStore.entries()) {
    if (record.expiresAt <= now) {
      authState.otpStore.delete(uid);
    }
  }
  for (const [jti, exp] of authState.consumedJtis.entries()) {
    if (exp <= now) {
      authState.consumedJtis.delete(jti);
      authState.jtiAttemptsLeft.delete(jti);
    }
  }
}

async function sendTransactionalEmail(params: {
  toEmail: string;
  subject: string;
  text: string;
  html: string;
}): Promise<void> {
  const { toEmail, subject, text, html } = params;

  const rawSmtpUser = cleanEnvSecret(process.env.SMTP_USER);
  const rawSmtpPass = cleanEnvSecret(process.env.SMTP_PASS);
  if (rawSmtpUser && rawSmtpPass) {
    const host = cleanEnvSecret(process.env.SMTP_HOST) || 'smtp.gmail.com';
    const port = Number(cleanEnvSecret(process.env.SMTP_PORT) || 465);
    const fromAddress = cleanEnvSecret(process.env.SMTP_FROM) || `"Arefin Mart" <${rawSmtpUser}>`;
    const isGmail = host.toLowerCase().includes('gmail.com');
    const normalizedPass = isGmail ? rawSmtpPass.replace(/\s+/g, '') : rawSmtpPass;

    const transporter = nodemailer.createTransport({
      ...(isGmail ? { service: 'gmail' } : { host, port, secure: port === 465 }),
      auth: {
        user: rawSmtpUser,
        pass: normalizedPass,
      },
    });

    await transporter.sendMail({
      from: fromAddress,
      to: toEmail,
      subject,
      text,
      html,
    });
    return;
  }

  const resendKey = cleanEnvSecret(process.env.RESEND_API_KEY);
  if (resendKey) {
    const fromAddress =
      cleanEnvSecret(process.env.SMTP_FROM) || 'Arefin Mart <onboarding@resend.dev>';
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
        text,
        html,
      }),
    });
    if (!resp.ok) {
      throw new Error(`Email provider rejected request (${resp.status})`);
    }
    return;
  }

  throw new Error('EMAIL_TRANSPORT_NOT_CONFIGURED');
}

export async function sendVerificationCodeEmail(params: {
  toEmail: string;
  recipientName?: string;
  code: string;
  verificationUrl?: string;
  appBaseUrl?: string;
}): Promise<void> {
  const template = buildEmailVerificationTemplate({
    recipientName: params.recipientName,
    recipientEmail: params.toEmail,
    otpCode: params.code,
    verificationUrl: params.verificationUrl,
    appBaseUrl: params.appBaseUrl || 'https://arefinmart.vercel.app',
    expiresInMinutes: Math.round(OTP_TTL_MS / 60000),
  });

  await sendTransactionalEmail({
    toEmail: params.toEmail,
    subject: template.subject,
    text: template.text,
    html: template.html,
  });
}

function isValidActionTokenParam(token?: unknown): token is string {
  return typeof token === 'string' && /^[a-zA-Z0-9_-]{16,64}$/.test(token.trim());
}

function buildCustomActionUrl(params: {
  appBaseUrl: string;
  mode: 'verifyEmail' | 'resetPassword';
  oobCode: string;
  actionTokenId?: string | null;
  expiresAtMs: number;
}): string {
  const url = new URL(params.appBaseUrl);
  url.pathname = '/';
  url.searchParams.set('mode', params.mode);
  url.searchParams.set('oobCode', params.oobCode);
  if (params.actionTokenId) {
    url.searchParams.set('tid', params.actionTokenId);
  }
  url.searchParams.set('actionType', params.mode);
  url.searchParams.set('exp', String(params.expiresAtMs));
  return url.toString();
}

export async function handleEmailOtpStatus(res: ApiResponse): Promise<void> {
  const status = getEmailTransportStatus();
  sendJson(res, 200, {
    configured: status.configured,
    provider: status.provider,
  });
}

export async function handleSendEmailOtp(req: ApiRequest, res: ApiResponse): Promise<void> {
  pruneExpiredOtps();

  const verifiedUser = await verifyFirebaseBearerToken(req);
  if (!verifiedUser) {
    sendJson(res, 401, {
      ok: false,
      error: 'Please sign in first before requesting a verification code.',
    });
    return;
  }

  const transport = getEmailTransportStatus();
  if (!transport.configured) {
    sendJson(res, 503, {
      ok: false,
      code: 'EMAIL_TRANSPORT_NOT_CONFIGURED',
      error:
        'Gmail verification email sender is not configured yet. Add SMTP_USER and a 16-character Gmail App Password (SMTP_PASS) in your server / Vercel Environment Variables.',
    });
    return;
  }

  const body = await readJsonBody<{
    challengeToken?: unknown;
    actionTokenId?: unknown;
    actionExpMs?: unknown;
  }>(req);
  const previousChallengeToken =
    typeof body.challengeToken === 'string' ? body.challengeToken : '';
  const actionTokenId = isValidActionTokenParam(body.actionTokenId)
    ? body.actionTokenId.trim()
    : null;

  const now = Date.now();
  const existingMem = authState.otpStore.get(verifiedUser.uid);
  const existingToken = previousChallengeToken
    ? verifyChallengeToken(previousChallengeToken)
    : null;

  const activeResendAt = Math.max(
    existingMem ? existingMem.resendAvailableAt : 0,
    existingToken &&
      existingToken.uid === verifiedUser.uid &&
      existingToken.email === verifiedUser.email &&
      !authState.consumedJtis.has(existingToken.jti)
      ? existingToken.resendAt
      : 0
  );

  if (activeResendAt > now) {
    const retryAfterSec = Math.max(1, Math.ceil((activeResendAt - now) / 1000));
    sendJson(res, 429, {
      ok: false,
      code: 'RESEND_COOLDOWN',
      retryAfterSec,
      error: `Please wait ${retryAfterSec}s before requesting another code.`,
    });
    return;
  }

  const code = String(crypto.randomInt(100000, 1000000));
  const jti = crypto.randomBytes(16).toString('hex');
  const otpHashBuf = hashOtp(verifiedUser.uid, verifiedUser.email, jti, code);
  const requestedExpMs =
    typeof body.actionExpMs === 'number' &&
    Number.isFinite(body.actionExpMs) &&
    body.actionExpMs > now &&
    body.actionExpMs <= now + OTP_TTL_MS
      ? body.actionExpMs
      : now + OTP_TTL_MS;
  const expiresAt = requestedExpMs;
  const resendAvailableAt = now + OTP_RESEND_COOLDOWN_MS;
  const appBaseUrl = resolveAppBaseUrl(req);

  let verificationUrl: string | undefined;
  try {
    const continueUrlObj = new URL(appBaseUrl);
    if (actionTokenId) {
      continueUrlObj.searchParams.set('tid', actionTokenId);
    }
    continueUrlObj.searchParams.set('actionType', 'verifyEmail');
    continueUrlObj.searchParams.set('exp', String(expiresAt));

    const firebaseVerifyLink = await getFirebaseAdminAuth().generateEmailVerificationLink(
      verifiedUser.email,
      { url: continueUrlObj.toString(), handleCodeInApp: false }
    );
    const oobCode = new URL(firebaseVerifyLink).searchParams.get('oobCode')?.trim();
    if (oobCode) {
      verificationUrl = buildCustomActionUrl({
        appBaseUrl,
        mode: 'verifyEmail',
        oobCode,
        actionTokenId,
        expiresAtMs: expiresAt,
      });
    }
  } catch {
    // If IAM isn't ready for generateEmailVerificationLink, still deliver the 6-digit OTP email.
  }

  const record: OtpRecord = {
    jti,
    hash: otpHashBuf,
    email: verifiedUser.email,
    expiresAt,
    resendAvailableAt,
    attemptsLeft: OTP_MAX_ATTEMPTS,
  };
  authState.otpStore.set(verifiedUser.uid, record);
  authState.jtiAttemptsLeft.set(jti, OTP_MAX_ATTEMPTS);

  const challengeToken = signChallengePayload({
    v: 1,
    jti,
    uid: verifiedUser.uid,
    email: verifiedUser.email,
    otpHash: otpHashBuf.toString('hex'),
    iat: now,
    exp: expiresAt,
    resendAt: resendAvailableAt,
    attemptsLeft: OTP_MAX_ATTEMPTS,
  });

  try {
    await sendVerificationCodeEmail({
      toEmail: verifiedUser.email,
      recipientName: verifiedUser.displayName,
      code,
      verificationUrl,
      appBaseUrl,
    });

    sendJson(res, 200, {
      ok: true,
      email: verifiedUser.email,
      challengeToken,
      hasDirectVerifyLink: Boolean(verificationUrl),
      cooldownSeconds: Math.round(OTP_RESEND_COOLDOWN_MS / 1000),
      expiresInSeconds: Math.max(1, Math.round((expiresAt - now) / 1000)),
    });
  } catch (err) {
    authState.otpStore.delete(verifiedUser.uid);
    authState.jtiAttemptsLeft.delete(jti);
    const errMsg = err instanceof Error ? err.message : '';
    const isAuthFailure =
      errMsg.includes('535') ||
      errMsg.toLowerCase().includes('username and password not accepted') ||
      errMsg.toLowerCase().includes('invalid login');

    sendJson(res, 502, {
      ok: false,
      code: 'EMAIL_SEND_FAILED',
      error: isAuthFailure
        ? 'Gmail SMTP authentication failed. Check that SMTP_USER is your Gmail address and SMTP_PASS is a valid 16-character Gmail App Password.'
        : 'We could not deliver the verification email right now. Please verify your SMTP configuration and try again.',
    });
  }
}

export async function handleVerifyEmailOtp(req: ApiRequest, res: ApiResponse): Promise<void> {
  pruneExpiredOtps();

  const verifiedUser = await verifyFirebaseBearerToken(req);
  if (!verifiedUser) {
    sendJson(res, 401, {
      ok: false,
      error: 'Session expired. Please sign in again.',
    });
    return;
  }

  const body = await readJsonBody<{ code?: unknown; challengeToken?: unknown }>(req);
  const rawCode = typeof body.code === 'string' ? body.code : '';
  const digits = rawCode.replace(/\D/g, '');
  if (digits.length !== 6) {
    sendJson(res, 400, {
      ok: false,
      error: 'Please enter the exact 6-digit verification code sent to your email.',
    });
    return;
  }

  const signedPayload =
    typeof body.challengeToken === 'string' ? verifyChallengeToken(body.challengeToken) : null;
  const memRecord = authState.otpStore.get(verifiedUser.uid);

  const validSigned =
    signedPayload &&
    signedPayload.uid === verifiedUser.uid &&
    signedPayload.email === verifiedUser.email &&
    !authState.consumedJtis.has(signedPayload.jti)
      ? signedPayload
      : null;

  const validMem =
    memRecord &&
    memRecord.email === verifiedUser.email &&
    !authState.consumedJtis.has(memRecord.jti)
      ? memRecord
      : null;

  if (!validSigned && !validMem) {
    sendJson(res, 400, {
      ok: false,
      error: 'No active verification code found. Click "Resend Code" to receive a new code.',
    });
    return;
  }

  const activeJti = validSigned ? validSigned.jti : validMem!.jti;
  const activeExpiresAt = validSigned ? validSigned.exp : validMem!.expiresAt;
  const expectedHashBuf = validSigned
    ? Buffer.from(validSigned.otpHash, 'hex')
    : validMem!.hash;

  const trackedAttempts = authState.jtiAttemptsLeft.get(activeJti);
  const baseAttemptsLeft = Math.min(
    validSigned ? validSigned.attemptsLeft : OTP_MAX_ATTEMPTS,
    typeof trackedAttempts === 'number' ? trackedAttempts : OTP_MAX_ATTEMPTS
  );

  if (Date.now() > activeExpiresAt) {
    if (validMem && validMem.jti === activeJti) {
      authState.otpStore.delete(verifiedUser.uid);
    }
    authState.consumedJtis.set(activeJti, Date.now() + OTP_TTL_MS);
    sendJson(res, 400, {
      ok: false,
      error: 'Your verification code has expired. Click "Resend Code" to get a new one.',
    });
    return;
  }

  if (baseAttemptsLeft <= 0) {
    if (validMem && validMem.jti === activeJti) {
      authState.otpStore.delete(verifiedUser.uid);
    }
    authState.consumedJtis.set(activeJti, activeExpiresAt);
    sendJson(res, 429, {
      ok: false,
      attemptsExhausted: true,
      error: 'Too many failed attempts. Request a fresh verification code.',
    });
    return;
  }

  const candidateHash = hashOtp(verifiedUser.uid, verifiedUser.email, activeJti, digits);
  const isValid =
    candidateHash.length === expectedHashBuf.length &&
    crypto.timingSafeEqual(expectedHashBuf, candidateHash);

  if (!isValid) {
    const remaining = baseAttemptsLeft - 1;
    authState.jtiAttemptsLeft.set(activeJti, remaining);
    if (validMem && validMem.jti === activeJti) {
      validMem.attemptsLeft = remaining;
    }

    if (remaining <= 0) {
      if (validMem && validMem.jti === activeJti) {
        authState.otpStore.delete(verifiedUser.uid);
      }
      authState.consumedJtis.set(activeJti, activeExpiresAt);
      sendJson(res, 429, {
        ok: false,
        attemptsExhausted: true,
        error: 'Too many incorrect attempts. Please click "Resend Code" for a new code.',
      });
      return;
    }

    const nextChallengeToken = validSigned
      ? signChallengePayload({
          ...validSigned,
          attemptsLeft: remaining,
        })
      : undefined;

    sendJson(res, 400, {
      ok: false,
      nextChallengeToken,
      error: `Incorrect verification code. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`,
    });
    return;
  }

  try {
    await getFirebaseAdminAuth().updateUser(verifiedUser.uid, {
      emailVerified: true,
    });
  } catch (adminErr) {
    if (isAdminSdkPermissionOrCredentialError(adminErr)) {
      sendJson(res, 503, {
        ok: false,
        code: 'ADMIN_SDK_PERMISSION_REQUIRED',
        error:
          'Firebase Admin SDK needs Authentication Admin permission on your Firebase project to mark accounts as verified. Please grant the role in Google Cloud IAM or click the verification button in your email.',
      });
      return;
    }
    sendJson(res, 500, {
      ok: false,
      error: 'Could not finalize email verification right now. Please try again.',
    });
    return;
  }

  authState.consumedJtis.set(activeJti, activeExpiresAt);
  authState.jtiAttemptsLeft.delete(activeJti);
  if (validMem && validMem.jti === activeJti) {
    authState.otpStore.delete(verifiedUser.uid);
  }

  sendJson(res, 200, {
    ok: true,
    email: verifiedUser.email,
    firebaseEmailVerified: true,
    verifiedAt: new Date().toISOString(),
  });
}

export async function handleSendPasswordReset(req: ApiRequest, res: ApiResponse): Promise<void> {
  const transport = getEmailTransportStatus();
  if (!transport.configured) {
    sendJson(res, 503, {
      ok: false,
      code: 'EMAIL_TRANSPORT_NOT_CONFIGURED',
      error:
        'Gmail SMTP email sender is not configured yet. Add SMTP_USER and a 16-character Gmail App Password (SMTP_PASS) in your server / Vercel Environment Variables.',
    });
    return;
  }

  const body = await readJsonBody<{
    email?: unknown;
    actionTokenId?: unknown;
    actionExpMs?: unknown;
  }>(req);

  const rawEmail = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  if (!rawEmail || rawEmail.length > 200 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) {
    sendJson(res, 400, {
      ok: false,
      error: 'Please enter a valid email address.',
    });
    return;
  }

  const now = Date.now();
  const clientIp = getClientIp(req);
  const ipCooldownUntil = authState.passwordResetCooldowns.get(`ip:${clientIp}`) || 0;
  const emailCooldownUntil = authState.passwordResetCooldowns.get(`email:${rawEmail}`) || 0;
  const activeCooldownUntil = Math.max(ipCooldownUntil, emailCooldownUntil);
  if (activeCooldownUntil > now) {
    const retryAfterSec = Math.max(1, Math.ceil((activeCooldownUntil - now) / 1000));
    sendJson(res, 429, {
      ok: false,
      code: 'RESEND_COOLDOWN',
      retryAfterSec,
      error: `Please wait ${retryAfterSec}s before requesting another password reset email.`,
    });
    return;
  }

  const actionTokenId = isValidActionTokenParam(body.actionTokenId)
    ? body.actionTokenId.trim()
    : null;
  const expiresAt =
    typeof body.actionExpMs === 'number' &&
    Number.isFinite(body.actionExpMs) &&
    body.actionExpMs > now &&
    body.actionExpMs <= now + OTP_TTL_MS
      ? body.actionExpMs
      : now + OTP_TTL_MS;
  const appBaseUrl = resolveAppBaseUrl(req);

  let userRecord: { email?: string; displayName?: string; disabled?: boolean } | null = null;
  try {
    const adminAuth = getFirebaseAdminAuth();
    userRecord = await adminAuth.getUserByEmail(rawEmail);
  } catch (lookupErr) {
    const code =
      typeof lookupErr === 'object' && lookupErr !== null && 'code' in lookupErr
        ? String((lookupErr as { code?: unknown }).code || '').toLowerCase()
        : '';
    if (code.includes('user-not-found')) {
      sendJson(res, 404, {
        ok: false,
        code: 'USER_NOT_FOUND',
        error: 'No account was found with that email address.',
      });
      return;
    }
    if (isAdminSdkPermissionOrCredentialError(lookupErr)) {
      sendJson(res, 503, {
        ok: false,
        code: 'ADMIN_SDK_PERMISSION_REQUIRED',
        error:
          'Firebase Admin SDK needs Authentication Admin permission on your Firebase project to generate custom reset emails.',
      });
      return;
    }
    sendJson(res, 500, {
      ok: false,
      error: 'Could not look up your account right now. Please try again.',
    });
    return;
  }

  if (userRecord.disabled) {
    sendJson(res, 403, {
      ok: false,
      error: 'This account has been disabled.',
    });
    return;
  }

  let resetUrl = '';
  try {
    const continueUrlObj = new URL(appBaseUrl);
    if (actionTokenId) {
      continueUrlObj.searchParams.set('tid', actionTokenId);
    }
    continueUrlObj.searchParams.set('actionType', 'resetPassword');
    continueUrlObj.searchParams.set('exp', String(expiresAt));

    const firebaseResetLink = await getFirebaseAdminAuth().generatePasswordResetLink(
      rawEmail,
      { url: continueUrlObj.toString(), handleCodeInApp: false }
    );
    const oobCode = new URL(firebaseResetLink).searchParams.get('oobCode')?.trim();
    if (!oobCode) {
      throw new Error('MISSING_OOB_CODE');
    }

    resetUrl = buildCustomActionUrl({
      appBaseUrl,
      mode: 'resetPassword',
      oobCode,
      actionTokenId,
      expiresAtMs: expiresAt,
    });
  } catch (linkErr) {
    if (isAdminSdkPermissionOrCredentialError(linkErr)) {
      sendJson(res, 503, {
        ok: false,
        code: 'ADMIN_SDK_PERMISSION_REQUIRED',
        error:
          'Firebase Admin SDK needs Authentication Admin permission on your Firebase project to generate custom reset links.',
      });
      return;
    }
    sendJson(res, 500, {
      ok: false,
      error: 'Could not generate a secure password reset link right now. Please try again.',
    });
    return;
  }

  const template = buildPasswordResetTemplate({
    recipientName: userRecord.displayName,
    recipientEmail: rawEmail,
    resetUrl,
    appBaseUrl,
    expiresInMinutes: Math.round(OTP_TTL_MS / 60000),
  });

  try {
    await sendTransactionalEmail({
      toEmail: rawEmail,
      subject: template.subject,
      text: template.text,
      html: template.html,
    });

    const cooldownUntil = now + RESET_RESEND_COOLDOWN_MS;
    authState.passwordResetCooldowns.set(`email:${rawEmail}`, cooldownUntil);
    authState.passwordResetCooldowns.set(`ip:${clientIp}`, now + 10_000);

    sendJson(res, 200, {
      ok: true,
      emailSent: true,
      cooldownSeconds: Math.round(RESET_RESEND_COOLDOWN_MS / 1000),
      expiresInSeconds: Math.max(1, Math.round((expiresAt - now) / 1000)),
    });
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : '';
    const isAuthFailure =
      errMsg.includes('535') ||
      errMsg.toLowerCase().includes('username and password not accepted') ||
      errMsg.toLowerCase().includes('invalid login');

    sendJson(res, 502, {
      ok: false,
      code: 'EMAIL_SEND_FAILED',
      error: isAuthFailure
        ? 'Gmail SMTP authentication failed. Check that SMTP_USER is your Gmail address and SMTP_PASS is a valid 16-character Gmail App Password.'
        : 'We could not deliver the password reset email right now. Please try again.',
    });
  }
}

const ADMIN_SESSION_COOKIE = 'arefin_admin_session';
const ADMIN_SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const BOOTSTRAP_ADMIN_EMAIL = 'arefinmart1@gmail.com';

function isBootstrapAdmin(user: VerifiedFirebaseUser): boolean {
  return Boolean(user.emailVerified && user.email === BOOTSTRAP_ADMIN_EMAIL);
}

function getEnvAdminCodeState(): {
  hasRawEnv: boolean;
  code: string;
  envFormatValid: boolean;
} {
  const normalized = cleanEnvSecret(process.env.ADMIN_ACCESS_CODE).replace(/\s+/g, '');
  if (!normalized) {
    return { hasRawEnv: false, code: '', envFormatValid: true };
  }
  const envFormatValid = /^\d{6}$/.test(normalized);
  return {
    hasRawEnv: true,
    code: envFormatValid ? normalized : '',
    envFormatValid,
  };
}

function getEnvAdminCode(): string {
  return getEnvAdminCodeState().code;
}

function isAdminCodeConfigured(): boolean {
  return Boolean(authState.claimedAdminCodeRecord || getEnvAdminCode());
}

function parseCookies(req: ApiRequest): Record<string, string> {
  const raw = req.headers.cookie;
  if (!raw || typeof raw !== 'string') return {};
  const result: Record<string, string> = {};
  for (const part of raw.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        result[key] = decodeURIComponent(val);
      } catch {
        result[key] = val;
      }
    }
  }
  return result;
}

function signAdminSessionCookieValue(uid: string): string {
  const payload = Buffer.from(
    JSON.stringify({ uid, exp: Date.now() + ADMIN_SESSION_TTL_MS }),
    'utf8'
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getOtpSigningSecret())
    .update(`admin-session:${payload}`)
    .digest('base64url');
  return `${payload}.${sig}`;
}

function verifyAdminSessionCookie(req: ApiRequest, expectedUid: string): boolean {
  const token = parseCookies(req)[ADMIN_SESSION_COOKIE];
  if (!token) return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  if (!payload || !sig) return false;

  const expectedSig = crypto
    .createHmac('sha256', getOtpSigningSecret())
    .update(`admin-session:${payload}`)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return false;
  }
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      uid?: string;
      exp?: number;
    };
    return (
      typeof parsed.uid === 'string' &&
      parsed.uid === expectedUid &&
      typeof parsed.exp === 'number' &&
      parsed.exp > Date.now()
    );
  } catch {
    return false;
  }
}

function isHttpsRequest(req: ApiRequest): boolean {
  const proto = req.headers['x-forwarded-proto'];
  if (typeof proto === 'string' && proto.split(',')[0].trim() === 'https') return true;
  return Boolean((req.socket as { encrypted?: boolean } | undefined)?.encrypted);
}

function setAdminSessionCookie(req: ApiRequest, res: ApiResponse, uid: string): void {
  const value = encodeURIComponent(signAdminSessionCookieValue(uid));
  const secure = isHttpsRequest(req);
  const attrs = [`${ADMIN_SESSION_COOKIE}=${value}`, 'Path=/', 'HttpOnly'];
  if (secure) {
    attrs.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    attrs.push('SameSite=Lax');
  }
  attrs.push(`Max-Age=${Math.floor(ADMIN_SESSION_TTL_MS / 1000)}`);
  res.setHeader('Set-Cookie', attrs.join('; '));
}

function clearAdminSessionCookie(req: ApiRequest, res: ApiResponse): void {
  const secure = isHttpsRequest(req);
  const attrs = [`${ADMIN_SESSION_COOKIE}=`, 'Path=/', 'HttpOnly'];
  if (secure) {
    attrs.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    attrs.push('SameSite=Lax');
  }
  attrs.push('Max-Age=0');
  res.setHeader('Set-Cookie', attrs.join('; '));
}

function hasVerifiedAdminSession(req: ApiRequest, user: VerifiedFirebaseUser): boolean {
  return (
    authState.verifiedAdminUids.has(user.uid) ||
    verifyAdminSessionCookie(req, user.uid) ||
    isBootstrapAdmin(user)
  );
}

function verifySubmittedAdminCode(candidateCode: string): boolean {
  if (authState.claimedAdminCodeRecord) {
    const candidateHash = crypto.scryptSync(
      candidateCode,
      authState.claimedAdminCodeRecord.salt,
      64
    );
    return (
      candidateHash.length === authState.claimedAdminCodeRecord.hash.length &&
      crypto.timingSafeEqual(authState.claimedAdminCodeRecord.hash, candidateHash)
    );
  }
  const secret = getOtpSigningSecret();
  const envCode = getEnvAdminCode();
  if (envCode) {
    const a = crypto.createHmac('sha256', secret).update(envCode).digest();
    const b = crypto.createHmac('sha256', secret).update(candidateCode).digest();
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }
  return false;
}

function checkRateLimitLocked(key: string): number | null {
  const now = Date.now();
  const entry = authState.adminCodeRateLimits.get(key);
  if (!entry) return null;
  if (entry.lockedUntil > now) {
    return Math.max(1, Math.ceil((entry.lockedUntil - now) / 1000));
  }
  if (entry.lockedUntil > 0 && entry.lockedUntil <= now) {
    authState.adminCodeRateLimits.delete(key);
  }
  return null;
}

function recordAdminCodeFailure(key: string): number | null {
  const now = Date.now();
  const existing = authState.adminCodeRateLimits.get(key) || { failures: 0, lockedUntil: 0 };
  existing.failures += 1;
  if (existing.failures >= ADMIN_RATE_LIMIT_MAX_ATTEMPTS) {
    existing.lockedUntil = now + ADMIN_RATE_LIMIT_WINDOW_MS;
    existing.failures = 0;
    authState.adminCodeRateLimits.set(key, existing);
    return Math.ceil(ADMIN_RATE_LIMIT_WINDOW_MS / 1000);
  }
  authState.adminCodeRateLimits.set(key, existing);
  return null;
}

function clearAdminCodeFailures(key: string): void {
  authState.adminCodeRateLimits.delete(key);
}

export async function handleAdminCodeStatus(res: ApiResponse): Promise<void> {
  const envState = getEnvAdminCodeState();
  const source = authState.claimedAdminCodeRecord
    ? 'claimed'
    : envState.hasRawEnv
    ? 'env'
    : 'none';
  sendJson(res, 200, {
    configured: isAdminCodeConfigured(),
    source,
    envFormatValid: envState.envFormatValid,
  });
}

export async function handleSetupAdminCode(req: ApiRequest, res: ApiResponse): Promise<void> {
  const verifiedUser = await verifyFirebaseBearerToken(req);
  if (!verifiedUser || !hasVerifiedAdminSession(req, verifiedUser)) {
    sendJson(res, 403, {
      ok: false,
      error: 'Only an active verified admin can configure or update the admin access code.',
    });
    return;
  }

  const body = await readJsonBody<{ code?: unknown }>(req);
  const rawCode = typeof body.code === 'string' ? body.code.replace(/\s+/g, '').trim() : '';
  if (!/^\d{6}$/.test(rawCode)) {
    sendJson(res, 400, {
      ok: false,
      error: 'Admin access code must be an exact 6-digit number.',
    });
    return;
  }

  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(rawCode, salt, 64);
  authState.claimedAdminCodeRecord = { salt, hash };
  authState.adminCodeRateLimits.clear();
  authState.verifiedAdminUids.add(verifiedUser.uid);
  setAdminSessionCookie(req, res, verifiedUser.uid);
  sendJson(res, 200, { ok: true, configured: true, source: 'claimed' });
}

export async function handleCheckAdminCode(req: ApiRequest, res: ApiResponse): Promise<void> {
  const ipKey = `ip:${getClientIp(req)}`;
  const lockedSec = checkRateLimitLocked(ipKey);
  if (lockedSec !== null) {
    sendJson(res, 429, {
      ok: false,
      code: 'RATE_LIMITED',
      error: `Too many invalid admin code attempts. Try again in ${Math.ceil(lockedSec / 60)} minute(s).`,
    });
    return;
  }

  const envState = getEnvAdminCodeState();
  if (!authState.claimedAdminCodeRecord && envState.hasRawEnv && !envState.envFormatValid) {
    sendJson(res, 503, {
      ok: false,
      code: 'ADMIN_CODE_INVALID_CONFIG',
      error: 'The configured 6-digit admin access code format is invalid. Set a 6-digit code in Admin Panel.',
    });
    return;
  }

  if (!isAdminCodeConfigured()) {
    sendJson(res, 503, {
      ok: false,
      code: 'ADMIN_CODE_NOT_CONFIGURED',
      error:
        'Admin access code is not configured yet. Sign in to Admin Panel to set the 6-digit Admin Access Code (or clear the Admin Code box to register as a customer).',
    });
    return;
  }

  const body = await readJsonBody<{ code?: unknown }>(req);
  const rawCode = typeof body.code === 'string' ? body.code.replace(/\s+/g, '').trim() : '';
  if (!/^\d{6}$/.test(rawCode)) {
    sendJson(res, 400, {
      ok: false,
      code: 'INVALID_ADMIN_CODE',
      error: 'Admin access code must be 6 digits (or leave it empty for a customer account).',
    });
    return;
  }

  if (!verifySubmittedAdminCode(rawCode)) {
    const lockSeconds = recordAdminCodeFailure(ipKey);
    sendJson(res, lockSeconds ? 429 : 400, {
      ok: false,
      code: lockSeconds ? 'RATE_LIMITED' : 'INVALID_ADMIN_CODE',
      error: lockSeconds
        ? 'Too many incorrect admin code attempts. Please try again in 15 minutes or leave the field blank.'
        : 'Invalid 6-digit admin access code. Clear the Admin Code field to create a customer account.',
    });
    return;
  }

  clearAdminCodeFailures(ipKey);
  sendJson(res, 200, { ok: true });
}

export async function handleClaimAdmin(req: ApiRequest, res: ApiResponse): Promise<void> {
  const verifiedUser = await verifyFirebaseBearerToken(req);
  if (!verifiedUser) {
    sendJson(res, 401, {
      ok: false,
      error: 'Authentication required to claim admin access.',
    });
    return;
  }

  const limitKey = `uid:${verifiedUser.uid}`;
  const lockedSec = checkRateLimitLocked(limitKey);
  if (lockedSec !== null) {
    sendJson(res, 429, {
      ok: false,
      code: 'RATE_LIMITED',
      error: `Too many invalid attempts. Try again in ${Math.ceil(lockedSec / 60)} minute(s).`,
    });
    return;
  }

  const envState = getEnvAdminCodeState();
  if (!authState.claimedAdminCodeRecord && envState.hasRawEnv && !envState.envFormatValid) {
    sendJson(res, 503, {
      ok: false,
      code: 'ADMIN_CODE_INVALID_CONFIG',
      error: 'The configured 6-digit admin access code format is invalid. Set a 6-digit code in Admin Panel.',
    });
    return;
  }

  if (!isAdminCodeConfigured()) {
    sendJson(res, 503, {
      ok: false,
      code: 'ADMIN_CODE_NOT_CONFIGURED',
      error: 'Admin access code has not been set yet. Sign in to Admin Panel to set your 6-digit code.',
    });
    return;
  }

  const body = await readJsonBody<{ code?: unknown }>(req);
  const rawCode = typeof body.code === 'string' ? body.code.replace(/\s+/g, '').trim() : '';
  if (!/^\d{6}$/.test(rawCode) || !verifySubmittedAdminCode(rawCode)) {
    const lockSeconds = recordAdminCodeFailure(limitKey);
    sendJson(res, lockSeconds ? 429 : 403, {
      ok: false,
      code: lockSeconds ? 'RATE_LIMITED' : 'INVALID_ADMIN_CODE',
      error: lockSeconds
        ? 'Too many invalid attempts. Try again in 15 minute(s).'
        : 'Invalid 6-digit admin access code.',
    });
    return;
  }

  clearAdminCodeFailures(limitKey);
  authState.verifiedAdminUids.add(verifiedUser.uid);
  setAdminSessionCookie(req, res, verifiedUser.uid);
  sendJson(res, 200, {
    ok: true,
    uid: verifiedUser.uid,
    isAdmin: true,
  });
}

export async function handleAdminSession(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (req.method === 'DELETE') {
    const verifiedUser = await verifyFirebaseBearerToken(req);
    if (verifiedUser) {
      authState.verifiedAdminUids.delete(verifiedUser.uid);
    }
    clearAdminSessionCookie(req, res);
    sendJson(res, 200, { ok: true, isAdmin: false });
    return;
  }

  const verifiedUser = await verifyFirebaseBearerToken(req);
  if (!verifiedUser) {
    sendJson(res, 401, { ok: false, isAdmin: false });
    return;
  }
  sendJson(res, 200, {
    ok: true,
    isAdmin: hasVerifiedAdminSession(req, verifiedUser),
  });
}
