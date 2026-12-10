import {
  type ApiRequest,
  type ApiResponse,
  handleAdminCodeStatus,
  sendJson,
} from '../_lib/auth';

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (req.method !== 'GET') {
    sendJson(res, 405, { ok: false, error: 'Method not allowed' });
    return;
  }
  await handleAdminCodeStatus(res);
}
