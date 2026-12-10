import {
  type ApiRequest,
  type ApiResponse,
  handleAdminSession,
  sendJson,
} from '../_lib/auth';

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (req.method !== 'GET' && req.method !== 'DELETE') {
    sendJson(res, 405, { ok: false, error: 'Method not allowed' });
    return;
  }
  await handleAdminSession(req, res);
}
