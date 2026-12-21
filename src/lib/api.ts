/** API 서버 주소 (예: https://api.ochi.trade). 비어 있으면 API를 쓰지 않고 public/data JSON만 사용 */
export const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? '').trim().replace(/\/+$/, '');

export const isApiEnabled = (): boolean => API_BASE !== '';

/** API가 준 파일 경로(/api/files/...)를 API 서버 주소로 바꿈. 그 외 경로(/data/...)는 그대로 */
export function resolveAssetUrl(url: string): string {
  return API_BASE && url.startsWith('/api/') ? `${API_BASE}${url}` : url;
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

/** API 호출 (기본 6초 제한). 실패하면 ApiError */
export async function apiFetch(path: string, init: RequestInit = {}, timeoutMs = 6000): Promise<unknown> {
  if (!API_BASE) throw new ApiError('VITE_API_BASE_URL 이 설정되지 않았습니다.', 0);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${API_BASE}${path}`, {
      ...init,
      signal: controller.signal,
      headers: { Accept: 'application/json', ...(init.body ? { 'Content-Type': 'application/json' } : {}), ...init.headers },
    });
    if (!res.ok) throw new ApiError(`${path} 요청 실패 (HTTP ${res.status})`, res.status);
    return await res.json();
  } catch (err) {
    if (err instanceof ApiError) throw err;
    throw new ApiError(`${path} 요청 실패 (${err instanceof Error ? err.message : '네트워크 오류'})`, 0);
  } finally {
    clearTimeout(timer);
  }
}

/** API에서 먼저 읽고, 설정이 없거나 실패하면 정적 JSON으로 대체 */
export async function loadWithFallback<T>(apiPath: string, fallback: () => Promise<unknown>, parse: (data: unknown) => T): Promise<T> {
  if (isApiEnabled()) {
    try {
      return parse(await apiFetch(apiPath));
    } catch (err) {
      console.warn(`[api] ${apiPath} 실패 → 정적 JSON으로 대체합니다.`, err);
    }
  }
  return parse(await fallback());
}
