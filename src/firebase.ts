import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import {
  doc,
  Firestore,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
const configuredDatabaseId = firebaseConfig.firestoreDatabaseId?.trim();
const resolvedDatabaseId =
  configuredDatabaseId && configuredDatabaseId !== '(default)'
    ? configuredDatabaseId
    : undefined;

function createFirestoreInstance(): Firestore {
  try {
    return initializeFirestore(
      app,
      {
        localCache: persistentLocalCache({
          tabManager: persistentMultipleTabManager(),
        }),
      },
      resolvedDatabaseId
    );
  } catch {
    return resolvedDatabaseId ? getFirestore(app, resolvedDatabaseId) : getFirestore(app);
  }
}

export const db = createFirestoreInstance();
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const ADMIN_ALLOWED_EMAILS: string[] = ['arefinmart1@gmail.com'];

export function isAuthorizedAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  return ADMIN_ALLOWED_EMAILS.includes(email.trim().toLowerCase());
}

export function redactSensitiveEmails(text: string): string {
  let cleaned = text;
  for (const adminEmail of ADMIN_ALLOWED_EMAILS) {
    const escaped = adminEmail.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    cleaned = cleaned.replace(new RegExp(escaped, 'gi'), '[authorized-admin]');
  }
  return cleaned;
}

export function formatLiveSyncError(
  error: unknown,
  fallback = 'Live sync could not be completed. Please sign in with an authorized admin Google account.'
): string {
  let raw = error instanceof Error ? error.message : String(error || '');
  let trimmed = raw.trim();
  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed) as { error?: string };
      if (parsed?.error) {
        raw = parsed.error;
        trimmed = raw.trim();
      } else {
        return fallback;
      }
    } catch {
      return fallback;
    }
  }
  if (!trimmed) {
    return fallback;
  }

  const lower = trimmed.toLowerCase();
  if (lower.includes('email-already-in-use')) {
    return 'An account with this email address already exists. Please sign in instead.';
  }
  if (
    lower.includes('invalid-credential') ||
    lower.includes('wrong-password')
  ) {
    return 'Invalid email/username or password. Please check your details and try again.';
  }
  if (lower.includes('weak-password')) {
    return 'Password must be at least 6 characters long.';
  }
  if (lower.includes('invalid-email')) {
    return 'Please enter a valid email address.';
  }
  if (lower.includes('operation-not-allowed')) {
    return 'Email/Password sign-in needs to be enabled in Firebase Console (Authentication → Sign-in method → Email/Password). You can also use Google Sign-In.';
  }
  if (lower.includes('permission') || lower.includes('insufficient')) {
    if (auth.currentUser?.emailVerified && isAuthorizedAdminEmail(auth.currentUser.email)) {
      return 'Firestore denied write access for your admin account. Please verify your Firestore security rules are deployed to this database.';
    }
    return 'Live sync permission denied. Please connect an authorized account.';
  }
  if (lower.includes('unauthorized-domain')) {
    return 'This site domain is not authorized in Firebase Authentication settings.';
  }
  if (lower.includes('too-many-requests')) {
    return 'Too many requests right now. Please wait a minute and try again.';
  }
  if (lower.includes('user-not-found')) {
    return 'No account was found with that email address.';
  }
  if (lower.includes('user-disabled')) {
    return 'This account has been disabled.';
  }
  if (lower.includes('expired-action-code') || lower.includes('invalid-action-code')) {
    return 'This email link has expired or was already used. Please request a new email.';
  }
  if (lower.includes('requires-recent-login')) {
    return 'Please sign out and sign back in to finish this change.';
  }
  if (lower.includes('popup-closed-by-user')) {
    return 'Google sign-in popup was closed before finishing.';
  }

  // Never expose any email address in Live Sync UI error banners
  const withoutEmails = redactSensitiveEmails(trimmed).replace(
    /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g,
    '[redacted]'
  );

  if (withoutEmails.includes('[authorized-admin]') || withoutEmails.includes('[redacted]')) {
    return fallback;
  }
  return withoutEmails || fallback;
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const rawEmail = auth.currentUser?.email;
  const safeEmail = rawEmail && isAuthorizedAdminEmail(rawEmail) ? '[authorized-admin]' : rawEmail;
  const rawMessage = error instanceof Error ? error.message : String(error);

  const errInfo: FirestoreErrorInfo = {
    error: redactSensitiveEmails(rawMessage),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: safeEmail,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email:
            provider.email && isAuthorizedAdminEmail(provider.email)
              ? '[authorized-admin]'
              : provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

if (typeof window !== 'undefined') {
  window.setTimeout(() => {
    void testConnection();
  }, 1500);
}
