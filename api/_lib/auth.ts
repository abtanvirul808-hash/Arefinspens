import crypto from 'node:crypto';
import fs from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';
import { FieldValue } from 'firebase-admin/firestore';
import nodemailer from 'nodemailer';
import {
  buildEmailVerificationOtpTemplate,
  buildPasswordResetTemplate,
  EMAIL_LOGO_CID,
} from './emailTemplates.ts';
import {
  getFirebaseAdminAuth,
  getFirebaseAdminFirestore,
  isAdminSdkPermissionOrCredentialError,
} from './firebaseAdmin.ts';

export const RESET_LINK_TTL_MS = 5 * 60 * 1000;
export const RESET_RESEND_COOLDOWN_MS = 60 * 1000;

export const EMAIL_OTP_TTL_MS = 5 * 60 * 1000;
export const EMAIL_OTP_RESEND_COOLDOWN_MS = 60 * 1000;
export const EMAIL_OTP_MAX_ATTEMPTS = 5;
export const EMAIL_OTP_COLLECTION = 'emailVerificationOtps';

export const ADMIN_ALLOWED_EMAILS = ['arefinmart1@gmail.com'];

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

interface EmailOtpChallengeRecord {
  uid: string;
  email: string;
  otpHash: string;
  salt: string;
  expiresAtMs: number;
  resendAvailableAtMs: number;
  attempts: number;
  maxAttempts: number;
  consumed: boolean;
  invalidated: boolean;
  createdAtMs: number;
  updatedAtMs: number;
}

interface SharedAuthMemoryState {
  passwordResetCooldowns: Map<string, number>;
  emailOtpChallenges: Map<string, EmailOtpChallengeRecord>;
  emailOtpIpCooldowns: Map<string, number>;
}

const globalForAuth = globalThis as typeof globalThis & {
  __arefinMartAuthState?: SharedAuthMemoryState;
};

const authState: SharedAuthMemoryState =
  globalForAuth.__arefinMartAuthState ||
  (globalForAuth.__arefinMartAuthState = {
    passwordResetCooldowns: new Map<string, number>(),
    emailOtpChallenges: new Map<string, EmailOtpChallengeRecord>(),
    emailOtpIpCooldowns: new Map<string, number>(),
  });
if (!authState.passwordResetCooldowns) {
  authState.passwordResetCooldowns = new Map<string, number>();
}
if (!authState.emailOtpChallenges) {
  authState.emailOtpChallenges = new Map<string, EmailOtpChallengeRecord>();
}
if (!authState.emailOtpIpCooldowns) {
  authState.emailOtpIpCooldowns = new Map<string, number>();
}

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

function resolveRedEmailLogoPath(): string | null {
  const candidates = [
    path.resolve(process.cwd(), 'public/assets/aistudio/Red_Pen_Nib_and_Cube_Emblem.png'),
    path.resolve(process.cwd(), '../public/assets/aistudio/Red_Pen_Nib_and_Cube_Emblem.png'),
    path.resolve(process.cwd(), 'dist/assets/aistudio/Red_Pen_Nib_and_Cube_Emblem.png'),
  ];
  for (const candidate of candidates) {
    try {
      if (fs.existsSync(candidate)) {
        return candidate;
      }
    } catch {
      // Try next path
    }
  }
  return null;
}

async function sendTransactionalEmail(params: {
  toEmail: string;
  subject: string;
  text: string;
  html: string;
  logoPath?: string | null;
}): Promise<void> {
  const { toEmail, subject, text, html, logoPath } = params;

  const rawSmtpUser = cleanEnvSecret(process.env.SMTP_USER);
  const rawSmtpPass = cleanEnvSecret(process.env.SMTP_PASS);
  if (rawSmtpUser && rawSmtpPass) {
    const host = cleanEnvSecret(process.env.SMTP_HOST) || 'smtp.gmail.com';
    const port = Number(cleanEnvSecret(process.env.SMTP_PORT) || 465);
    const userLooksGmail =
      rawSmtpUser.toLowerCase().endsWith('@gmail.com') ||
      rawSmtpUser.toLowerCase().endsWith('@googlemail.com');
    const passLooksResendKey = rawSmtpPass.startsWith('re_');
    const isGmail =
      host.toLowerCase().includes('gmail.com') ||
      (userLooksGmail && !passLooksResendKey);
    const rawFrom = cleanEnvSecret(process.env.SMTP_FROM);
    const useRawFrom =
      Boolean(rawFrom) &&
      (!isGmail || !rawFrom.toLowerCase().includes('resend.dev'));
    const fromAddress = useRawFrom ? rawFrom : `"Arefin Mart" <${rawSmtpUser}>`;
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
      ...(logoPath
        ? {
            attachments: [
              {
                filename: 'arefin-mart-logo.png',
                path: logoPath,
                cid: EMAIL_LOGO_CID,
                contentDisposition: 'inline',
              },
            ],
          }
        : {}),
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

function hashEmailOtp(uid: string, email: string, otp: string, salt: string): string {
  return crypto
    .scryptSync(`${uid}:${email.trim().toLowerCase()}:${otp}`, salt, 32)
    .toString('hex');
}

function constantTimeOtpMatches(params: {
  uid: string;
  email: string;
  candidateOtp: string;
  record: EmailOtpChallengeRecord;
}): boolean {
  if (!params.record.otpHash || !params.record.salt) {
    return false;
  }
  const candidateHex = hashEmailOtp(
    params.uid,
    params.email,
    params.candidateOtp,
    params.record.salt
  );
  const expectedBuf = Buffer.from(params.record.otpHash, 'hex');
  const candidateBuf = Buffer.from(candidateHex, 'hex');
  if (expectedBuf.length === 0 || expectedBuf.length !== candidateBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(expectedBuf, candidateBuf);
}

async function loadOtpChallenge(uid: string): Promise<EmailOtpChallengeRecord | null> {
  try {
    const snap = await getFirebaseAdminFirestore()
      .collection(EMAIL_OTP_COLLECTION)
      .doc(uid)
      .get();
    if (!snap.exists) {
      return authState.emailOtpChallenges.get(uid) || null;
    }
    return snap.data() as EmailOtpChallengeRecord;
  } catch (err) {
    if (isAdminSdkPermissionOrCredentialError(err)) {
      return authState.emailOtpChallenges.get(uid) || null;
    }
    return authState.emailOtpChallenges.get(uid) || null;
  }
}

async function saveOtpChallenge(record: EmailOtpChallengeRecord): Promise<void> {
  authState.emailOtpChallenges.set(record.uid, record);
  try {
    await getFirebaseAdminFirestore()
      .collection(EMAIL_OTP_COLLECTION)
      .doc(record.uid)
      .set(record);
  } catch (err) {
    if (!isAdminSdkPermissionOrCredentialError(err)) {
      throw err;
    }
  }
}

async function clearOtpChallenge(uid: string): Promise<void> {
  authState.emailOtpChallenges.delete(uid);
  try {
    await getFirebaseAdminFirestore()
      .collection(EMAIL_OTP_COLLECTION)
      .doc(uid)
      .delete();
  } catch {
    // Ignore cleanup errors
  }
}

type VerifyOtpTransactionOutcome =
  | { status: 'missing' }
  | { status: 'expired'; resendAvailableAtMs: number }
  | { status: 'attempts_exceeded'; resendAvailableAtMs: number }
  | { status: 'invalid'; attemptsRemaining: number; resendAvailableAtMs: number }
  | { status: 'matched'; previousRecord: EmailOtpChallengeRecord };

async function verifyAndConsumeOtpChallenge(params: {
  uid: string;
  email: string;
  otp: string;
  now: number;
}): Promise<VerifyOtpTransactionOutcome> {
  const { uid, email, otp, now } = params;

  const evaluateInMemory = (): VerifyOtpTransactionOutcome => {
    const record = authState.emailOtpChallenges.get(uid);
    if (!record || record.consumed || record.email !== email) {
      return { status: 'missing' };
    }
    if (record.invalidated || record.attempts >= record.maxAttempts) {
      return {
        status: 'attempts_exceeded',
        resendAvailableAtMs: record.resendAvailableAtMs,
      };
    }
    if (now > record.expiresAtMs) {
      return {
        status: 'expired',
        resendAvailableAtMs: record.resendAvailableAtMs,
      };
    }
    if (!constantTimeOtpMatches({ uid, email, candidateOtp: otp, record })) {
      const nextAttempts = record.attempts + 1;
      const exhausted = nextAttempts >= record.maxAttempts;
      authState.emailOtpChallenges.set(uid, {
        ...record,
        attempts: nextAttempts,
        invalidated: exhausted,
        otpHash: exhausted ? '' : record.otpHash,
        updatedAtMs: now,
      });
      if (exhausted) {
        return {
          status: 'attempts_exceeded',
          resendAvailableAtMs: record.resendAvailableAtMs,
        };
      }
      return {
        status: 'invalid',
        attemptsRemaining: Math.max(0, record.maxAttempts - nextAttempts),
        resendAvailableAtMs: record.resendAvailableAtMs,
      };
    }

    const snapshotCopy = { ...record };
    authState.emailOtpChallenges.set(uid, {
      ...record,
      consumed: true,
      otpHash: '',
      updatedAtMs: now,
    });
    return { status: 'matched', previousRecord: snapshotCopy };
  };

  try {
    const db = getFirebaseAdminFirestore();
    const docRef = db.collection(EMAIL_OTP_COLLECTION).doc(uid);

    const outcome = await db.runTransaction<VerifyOtpTransactionOutcome>(async (tx) => {
      const snap = await tx.get(docRef);
      if (!snap.exists) {
        return { status: 'missing' };
      }
      const record = snap.data() as EmailOtpChallengeRecord;
      if (!record || record.consumed || record.email !== email) {
        return { status: 'missing' };
      }
      if (record.invalidated || record.attempts >= record.maxAttempts) {
        return {
          status: 'attempts_exceeded',
          resendAvailableAtMs: record.resendAvailableAtMs,
        };
      }
      if (now > record.expiresAtMs) {
        return {
          status: 'expired',
          resendAvailableAtMs: record.resendAvailableAtMs,
        };
      }

      if (!constantTimeOtpMatches({ uid, email, candidateOtp: otp, record })) {
        const nextAttempts = record.attempts + 1;
        const exhausted = nextAttempts >= record.maxAttempts;
        const updatedRecord: EmailOtpChallengeRecord = {
          ...record,
          attempts: nextAttempts,
          invalidated: exhausted,
          otpHash: exhausted ? '' : record.otpHash,
          updatedAtMs: now,
        };
        tx.set(docRef, updatedRecord);
        authState.emailOtpChallenges.set(uid, updatedRecord);

        if (exhausted) {
          return {
            status: 'attempts_exceeded',
            resendAvailableAtMs: record.resendAvailableAtMs,
          };
        }
        return {
          status: 'invalid',
          attemptsRemaining: Math.max(0, record.maxAttempts - nextAttempts),
          resendAvailableAtMs: record.resendAvailableAtMs,
        };
      }

      const snapshotCopy = { ...record };
      const consumedRecord: EmailOtpChallengeRecord = {
        ...record,
        consumed: true,
        otpHash: '',
        updatedAtMs: now,
      };
      tx.set(docRef, consumedRecord);
      authState.emailOtpChallenges.set(uid, consumedRecord);
      return { status: 'matched', previousRecord: snapshotCopy };
    });

    if (outcome.status === 'missing') {
      const memoryRecord = authState.emailOtpChallenges.get(uid);
      if (memoryRecord && !memoryRecord.consumed && memoryRecord.email === email) {
        return evaluateInMemory();
      }
    }
    return outcome;
  } catch (err) {
    if (isAdminSdkPermissionOrCredentialError(err)) {
      return evaluateInMemory();
    }
    throw err;
  }
}

export async function handleEmailOtpStatusGet(req: ApiRequest, res: ApiResponse): Promise<void> {
  const verifiedUser = await verifyFirebaseBearerToken(req);
  if (!verifiedUser) {
    sendJson(res, 401, { ok: false, error: 'Authentication required.' });
    return;
  }

  if (verifiedUser.emailVerified) {
    sendJson(res, 200, {
      ok: true,
      emailVerified: true,
      email: verifiedUser.email,
      active: false,
      invalidated: false,
      expiresAtMs: 0,
      resendAvailableAtMs: 0,
      cooldownSecondsRemaining: 0,
      attemptsRemaining: EMAIL_OTP_MAX_ATTEMPTS,
    });
    return;
  }

  const now = Date.now();
  const record = await loadOtpChallenge(verifiedUser.uid);

  if (!record || record.consumed || record.email !== verifiedUser.email) {
    sendJson(res, 200, {
      ok: true,
      emailVerified: false,
      email: verifiedUser.email,
      active: false,
      invalidated: false,
      expiresAtMs: 0,
      resendAvailableAtMs: 0,
      cooldownSecondsRemaining: 0,
      attemptsRemaining: EMAIL_OTP_MAX_ATTEMPTS,
    });
    return;
  }

  const cooldownSecondsRemaining =
    record.resendAvailableAtMs > now
      ? Math.max(1, Math.ceil((record.resendAvailableAtMs - now) / 1000))
      : 0;
  const attemptsRemaining = Math.max(0, record.maxAttempts - record.attempts);
  const active =
    !record.invalidated && !record.consumed && now <= record.expiresAtMs && attemptsRemaining > 0;

  sendJson(res, 200, {
    ok: true,
    emailVerified: false,
    email: verifiedUser.email,
    active,
    invalidated: Boolean(record.invalidated || attemptsRemaining <= 0),
    expiresAtMs: record.expiresAtMs,
    resendAvailableAtMs: record.resendAvailableAtMs,
    cooldownSecondsRemaining,
    attemptsRemaining,
  });
}

export async function handleSendEmailOtp(req: ApiRequest, res: ApiResponse): Promise<void> {
  const transport = getEmailTransportStatus();
  if (!transport.configured) {
    sendJson(res, 503, {
      ok: false,
      code: 'EMAIL_TRANSPORT_NOT_CONFIGURED',
      error:
        'Gmail SMTP is not configured yet. Set SMTP_USER and SMTP_PASS (16-character Gmail App Password) in your Vercel / server environment variables.',
    });
    return;
  }

  const verifiedUser = await verifyFirebaseBearerToken(req);
  if (!verifiedUser) {
    sendJson(res, 401, {
      ok: false,
      code: 'UNAUTHORIZED',
      error: 'Please sign in first to receive your verification code.',
    });
    return;
  }

  if (verifiedUser.emailVerified) {
    sendJson(res, 200, {
      ok: true,
      alreadyVerified: true,
      emailVerified: true,
      email: verifiedUser.email,
    });
    return;
  }

  const now = Date.now();
  const clientIp = getClientIp(req);
  const existingRecord = await loadOtpChallenge(verifiedUser.uid);

  const ipCooldownUntil = authState.emailOtpIpCooldowns.get(`ip:${clientIp}`) || 0;
  const userCooldownUntil = existingRecord?.resendAvailableAtMs || 0;
  const activeCooldownUntil = Math.max(ipCooldownUntil, userCooldownUntil);
  if (activeCooldownUntil > now) {
    const retryAfterSec = Math.max(1, Math.ceil((activeCooldownUntil - now) / 1000));
    sendJson(res, 429, {
      ok: false,
      code: 'RESEND_COOLDOWN',
      retryAfterSec,
      resendAvailableAtMs: activeCooldownUntil,
      expiresAtMs: existingRecord?.expiresAtMs || 0,
      error: `Please wait ${retryAfterSec}s before requesting a new verification code.`,
    });
    return;
  }

  const otpCode = crypto.randomInt(0, 1_000_000).toString().padStart(6, '0');
  const salt = crypto.randomBytes(16).toString('hex');
  const otpHash = hashEmailOtp(verifiedUser.uid, verifiedUser.email, otpCode, salt);
  const expiresAtMs = now + EMAIL_OTP_TTL_MS;
  const resendAvailableAtMs = now + EMAIL_OTP_RESEND_COOLDOWN_MS;

  const challengeRecord: EmailOtpChallengeRecord = {
    uid: verifiedUser.uid,
    email: verifiedUser.email,
    otpHash,
    salt,
    expiresAtMs,
    resendAvailableAtMs,
    attempts: 0,
    maxAttempts: EMAIL_OTP_MAX_ATTEMPTS,
    consumed: false,
    invalidated: false,
    createdAtMs: now,
    updatedAtMs: now,
  };

  try {
    await saveOtpChallenge(challengeRecord);
  } catch {
    sendJson(res, 500, {
      ok: false,
      error: 'Could not initialize your verification challenge. Please try again.',
    });
    return;
  }

  let recipientGreetingName = verifiedUser.displayName?.trim() || '';
  if (!recipientGreetingName) {
    try {
      const userSnap = await getFirebaseAdminFirestore()
        .collection('users')
        .doc(verifiedUser.uid)
        .get();
      if (userSnap.exists) {
        const udata = userSnap.data() as Record<string, unknown> | undefined;
        const fullName = typeof udata?.fullName === 'string' ? udata.fullName.trim() : '';
        const username = typeof udata?.username === 'string' ? udata.username.trim() : '';
        const firstName = typeof udata?.firstName === 'string' ? udata.firstName.trim() : '';
        recipientGreetingName = fullName || username || firstName;
      }
    } catch {
      // Fall through to Firebase Auth lookup / email local-part fallback
    }
  }
  if (!recipientGreetingName) {
    const authHeader = req.headers.authorization;
    const rawToken =
      typeof authHeader === 'string' && authHeader.startsWith('Bearer ')
        ? authHeader.slice('Bearer '.length).trim()
        : '';
    const firebaseApiKey = readFirebaseApiKey();
    if (rawToken && firebaseApiKey) {
      try {
        const lookupResp = await fetch(
          `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseApiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ idToken: rawToken }),
          }
        );
        if (lookupResp.ok) {
          const lookupData = (await lookupResp.json()) as {
            users?: Array<{ displayName?: string }>;
          };
          const freshName = lookupData.users?.[0]?.displayName?.trim();
          if (freshName) recipientGreetingName = freshName;
        }
      } catch {
        // Non-blocking lookup
      }
    }
  }
  if (!recipientGreetingName) {
    recipientGreetingName = verifiedUser.email.split('@')[0] || 'Customer';
  }

  const appBaseUrl = resolveAppBaseUrl(req);
  const logoPath = transport.provider === 'smtp' ? resolveRedEmailLogoPath() : null;
  const template = buildEmailVerificationOtpTemplate({
    recipientName: recipientGreetingName,
    recipientEmail: verifiedUser.email,
    otpCode,
    appBaseUrl,
    expiresInMinutes: Math.round(EMAIL_OTP_TTL_MS / 60000),
    useCidLogo: Boolean(logoPath),
  });

  try {
    await sendTransactionalEmail({
      toEmail: verifiedUser.email,
      subject: template.subject,
      text: template.text,
      html: template.html,
      logoPath,
    });

    authState.emailOtpIpCooldowns.set(`ip:${clientIp}`, now + 10_000);

    sendJson(res, 200, {
      ok: true,
      emailSent: true,
      email: verifiedUser.email,
      expiresAtMs,
      resendAvailableAtMs,
      cooldownSeconds: Math.round(EMAIL_OTP_RESEND_COOLDOWN_MS / 1000),
      expiresInSeconds: Math.round(EMAIL_OTP_TTL_MS / 1000),
      attemptsRemaining: EMAIL_OTP_MAX_ATTEMPTS,
    });
  } catch (err) {
    await clearOtpChallenge(verifiedUser.uid);

    const errMsg = err instanceof Error ? err.message : '';
    const errCode =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code || '')
        : '';
    console.error('[auth/send-email-otp] Email delivery failed:', errCode, errMsg);
    const isAuthFailure =
      errMsg.includes('535') ||
      errMsg.toLowerCase().includes('username and password not accepted') ||
      errMsg.toLowerCase().includes('invalid login');

    sendJson(res, 502, {
      ok: false,
      code: 'EMAIL_SEND_FAILED',
      error: isAuthFailure
        ? 'Gmail SMTP authentication failed. Check that SMTP_USER is your Gmail address and SMTP_PASS is a valid 16-character Gmail App Password.'
        : 'We could not deliver your verification code right now. Please try again.',
    });
  }
}

export async function handleVerifyEmailOtp(req: ApiRequest, res: ApiResponse): Promise<void> {
  const verifiedUser = await verifyFirebaseBearerToken(req);
  if (!verifiedUser) {
    sendJson(res, 401, {
      ok: false,
      code: 'UNAUTHORIZED',
      error: 'Authentication required. Please sign in and try again.',
    });
    return;
  }

  if (verifiedUser.emailVerified) {
    await clearOtpChallenge(verifiedUser.uid);
    sendJson(res, 200, {
      ok: true,
      emailVerified: true,
      alreadyVerified: true,
      email: verifiedUser.email,
    });
    return;
  }

  const body = await readJsonBody<{ otp?: unknown }>(req);
  const rawOtp = typeof body.otp === 'string' ? body.otp.replace(/\s+/g, '').trim() : '';
  if (!/^\d{6}$/.test(rawOtp)) {
    sendJson(res, 400, {
      ok: false,
      code: 'INVALID_OTP_FORMAT',
      error: 'Please enter a valid 6-digit numeric verification code.',
    });
    return;
  }

  const now = Date.now();
  let outcome: VerifyOtpTransactionOutcome;
  try {
    outcome = await verifyAndConsumeOtpChallenge({
      uid: verifiedUser.uid,
      email: verifiedUser.email,
      otp: rawOtp,
      now,
    });
  } catch {
    sendJson(res, 500, {
      ok: false,
      error: 'Could not verify your code right now. Please try again.',
    });
    return;
  }

  if (outcome.status === 'missing') {
    sendJson(res, 400, {
      ok: false,
      code: 'OTP_MISSING',
      error: 'No active verification code found. Please click Resend Code to get a fresh 6-digit OTP.',
    });
    return;
  }

  if (outcome.status === 'attempts_exceeded') {
    const cooldownLeft =
      outcome.resendAvailableAtMs > now
        ? Math.max(1, Math.ceil((outcome.resendAvailableAtMs - now) / 1000))
        : 0;
    sendJson(res, 429, {
      ok: false,
      code: 'OTP_ATTEMPTS_EXCEEDED',
      attemptsRemaining: 0,
      resendAvailableAtMs: outcome.resendAvailableAtMs,
      error:
        cooldownLeft > 0
          ? `Too many incorrect attempts. This code has been locked—please request a new code in ${cooldownLeft}s.`
          : 'Too many incorrect attempts. This code has been invalidated—please click Resend Code to get a new 6-digit OTP.',
    });
    return;
  }

  if (outcome.status === 'expired') {
    sendJson(res, 400, {
      ok: false,
      code: 'OTP_EXPIRED',
      resendAvailableAtMs: outcome.resendAvailableAtMs,
      error: 'This 6-digit code expired after 5 minutes. Please request a new verification code.',
    });
    return;
  }

  if (outcome.status === 'invalid') {
    const attemptsLabel =
      outcome.attemptsRemaining === 1
        ? '1 attempt remaining'
        : `${outcome.attemptsRemaining} attempts remaining`;
    sendJson(res, 400, {
      ok: false,
      code: 'OTP_INVALID',
      attemptsRemaining: outcome.attemptsRemaining,
      resendAvailableAtMs: outcome.resendAvailableAtMs,
      error: `Incorrect verification code (${attemptsLabel}). Please double-check your inbox.`,
    });
    return;
  }

  // Verified OTP matched — mark emailVerified: true via Firebase Admin SDK
  try {
    await getFirebaseAdminAuth().updateUser(verifiedUser.uid, { emailVerified: true });
  } catch (updateErr) {
    // Restore challenge if Firebase Admin SDK could not update the user record
    await saveOtpChallenge(outcome.previousRecord).catch(() => {});

    if (isAdminSdkPermissionOrCredentialError(updateErr)) {
      sendJson(res, 503, {
        ok: false,
        code: 'ADMIN_SDK_PERMISSION_REQUIRED',
        error:
          'Firebase Admin SDK needs Authentication Admin permission (roles/firebaseauth.admin) on your Firebase project to mark emailVerified as true.',
      });
      return;
    }

    sendJson(res, 500, {
      ok: false,
      error: 'Could not finalize email verification right now. Please try again.',
    });
    return;
  }

  // Record OTP verification metadata on user profile if Admin Firestore access is available
  try {
    await getFirebaseAdminFirestore()
      .collection('users')
      .doc(verifiedUser.uid)
      .set(
        {
          emailOtpVerified: true,
          emailOtpVerifiedAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true }
      );
  } catch {
    // Non-blocking if profile doc is handled separately or IAM datastore role is optional
  }

  await clearOtpChallenge(verifiedUser.uid);

  sendJson(res, 200, {
    ok: true,
    emailVerified: true,
    email: verifiedUser.email,
  });
}

function isValidActionTokenParam(token?: unknown): token is string {
  return typeof token === 'string' && /^[a-zA-Z0-9_-]{16,64}$/.test(token.trim());
}

function buildCustomActionUrl(params: {
  appBaseUrl: string;
  mode: 'resetPassword';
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
    body.actionExpMs <= now + RESET_LINK_TTL_MS
      ? body.actionExpMs
      : now + RESET_LINK_TTL_MS;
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

  const logoPath = transport.provider === 'smtp' ? resolveRedEmailLogoPath() : null;
  const template = buildPasswordResetTemplate({
    recipientName: userRecord.displayName,
    recipientEmail: rawEmail,
    resetUrl,
    appBaseUrl,
    expiresInMinutes: Math.round(RESET_LINK_TTL_MS / 60000),
    useCidLogo: Boolean(logoPath),
  });

  try {
    await sendTransactionalEmail({
      toEmail: rawEmail,
      subject: template.subject,
      text: template.text,
      html: template.html,
      logoPath,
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
    const errCode =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code || '')
        : '';
    console.error('[auth/send-password-reset] Email delivery failed:', errCode, errMsg);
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

function isAuthorizedAdminEmailAddress(email?: string | null): boolean {
  if (!email) return false;
  return ADMIN_ALLOWED_EMAILS.includes(email.trim().toLowerCase());
}

export async function handleAdminSessionGet(req: ApiRequest, res: ApiResponse): Promise<void> {
  const verifiedUser = await verifyFirebaseBearerToken(req);
  if (!verifiedUser) {
    sendJson(res, 401, { ok: false, isAdmin: false, error: 'Authentication required.' });
    return;
  }
  const isAllowed =
    verifiedUser.emailVerified && isAuthorizedAdminEmailAddress(verifiedUser.email);
  sendJson(res, 200, {
    ok: true,
    isAdmin: isAllowed,
  });
}

export async function handleAdminSessionDelete(_req: ApiRequest, res: ApiResponse): Promise<void> {
  sendJson(res, 200, { ok: true, isAdmin: false });
}
