import {
  type ApiRequest,
  type ApiResponse,
  handleVerifyEmailOtp,
  sendJson,
} from '../_lib/auth';

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    sendJson(res, 405, { ok: false, error: 'Method not allowed.' });
    return;
  }
  await handleVerifyEmailOtp(req, res);
}
