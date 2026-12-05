/**
 * Minimal typed HTTP client for the Node/Express API.
 *
 * Every HTTP adapter (execution now; workspace, auth, submissions later) goes
 * through this one place so base URL, auth headers and error mapping stay
 * centralized.
 */

export interface ApiErrorBody {
  code: string
  message: string
  requestId?: string
}

export class ApiError extends Error {
  /** HTTP status; 0 when the server could not be reached at all. */
  readonly status: number
  readonly body: ApiErrorBody | null
  readonly retryAfterSeconds: number | null

  constructor(status: number, message: string, body: ApiErrorBody | null, retryAfterSeconds: number | null = null) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.body = body
    this.retryAfterSeconds = retryAfterSeconds
  }
}

export interface RequestOptions {
  signal?: AbortSignal
  headers?: HeadersInit
}

export interface HttpClient {
  get<T>(path: string, options?: RequestOptions): Promise<T>
  post<T>(path: string, body: unknown, options?: RequestOptions): Promise<T>
  put<T>(path: string, body: unknown, options?: RequestOptions): Promise<T>
  delete<T>(path: string, options?: RequestOptions): Promise<T>
  /** A file the server sends as an attachment, with the name it suggests. */
  download(path: string, options?: RequestOptions): Promise<{ blob: Blob; filename: string }>
}

export interface HttpClientOptions {
  baseUrl: string
  /** Returns the current bearer token (auth phase). */
  getAuthToken?: () => string | null
}

export function createHttpClient({ baseUrl, getAuthToken }: HttpClientOptions): HttpClient {
  async function send(method: string, path: string, body: unknown, options: RequestOptions, accept: string): Promise<Response> {
    const headers = new Headers(options.headers)
    headers.set('Accept', accept)
    if (body !== undefined) headers.set('Content-Type', 'application/json')
    const token = getAuthToken?.()
    if (token) headers.set('Authorization', `Bearer ${token}`)

    try {
      return await fetch(`${baseUrl}${path}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: options.signal,
      })
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') throw error
      if (error instanceof DOMException && error.name === 'TimeoutError') {
        throw new ApiError(408, 'The request timed out.', null)
      }
      throw new ApiError(0, 'Cannot reach the server.', null)
    }
  }

  async function download(path: string, options: RequestOptions = {}) {
    const response = await send('GET', path, undefined, options, '*/*')
    if (!response.ok) {
      let errorBody: ApiErrorBody | null = null
      try {
        errorBody = extractErrorBody(JSON.parse(await response.text()))
      } catch {
        errorBody = null
      }
      throw new ApiError(response.status, errorBody?.message ?? `Request failed with status ${response.status}.`, errorBody)
    }
    const disposition = response.headers.get('Content-Disposition') ?? ''
    const filename = /filename="([^"]+)"/.exec(disposition)?.[1] ?? 'download'
    return { blob: await response.blob(), filename }
  }

  async function request<T>(method: string, path: string, body?: unknown, options: RequestOptions = {}): Promise<T> {
    const response = await send(method, path, body, options, 'application/json')

    // Proxies can answer with HTML/text (e.g. a gateway error page) — never assume JSON.
    const text = await response.text()
    let data: unknown = null
    if (text) {
      try {
        data = JSON.parse(text)
      } catch {
        data = null
      }
    }

    if (!response.ok) {
      const errorBody = extractErrorBody(data)
      const retryAfter = Number(response.headers.get('Retry-After'))
      throw new ApiError(
        response.status,
        errorBody?.message ?? `Request failed with status ${response.status}.`,
        errorBody,
        Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : null,
      )
    }
    if (data === null) throw new ApiError(502, 'The server returned an invalid response.', null)
    return data as T
  }

  return {
    get: (path, options) => request('GET', path, undefined, options),
    post: (path, body, options) => request('POST', path, body, options),
    put: (path, body, options) => request('PUT', path, body, options),
    delete: (path, options) => request('DELETE', path, undefined, options),
    download,
  }
}

function extractErrorBody(data: unknown): ApiErrorBody | null {
  if (typeof data !== 'object' || data === null || !('error' in data)) return null
  const error = (data as { error: unknown }).error
  if (typeof error !== 'object' || error === null) return null
  const { code, message, requestId } = error as Record<string, unknown>
  if (typeof code !== 'string' || typeof message !== 'string') return null
  return { code, message, requestId: typeof requestId === 'string' ? requestId : undefined }
}
