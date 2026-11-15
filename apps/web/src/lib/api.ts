import { humanizeError, humanizeField, type HumanError } from './errors';

export interface ApiErrorBody {
  error: string;
  message: string;
  fields?: { path: string; message: string }[];
  violations?: { code: string; maxAgeDays?: number }[];
}

/**
 * An error from the API, already translated for people: `message` (and `human`) are what
 * the user should read; `body` keeps the raw codes for logic such as "show the login buttons on 401".
 */
export class ApiError extends Error {
  readonly human: HumanError;

  constructor(
    public readonly status: number,
    public readonly body: ApiErrorBody,
  ) {
    const human = humanizeError(status, body);
    super(human.title);
    this.name = 'ApiError';
    this.human = human;
  }

  get code() {
    return this.body.error;
  }

  /** Human-readable message for one form field, if the API rejected it. */
  fieldError(path: string) {
    const f = this.body.fields?.find((x) => x.path === path);
    return f ? humanizeField(f.path, f.message) : undefined;
  }

  /** Any thrown value as an ApiError. Non-API errors are bugs in the page, so they are logged for developers. */
  static from(e: unknown): ApiError {
    if (e instanceof ApiError) return e;
    console.error(e);
    return new ApiError(-1, { error: 'UNEXPECTED', message: e instanceof Error ? e.message : String(e) });
  }
}

let refreshing: Promise<boolean> | null = null;

/** One refresh in flight at a time, however many requests hit an expired token together. */
function refreshSession(): Promise<boolean> {
  refreshing ??= fetch('/api/auth/refresh', { method: 'POST', credentials: 'same-origin' })
    .then((r) => r.ok)
    .catch(() => false)
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

export async function api<T>(path: string, init: RequestInit & { json?: unknown } = {}, retry = true): Promise<T> {
  const { json, ...rest } = init;
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      ...rest,
      credentials: 'same-origin',
      headers: { ...(json !== undefined ? { 'Content-Type': 'application/json' } : {}), ...rest.headers },
      body: json !== undefined ? JSON.stringify(json) : rest.body,
    });
  } catch {
    throw new ApiError(0, { error: 'NETWORK', message: 'Network request failed' }); // offline, DNS failure, connection reset
  }

  if (res.status === 401 && retry && !path.startsWith('/auth/')) {
    if (await refreshSession()) return api<T>(path, init, false);
  }
  if (res.status === 204) return undefined as T;

  const isJson = res.headers.get('content-type')?.includes('application/json');
  const body: unknown = isJson ? await res.json().catch(() => null) : await res.text().catch(() => '');
  if (!res.ok) {
    const parsed = isJson && body && typeof body === 'object' && 'error' in body ? (body as ApiErrorBody) : { error: 'UNKNOWN', message: String(body ?? '') };
    throw new ApiError(res.status, parsed);
  }
  return body as T;
}
