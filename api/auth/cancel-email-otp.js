import {
  handleCancelEmailOtp,
  sendJson,
} from '../_lib/auth.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    sendJson(res, 405, { ok: false, error: 'Method not allowed.' });
    return;
  }
  try {
    await handleCancelEmailOtp(req, res);
  } catch (err) {
    console.error('[api/auth/cancel-email-otp] Unhandled error:', err);
    sendJson(res, 500, {
      ok: false,
      error: 'Could not cancel verification right now.',
    });
  }
}
