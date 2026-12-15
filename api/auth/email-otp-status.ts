import {
  type ApiRequest,
  type ApiResponse,
  handleEmailOtpStatusGet,
  sendJson,
} from '../_lib/auth';

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    sendJson(res, 405, { ok: false, error: 'Method not allowed.' });
    return;
  }
  await handleEmailOtpStatusGet(req, res);
}
