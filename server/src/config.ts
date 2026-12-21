import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** server/ 폴더 절대 경로 (src·dist 어디서 실행해도 동일) */
export const SERVER_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
/** 저장소 루트 (public/data JSON 이관용) */
export const REPO_ROOT = path.resolve(SERVER_ROOT, '..');

const envFile = path.join(SERVER_ROOT, '.env');
if (existsSync(envFile)) process.loadEnvFile(envFile);

function str(name: string, fallback?: string): string {
  const v = process.env[name]?.trim();
  if (v) return v;
  if (fallback !== undefined) return fallback;
  throw new Error(`[config] 환경 변수 ${name} 가 비어 있습니다. server/.env 를 확인하세요.`);
}

function int(name: string, fallback: number, min = 1): number {
  const raw = process.env[name]?.trim();
  if (!raw) return fallback;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < min) throw new Error(`[config] ${name} 는 ${min} 이상의 정수여야 합니다. (현재: ${raw})`);
  return n;
}

function schemaName(name: string, fallback: string): string {
  const v = str(name, fallback);
  if (!/^[a-z_][a-z0-9_]{0,62}$/.test(v)) throw new Error(`[config] ${name} 는 영문 소문자·숫자·_ 만 쓸 수 있습니다. (현재: ${v})`);
  return v;
}

const resolveFromServer = (p: string) => (path.isAbsolute(p) ? p : path.resolve(SERVER_ROOT, p));

export const config = {
  isProduction: process.env.NODE_ENV === 'production',
  host: str('HOST', '127.0.0.1'),
  port: int('PORT', 4000),
  databaseUrl: () => str('DATABASE_URL'),
  dbSchema: schemaName('DB_SCHEMA', 'ochi'),
  corsOrigins: str('CORS_ORIGINS', 'http://localhost:5164')
    .split(',')
    .map((s) => s.trim().replace(/\/$/, ''))
    .filter(Boolean),
  uploadDir: resolveFromServer(str('UPLOAD_DIR', './storage/uploads')),
  uploadMaxBytes: int('UPLOAD_MAX_MB', 20) * 1024 * 1024,
  inquiryRetentionYears: int('INQUIRY_RETENTION_YEARS', 3),
  logDir: path.join(SERVER_ROOT, 'logs'),
  accessLogKeepDays: int('ACCESS_LOG_KEEP_DAYS', 90),
  auditLogKeepDays: int('AUDIT_LOG_KEEP_DAYS', 365),
};

export const ADMIN_PASSWORD_MIN_LENGTH = 12;

/** 관리자 계정 설정. 서버 시작 시 검사해 비밀번호가 없거나 짧으면 시작하지 않음 */
export function adminConfig(): { username: string; password: string } {
  const username = str('ADMIN_USERNAME', 'ochi_admin');
  const password = process.env.ADMIN_PASSWORD ?? '';
  if (password.length < ADMIN_PASSWORD_MIN_LENGTH) {
    throw new Error(`[config] ADMIN_PASSWORD 는 ${ADMIN_PASSWORD_MIN_LENGTH}자 이상이어야 합니다. server/.env 를 확인하세요.`);
  }
  return { username, password };
}
