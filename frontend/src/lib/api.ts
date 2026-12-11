const API_BASE = import.meta.env.VITE_API_URL || '/api/v1';

export class ApiError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(status: number, message: string, code = 'API_ERROR', details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

let inMemoryAccessToken: string | null = null;
let refreshPromise: Promise<string | null> | null = null;

export function setAccessToken(token: string | null) {
  inMemoryAccessToken = token;
}

export function getAccessToken(): string | null {
  return inMemoryAccessToken;
}

async function attemptTokenRefresh(): Promise<string | null> {
  if (!refreshPromise) {
    refreshPromise = fetch(`${API_BASE}/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
    })
      .then(async (res) => {
        if (!res.ok) {
          inMemoryAccessToken = null;
          return null;
        }
        const json = (await res.json()) as { data?: { accessToken?: string } };
        const nextToken = json.data?.accessToken ?? null;
        inMemoryAccessToken = nextToken;
        return nextToken;
      })
      .catch(() => null)
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit & { skipAuthRefresh?: boolean } = {}
): Promise<{ data: T; meta?: Record<string, unknown> }> {
  const { skipAuthRefresh, headers, body, ...rest } = options;
  const isFormData = body instanceof FormData;

  const buildHeaders = (token: string | null): HeadersInit => ({
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(headers ?? {}),
  });

  let res = await fetch(`${API_BASE}${path}`, {
    ...rest,
    body,
    credentials: 'include',
    headers: buildHeaders(inMemoryAccessToken),
  });

  if (res.status === 401 && !skipAuthRefresh && !path.startsWith('/auth/login')) {
    const newToken = await attemptTokenRefresh();
    if (newToken) {
      res = await fetch(`${API_BASE}${path}`, {
        ...rest,
        body,
        credentials: 'include',
        headers: buildHeaders(newToken),
      });
    }
  }

  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    if (!res.ok) {
      throw new ApiError(res.status, `Request failed with status ${res.status}`);
    }
    return { data: (await res.text()) as unknown as T };
  }

  const payload = (await res.json()) as {
    success: boolean;
    data: T;
    meta?: Record<string, unknown>;
    error?: { code?: string; message?: string; details?: unknown };
  };

  if (!res.ok || !payload.success) {
    throw new ApiError(
      res.status,
      payload.error?.message || 'Request failed',
      payload.error?.code || 'API_ERROR',
      payload.error?.details
    );
  }

  return { data: payload.data, meta: payload.meta };
}

export async function apiDownload(path: string, filename: string) {
  const res = await fetch(`${API_BASE}${path}`, {
    credentials: 'include',
    headers: inMemoryAccessToken ? { Authorization: `Bearer ${inMemoryAccessToken}` } : {},
  });
  if (!res.ok) {
    throw new ApiError(res.status, 'Failed to download file');
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
