import fs from 'node:fs';
import path from 'node:path';
import { cert, getApp, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getAuth, type Auth } from 'firebase-admin/auth';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';

function readFirebaseConfig(): { projectId: string; firestoreDatabaseId: string } {
  const envProjectId = (process.env.FIREBASE_PROJECT_ID || '').trim();
  const envDbId = (process.env.FIREBASE_DATABASE_ID || '').trim();
  if (envProjectId && envDbId) {
    return { projectId: envProjectId, firestoreDatabaseId: envDbId };
  }

  const candidates = [
    path.resolve(process.cwd(), 'firebase-applet-config.json'),
    path.resolve(process.cwd(), '../firebase-applet-config.json'),
    path.resolve(process.cwd(), '../../firebase-applet-config.json'),
  ];

  for (const filePath of candidates) {
    try {
      if (!fs.existsSync(filePath)) continue;
      const raw = fs.readFileSync(filePath, 'utf8');
      const parsed = JSON.parse(raw) as { projectId?: string; firestoreDatabaseId?: string };
      const projectId = envProjectId || (typeof parsed.projectId === 'string' ? parsed.projectId.trim() : '');
      const firestoreDatabaseId =
        envDbId || (typeof parsed.firestoreDatabaseId === 'string' ? parsed.firestoreDatabaseId.trim() : '');
      if (projectId) {
        return { projectId, firestoreDatabaseId };
      }
    } catch {
      // Try next candidate
    }
  }

  return { projectId: envProjectId, firestoreDatabaseId: envDbId };
}

function readExplicitServiceAccount():
  | { projectId?: string; clientEmail: string; privateKey: string }
  | null {
  const rawJson = (process.env.FIREBASE_SERVICE_ACCOUNT_KEY || '').trim();
  if (rawJson) {
    try {
      const parsed = JSON.parse(rawJson) as {
        project_id?: string;
        client_email?: string;
        private_key?: string;
      };
      if (parsed.client_email && parsed.private_key) {
        return {
          projectId: parsed.project_id,
          clientEmail: parsed.client_email,
          privateKey: parsed.private_key.replace(/\\n/g, '\n'),
        };
      }
    } catch {
      // Fall through to individual env vars
    }
  }

  const clientEmail = (process.env.FIREBASE_CLIENT_EMAIL || '').trim();
  const rawPrivateKey = (process.env.FIREBASE_PRIVATE_KEY || '').trim();
  if (clientEmail && rawPrivateKey) {
    return {
      clientEmail,
      privateKey: rawPrivateKey.replace(/\\n/g, '\n'),
    };
  }

  return null;
}

export function getFirebaseAdminApp(): App {
  if (getApps().length > 0) {
    return getApp();
  }
  const { projectId } = readFirebaseConfig();
  const serviceAccount = readExplicitServiceAccount();
  if (serviceAccount) {
    return initializeApp({
      credential: cert(serviceAccount),
      projectId: projectId || serviceAccount.projectId,
    });
  }
  return projectId ? initializeApp({ projectId }) : initializeApp();
}

export function getFirebaseAdminAuth(): Auth {
  return getAuth(getFirebaseAdminApp());
}

export function getFirebaseAdminFirestore(): Firestore {
  const { firestoreDatabaseId } = readFirebaseConfig();
  const app = getFirebaseAdminApp();
  if (firestoreDatabaseId && firestoreDatabaseId !== '(default)') {
    return getFirestore(app, firestoreDatabaseId);
  }
  return getFirestore(app);
}

export function isAdminSdkPermissionOrCredentialError(err: unknown): boolean {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code || '').toLowerCase()
      : '';
  const msg = (err instanceof Error ? err.message : String(err || '')).toLowerCase();

  return (
    code.includes('permission-denied') ||
    code.includes('insufficient-permission') ||
    code.includes('unauthenticated') ||
    code.includes('credential') ||
    code.includes('auth/internal-error') ||
    msg.includes('permission_denied') ||
    msg.includes('permission denied') ||
    msg.includes('insufficient permission') ||
    msg.includes('unauthenticated') ||
    msg.includes('could not load the default credentials') ||
    msg.includes('default credentials') ||
    msg.includes('could not refresh access token') ||
    msg.includes('unable to detect a project id') ||
    msg.includes('metadata') ||
    msg.includes('iam') ||
    msg.includes('timeout') ||
    msg.includes('enotfound') ||
    msg.includes('ehostunreach') ||
    msg.includes('econnrefused') ||
    msg.includes('fetch failed')
  );
}
