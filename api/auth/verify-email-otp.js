import {
  handleVerifyEmailOtp,
  sendJson,
} from '../_lib/auth.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    sendJson(res, 405, { ok: false, error: 'Method not allowed.' });
    return;
  }
  try {
    await handleVerifyEmailOtp(req, res);
  } catch (err) {
    console.error('[api/auth/verify-email-otp] Unhandled error:', err);
    sendJson(res, 500, {
      ok: false,
      error: 'Could not verify your 6-digit code right now. Please try again.',
    });
  }
}
