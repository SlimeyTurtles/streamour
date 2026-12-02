// Browser-side fetch helpers for the JSON API.

export class ApiError extends Error {
  status: number;
  /** The form field the server blames, when it names one. */
  field?: string;
  constructor(message: string, status: number, field?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.field = field;
  }
}

/**
 * Calls a JSON endpoint and returns its body. Throws ApiError with the
 * server's message on a non-2xx answer. With `authRedirect` (the default), a
 * 401 sends the browser to the sign-in page.
 */
export async function api<T = Record<string, unknown>>(
  url: string,
  options: { method?: string; body?: unknown; authRedirect?: boolean } = {}
): Promise<T> {
  const { method = 'GET', body, authRedirect = true } = options;
  let response: Response;
  try {
    response = await fetch(url, {
      method,
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError('Could not reach the server. Check your connection.', 0);
  }
  let data: Record<string, unknown> = {};
  try {
    data = await response.json();
  } catch {
    // no body
  }
  if (!response.ok) {
    if (response.status === 401 && authRedirect && typeof window !== 'undefined') {
      window.location.href = '/login';
    }
    throw new ApiError(
      typeof data.error === 'string' ? data.error : `Request failed (${response.status})`,
      response.status,
      typeof data.field === 'string' ? data.field : undefined
    );
  }
  return data as T;
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Something went wrong';
}
