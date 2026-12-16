import {
  handleEmailOtpStatusGet,
  sendJson,
} from '../_lib/auth.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    sendJson(res, 405, { ok: false, error: 'Method not allowed.' });
    return;
  }
  try {
    await handleEmailOtpStatusGet(req, res);
  } catch (err) {
    console.error('[api/auth/email-otp-status] Unhandled error:', err);
    sendJson(res, 500, {
      ok: false,
      error: 'Could not check verification code status right now.',
    });
  }
}
