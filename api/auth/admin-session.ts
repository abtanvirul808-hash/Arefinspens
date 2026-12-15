import {
  type ApiRequest,
  type ApiResponse,
  handleAdminSessionDelete,
  handleAdminSessionGet,
  sendJson,
} from '../_lib/auth';

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (req.method === 'GET') {
    await handleAdminSessionGet(req, res);
    return;
  }
  if (req.method === 'DELETE') {
    await handleAdminSessionDelete(req, res);
    return;
  }
  sendJson(res, 405, { ok: false, error: 'Method not allowed' });
}
