export interface ApiErrorBody {
  code: string;
  message: string;
  details?: Record<string, unknown>;
}

export type HttpMethod = 'GET' | 'POST' | 'PATCH';

export interface ApiRequestOptions {
  method?: HttpMethod;
  headers?: Record<string, string>;
  body?: unknown;
}

const DEFAULT_BASE_URL = 'http://localhost:8000';

export function resolveBaseUrl(): string {
  const configured = import.meta.env.VITE_API_BASE_URL as string | undefined;
  if (configured === undefined || configured === null || configured.trim() === '') {
    return DEFAULT_BASE_URL;
  }
  const trimmed = configured.trim();
  if (!/^https?:\/\/.+/.test(trimmed)) {
    throw new Error(
      `VITE_API_BASE_URL 无效（收到 "${configured}"），必须为 http(s):// 开头的绝对地址。`,
    );
  }
  return trimmed.replace(/\/+$/, '');
}

export class ApiError extends Error {
  readonly status: number | null;
  readonly code: string | null;
  readonly details: Record<string, unknown> | null;

  constructor(message: string, status: number | null = null, code: string | null = null, details: Record<string, unknown> | null = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

async function parseApiError(status: number, raw: unknown): Promise<ApiError> {
  if (typeof raw === 'object' && raw !== null) {
    const obj = raw as { error?: { code?: string; message?: string; details?: Record<string, unknown> } };
    const err = obj.error;
    if (err !== undefined) {
      return new ApiError(
        err.message ?? `请求失败（HTTP ${status}）`,
        status,
        err.code ?? null,
        err.details ?? null,
      );
    }
  }
  return new ApiError(`请求失败（HTTP ${status}）`, status, null, null);
}

export async function apiRequest<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const baseUrl = resolveBaseUrl();
  const method = options.method ?? 'GET';
  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...options.headers,
  };
  let body: string | undefined;
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(options.body);
  }

  let response: Response;
  try {
    response = await fetch(`${baseUrl}${path}`, {
      method,
      headers,
      body,
    });
  } catch (raw) {
    throw new ApiError(
      `无法连接到服务器：${baseUrl}。请确认后端已启动并可访问。`,
      null,
      'NETWORK_ERROR',
      { baseUrl },
    );
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const contentType = response.headers.get('content-type') ?? '';
  let payload: unknown = null;
  if (contentType.includes('application/json') || response.status !== 204) {
    try {
      payload = await response.json();
    } catch {
      payload = null;
    }
  }

  if (!response.ok) {
    throw await parseApiError(response.status, payload);
  }

  const wrapper = payload as { data?: T } | null;
  if (wrapper === null || wrapper === undefined || wrapper.data === undefined) {
    throw new ApiError('服务器响应缺少统一的 data 字段。', response.status, 'INVALID_RESPONSE', null);
  }
  return wrapper.data;
}
