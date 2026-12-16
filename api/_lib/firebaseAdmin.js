import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { cert, getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function stripWrappingQuotes(value) {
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

function readFirebaseConfig() {
  const envProjectId = stripWrappingQuotes(process.env.FIREBASE_PROJECT_ID || '');
  const envDbId = stripWrappingQuotes(process.env.FIREBASE_DATABASE_ID || '');
  if (envProjectId && envDbId) {
    return { projectId: envProjectId, firestoreDatabaseId: envDbId };
  }

  const candidates = [
    path.resolve(__dirname, '../../firebase-applet-config.json'),
    path.resolve(process.cwd(), 'firebase-applet-config.json'),
    path.resolve(process.cwd(), '../firebase-applet-config.json'),
    path.resolve(process.cwd(), '../../firebase-applet-config.json'),
  ];

  for (const filePath of candidates) {
    try {
      if (!fs.existsSync(filePath)) continue;
      const raw = fs.readFileSync(filePath, 'utf8');
      const parsed = JSON.parse(raw);
      const projectId =
        envProjectId || (typeof parsed?.projectId === 'string' ? parsed.projectId.trim() : '');
      const firestoreDatabaseId =
        envDbId ||
        (typeof parsed?.firestoreDatabaseId === 'string'
          ? parsed.firestoreDatabaseId.trim()
          : '');
      if (projectId) {
        return { projectId, firestoreDatabaseId };
      }
    } catch {
      // Try next candidate
    }
  }

  return { projectId: envProjectId, firestoreDatabaseId: envDbId };
}

function readExplicitServiceAccount() {
  const rawJson = stripWrappingQuotes(process.env.FIREBASE_SERVICE_ACCOUNT_KEY || '');
  if (rawJson) {
    try {
      const parsed = JSON.parse(rawJson);
      if (parsed?.client_email && parsed?.private_key) {
        return {
          projectId: parsed.project_id,
          clientEmail: parsed.client_email,
          privateKey: String(parsed.private_key).replace(/\\n/g, '\n'),
        };
      }
    } catch {
      // Fall through to individual env vars
    }
  }

  const clientEmail = stripWrappingQuotes(process.env.FIREBASE_CLIENT_EMAIL || '');
  const rawPrivateKey = stripWrappingQuotes(process.env.FIREBASE_PRIVATE_KEY || '');
  if (clientEmail && rawPrivateKey) {
    return {
      clientEmail,
      privateKey: rawPrivateKey.replace(/\\n/g, '\n'),
    };
  }

  return null;
}

export function getFirebaseAdminApp() {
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

export function getFirebaseAdminAuth() {
  return getAuth(getFirebaseAdminApp());
}

export function getFirebaseAdminFirestore() {
  const { firestoreDatabaseId } = readFirebaseConfig();
  const app = getFirebaseAdminApp();
  if (firestoreDatabaseId && firestoreDatabaseId !== '(default)') {
    return getFirestore(app, firestoreDatabaseId);
  }
  return getFirestore(app);
}

export function isAdminSdkPermissionOrCredentialError(err) {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String(err.code || '').toLowerCase()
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
