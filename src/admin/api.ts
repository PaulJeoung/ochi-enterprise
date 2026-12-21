import { API_BASE } from '../lib/api';
import type { AdminFile } from './types';

export class AdminApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly issues: { path: string; message: string }[] = [],
  ) {
    super(code);
  }
}

/** 세션이 만료되면 관리자 화면이 로그인으로 돌아가도록 알림 */
export const UNAUTHORIZED_EVENT = 'ochi-admin-unauthorized';

/** 관리자 API 호출 (쿠키 세션 + CSRF 방지 헤더) */
export async function adminApi<T>(path: string, options: { method?: string; body?: unknown } = {}): Promise<T> {
  if (!API_BASE) throw new AdminApiError(0, 'API_NOT_CONFIGURED');
  let res: Response;
  try {
    res = await fetch(`${API_BASE}/api/admin${path}`, {
      method: options.method ?? 'GET',
      credentials: 'include',
      headers: {
        Accept: 'application/json',
        'X-Ochi-Admin': '1',
        ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
  } catch {
    throw new AdminApiError(0, 'NETWORK_ERROR');
  }
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    if (res.status === 401 && path !== '/login') window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
    throw new AdminApiError(res.status, typeof data.error === 'string' ? data.error : 'ERROR', Array.isArray(data.issues) ? (data.issues as AdminApiError['issues']) : []);
  }
  return data as T;
}

export const UPLOAD_ACCEPT = 'image/jpeg,image/png,image/webp,image/gif,application/pdf,.jpg,.jpeg,.png,.webp,.gif,.pdf';
export const UPLOAD_MAX_MB = 20;

export type UploadResult = { files: AdminFile[]; rejected: { name: string; reason: string }[] };

/** 파일 업로드 (여러 개, 최대 10개). 형식이 맞지 않는 파일은 rejected로 돌아옴 */
export async function uploadFiles(files: File[]): Promise<UploadResult> {
  if (!API_BASE) throw new AdminApiError(0, 'API_NOT_CONFIGURED');
  const form = new FormData();
  files.forEach((f) => form.append('files', f));
  let res: Response;
  try {
    // Content-Type은 브라우저가 multipart 경계값과 함께 자동 지정
    res = await fetch(`${API_BASE}/api/admin/files`, { method: 'POST', credentials: 'include', headers: { 'X-Ochi-Admin': '1' }, body: form });
  } catch {
    throw new AdminApiError(0, 'NETWORK_ERROR');
  }
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    if (res.status === 401) window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
    throw new AdminApiError(res.status, typeof data.error === 'string' ? data.error : 'ERROR');
  }
  return data as UploadResult;
}

/** 화면에 보여줄 오류 문구 */
export function errorMessage(err: unknown): string {
  if (!(err instanceof AdminApiError)) return '알 수 없는 오류가 발생했습니다.';
  switch (err.code) {
    case 'API_NOT_CONFIGURED':
      return 'VITE_API_BASE_URL 이 설정되지 않아 관리자 기능을 쓸 수 없습니다.';
    case 'NETWORK_ERROR':
      return '서버에 연결할 수 없습니다. 사무실 PC의 API 서버가 켜져 있는지 확인해 주세요.';
    case 'INVALID_CREDENTIALS':
      return '아이디 또는 비밀번호가 올바르지 않습니다.';
    case 'TOO_MANY_REQUESTS':
      return '시도 횟수가 너무 많습니다. 잠시 후 다시 시도해 주세요.';
    case 'UNAUTHORIZED':
      return '로그인이 만료되었습니다. 다시 로그인해 주세요.';
    case 'INVALID_INPUT':
      return `입력값을 확인해 주세요. ${err.issues.map((i) => `${i.path}: ${i.message}`).join(' / ')}`;
    case 'DUPLICATE_ID':
      return '같은 id가 이미 있습니다. 다른 id를 입력해 주세요.';
    case 'FILE_NOT_FOUND':
      return '선택한 파일을 찾을 수 없습니다. 파일 목록을 새로 고쳐 주세요.';
    case 'FILE_TOO_LARGE':
      return `파일 하나의 최대 용량은 ${UPLOAD_MAX_MB}MB입니다.`;
    case 'TOO_MANY_FILES':
      return '한 번에 최대 10개까지 올릴 수 있습니다.';
    case 'UNSUPPORTED_TYPE':
      return '이미지(JPG, PNG, WEBP, GIF)와 PDF만 올릴 수 있습니다.';
    case 'NO_FILE':
      return '올릴 파일을 선택해 주세요.';
    case 'FILE_IN_USE':
      return '공지나 제작 사례에서 사용 중인 파일은 삭제할 수 없습니다. 먼저 해당 글에서 빼 주세요.';
    case 'NOT_FOUND':
      return '대상을 찾을 수 없습니다. 이미 삭제되었을 수 있습니다.';
    default:
      return `요청을 처리하지 못했습니다. (HTTP ${err.status})`;
  }
}
