import {
  type ApiRequest,
  type ApiResponse,
  handleSendEmailOtp,
  sendJson,
} from '../_lib/auth';

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    sendJson(res, 405, { ok: false, error: 'Method not allowed.' });
    return;
  }
  await handleSendEmailOtp(req, res);
}
