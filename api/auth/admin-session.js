import {
  handleAdminSessionDelete,
  handleAdminSessionGet,
  sendJson,
} from '../_lib/auth.js';

export default async function handler(req, res) {
  try {
    if (req.method === 'GET') {
      await handleAdminSessionGet(req, res);
      return;
    }
    if (req.method === 'DELETE') {
      await handleAdminSessionDelete(req, res);
      return;
    }
    sendJson(res, 405, { ok: false, error: 'Method not allowed' });
  } catch (err) {
    console.error('[api/auth/admin-session] Unhandled error:', err);
    sendJson(res, 500, {
      ok: false,
      isAdmin: false,
      error: 'Could not verify admin session right now.',
    });
  }
}
