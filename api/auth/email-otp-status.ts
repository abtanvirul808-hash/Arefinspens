import {
  type ApiRequest,
  type ApiResponse,
  handleEmailOtpStatus,
  sendJson,
} from '../_lib/auth';

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (req.method !== 'GET') {
    sendJson(res, 405, { ok: false, error: 'Method not allowed' });
    return;
  }
  await handleEmailOtpStatus(res);
}
