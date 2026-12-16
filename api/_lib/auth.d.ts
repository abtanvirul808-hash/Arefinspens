import type { IncomingMessage, ServerResponse } from 'node:http';

export interface ApiRequest extends IncomingMessage {
  body?: unknown;
  ip?: string;
}

export type ApiResponse = ServerResponse<IncomingMessage>;

export function sendJson(res: ApiResponse, statusCode: number, payload: unknown): void;
export function handleEmailOtpStatusGet(req: ApiRequest, res: ApiResponse): Promise<void>;
export function handleSendEmailOtp(req: ApiRequest, res: ApiResponse): Promise<void>;
export function handleVerifyEmailOtp(req: ApiRequest, res: ApiResponse): Promise<void>;
export function handleCancelEmailOtp(req: ApiRequest, res: ApiResponse): Promise<void>;
export function handleSendPasswordReset(req: ApiRequest, res: ApiResponse): Promise<void>;
export function handleAdminSessionGet(req: ApiRequest, res: ApiResponse): Promise<void>;
export function handleAdminSessionDelete(req: ApiRequest, res: ApiResponse): Promise<void>;
