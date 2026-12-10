import {
  type ApiRequest,
  type ApiResponse,
  handleSetupAdminCode,
  sendJson,
} from '../_lib/auth';

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (req.method !== 'POST') {
    sendJson(res, 405, { ok: false, error: 'Method not allowed' });
    return;
  }
  await handleSetupAdminCode(req, res);
}
