import {
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { db } from '../firebase';

export const AUTH_ACTION_LINK_TTL_MS = 5 * 60 * 1000;
export const AUTH_ACTION_LINK_TTL_MINUTES = 5;

export type AuthActionLinkType = 'verifyEmail' | 'resetPassword';

export interface AuthActionTokenCreationResult {
  tokenId: string;
  expiresAtMs: number;
  persistedInFirestore: boolean;
}

export interface AuthActionTokenCheckResult {
  valid: boolean;
  reason?: 'used' | 'expired' | 'invalid' | 'missing';
  expiresAtMs?: number;
  remainingMs?: number;
}

export interface ParsedAuthActionLocation {
  mode: AuthActionLinkType | null;
  rawMode: string | null;
  oobCode: string | null;
  tokenId: string | null;
  expMs: number | null;
  actionType: AuthActionLinkType | null;
  hasAnyActionParam: boolean;
}

const TOKEN_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-';

export function generateActionTokenId(length = 24): string {
  const bytes = new Uint8Array(length);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let id = '';
  for (let i = 0; i < length; i += 1) {
    id += TOKEN_ALPHABET[bytes[i] % TOKEN_ALPHABET.length];
  }
  return id;
}

export function isValidActionTokenId(tokenId?: string | null): tokenId is string {
  return Boolean(tokenId && /^[a-zA-Z0-9_-]{16,64}$/.test(tokenId));
}

function extractFirestoreMs(val: unknown): number {
  if (!val) return 0;
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'object') {
    const maybeTs = val as { toMillis?: () => number; seconds?: number };
    if (typeof maybeTs.toMillis === 'function') {
      const ms = maybeTs.toMillis();
      return Number.isFinite(ms) ? ms : 0;
    }
    if (typeof maybeTs.seconds === 'number') {
      return Math.round(maybeTs.seconds * 1000);
    }
  }
  return 0;
}

export async function createAuthActionToken(
  type: AuthActionLinkType
): Promise<AuthActionTokenCreationResult> {
  const tokenId = generateActionTokenId(24);
  const expiresAtMs = Date.now() + AUTH_ACTION_LINK_TTL_MS;

  try {
    await setDoc(doc(db, 'authActionLinks', tokenId), {
      id: tokenId,
      type,
      expiresAtMs,
      consumed: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { tokenId, expiresAtMs, persistedInFirestore: true };
  } catch {
    return { tokenId, expiresAtMs, persistedInFirestore: false };
  }
}

export async function checkAuthActionTokenStatus(
  tokenId: string,
  expectedType?: AuthActionLinkType
): Promise<AuthActionTokenCheckResult> {
  if (!isValidActionTokenId(tokenId)) {
    return { valid: false, reason: 'invalid' };
  }

  try {
    const snap = await getDoc(doc(db, 'authActionLinks', tokenId));
    if (!snap.exists()) {
      return { valid: false, reason: 'missing' };
    }
    const data = snap.data() as Record<string, unknown>;
    const docType = data.type;
    if (expectedType && docType !== expectedType) {
      return { valid: false, reason: 'invalid' };
    }
    if (data.consumed === true) {
      return { valid: false, reason: 'used' };
    }

    const storedExpiresMs =
      typeof data.expiresAtMs === 'number' && Number.isFinite(data.expiresAtMs)
        ? data.expiresAtMs
        : 0;
    const createdMs = extractFirestoreMs(data.createdAt);
    const serverCapMs = createdMs > 0 ? createdMs + AUTH_ACTION_LINK_TTL_MS : 0;
    const effectiveExpiresAtMs =
      storedExpiresMs > 0 && serverCapMs > 0
        ? Math.min(storedExpiresMs, serverCapMs)
        : serverCapMs || storedExpiresMs;

    if (!effectiveExpiresAtMs || Date.now() > effectiveExpiresAtMs) {
      return {
        valid: false,
        reason: 'expired',
        expiresAtMs: effectiveExpiresAtMs || undefined,
      };
    }

    return {
      valid: true,
      expiresAtMs: effectiveExpiresAtMs,
      remainingMs: Math.max(0, effectiveExpiresAtMs - Date.now()),
    };
  } catch {
    return { valid: false, reason: 'missing' };
  }
}

export async function consumeAuthActionToken(tokenId?: string | null): Promise<void> {
  if (!isValidActionTokenId(tokenId)) return;
  try {
    await updateDoc(doc(db, 'authActionLinks', tokenId), {
      consumed: true,
      consumedAtMs: Date.now(),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Already consumed or past 5-minute server rule cutoff
  }
}

export function formatCountdownMmSs(remainingMs: number): string {
  const totalSec = Math.max(0, Math.ceil(remainingMs / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function getHashQueryParams(hash: string): URLSearchParams {
  const qIndex = hash.indexOf('?');
  if (qIndex === -1) return new URLSearchParams();
  return new URLSearchParams(hash.slice(qIndex + 1));
}

export function parseAuthActionParamsFromLocation(): ParsedAuthActionLocation {
  if (typeof window === 'undefined') {
    return {
      mode: null,
      rawMode: null,
      oobCode: null,
      tokenId: null,
      expMs: null,
      actionType: null,
      hasAnyActionParam: false,
    };
  }

  const topParams = new URLSearchParams(window.location.search);
  const hashParams = getHashQueryParams(window.location.hash || '');

  const getParam = (key: string): string | null =>
    topParams.get(key)?.trim() || hashParams.get(key)?.trim() || null;

  const rawMode = getParam('mode');
  const mode: AuthActionLinkType | null =
    rawMode === 'verifyEmail' || rawMode === 'resetPassword' ? rawMode : null;
  const oobCode = getParam('oobCode');

  let tokenId = getParam('tid');
  let expRaw = getParam('exp');
  let actionTypeRaw = getParam('actionType');

  const extractFromUrlString = (candidateUrl: string | null) => {
    if (!candidateUrl) return;
    try {
      const parsed = new URL(candidateUrl, window.location.origin);
      const p = parsed.searchParams;
      if (!tokenId) tokenId = p.get('tid')?.trim() || null;
      if (!expRaw) expRaw = p.get('exp')?.trim() || null;
      if (!actionTypeRaw) actionTypeRaw = p.get('actionType')?.trim() || null;
      const nestedContinue = p.get('continueUrl');
      if (nestedContinue && (!tokenId || !expRaw)) {
        const parsedNested = new URL(nestedContinue, window.location.origin);
        if (!tokenId) tokenId = parsedNested.searchParams.get('tid')?.trim() || null;
        if (!expRaw) expRaw = parsedNested.searchParams.get('exp')?.trim() || null;
        if (!actionTypeRaw) {
          actionTypeRaw = parsedNested.searchParams.get('actionType')?.trim() || null;
        }
      }
    } catch {
      // Ignore malformed continueUrl
    }
  };

  extractFromUrlString(getParam('continueUrl'));

  const parsedExp = expRaw ? Number(expRaw) : NaN;
  const expMs = Number.isFinite(parsedExp) && parsedExp > 0 ? parsedExp : null;
  const actionType: AuthActionLinkType | null =
    actionTypeRaw === 'verifyEmail' || actionTypeRaw === 'resetPassword'
      ? actionTypeRaw
      : null;

  const hasAnyActionParam = Boolean(rawMode || oobCode || tokenId || actionType);

  return {
    mode,
    rawMode,
    oobCode,
    tokenId: isValidActionTokenId(tokenId) ? tokenId : null,
    expMs,
    actionType,
    hasAnyActionParam,
  };
}

export function clearAuthActionParamsFromUrl(): void {
  if (typeof window === 'undefined') return;
  try {
    const url = new URL(window.location.href);
    const keysToDelete = [
      'mode',
      'oobCode',
      'apiKey',
      'continueUrl',
      'lang',
      'tid',
      'exp',
      'actionType',
    ];
    let changed = false;
    for (const k of keysToDelete) {
      if (url.searchParams.has(k)) {
        url.searchParams.delete(k);
        changed = true;
      }
    }

    let nextHash = url.hash || '#/';
    const qIndex = nextHash.indexOf('?');
    if (qIndex !== -1) {
      const hashBase = nextHash.slice(0, qIndex) || '#/';
      const hashQuery = new URLSearchParams(nextHash.slice(qIndex + 1));
      let hashChanged = false;
      for (const k of keysToDelete) {
        if (hashQuery.has(k)) {
          hashQuery.delete(k);
          hashChanged = true;
        }
      }
      if (hashChanged) {
        const remainingHashQuery = hashQuery.toString();
        nextHash = remainingHashQuery ? `${hashBase}?${remainingHashQuery}` : hashBase;
        changed = true;
      }
    }

    if (changed) {
      const cleanPath =
        url.pathname === '/__/auth/action' || url.pathname === '/auth/action'
          ? '/'
          : url.pathname;
      const nextUrl = `${cleanPath}${url.search}${nextHash}`;
      window.history.replaceState({}, document.title, nextUrl);
    }
  } catch {
    // Ignore history replaceState errors
  }
}
