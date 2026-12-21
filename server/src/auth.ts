import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import bcrypt from 'bcryptjs';
import type { CookieOptions, Request, RequestHandler, Response } from 'express';
import { adminConfig, config } from './config.js';
import { getPool } from './db.js';
import { audit } from './logging.js';

export const SESSION_COOKIE = 'ochi_admin_sid';
/** 로그인 후 최대 12시간, 2시간 동안 아무 요청이 없으면 만료 */
const ABSOLUTE_TTL_MS = 12 * 60 * 60 * 1000;
const IDLE_TTL_MINUTES = 120;

type AdminSecret = { username: string; passwordHash: string; tag: string };
let admin: AdminSecret | null = null;

const sha256 = (v: string) => createHash('sha256').update(v).digest();

/**
 * 서버 시작 시 1회: .env 비밀번호를 bcrypt 해시로 바꿔 메모리에만 보관하고 환경 변수에서는 지움.
 * tag는 비밀번호가 바뀌면 달라지므로, 비밀번호 변경 후 재시작하면 기존 세션이 모두 무효가 됨
 */
export function initAdminAuth(): void {
  const { username, password } = adminConfig();
  admin = {
    username,
    passwordHash: bcrypt.hashSync(password, 12),
    tag: createHmac('sha256', password).update('ochi-admin-session').digest('hex').slice(0, 16),
  };
  delete process.env.ADMIN_PASSWORD;
}

function requireSecret(): AdminSecret {
  if (!admin) throw new Error('initAdminAuth()가 호출되지 않았습니다.');
  return admin;
}

export async function verifyCredentials(username: string, password: string): Promise<boolean> {
  const secret = requireSecret();
  const userOk = timingSafeEqual(sha256(username), sha256(secret.username));
  // 아이디가 틀려도 같은 시간이 걸리도록 비밀번호 비교는 항상 수행
  const passOk = await bcrypt.compare(password, secret.passwordHash);
  return userOk && passOk;
}

function cookieOptions(req: Request): CookieOptions {
  return {
    httpOnly: true,
    sameSite: 'lax',
    // Cloudflare Tunnel(https)로 들어오면 Secure, 로컬 http 테스트에서는 해제
    secure: req.secure,
    path: '/api/admin',
  };
}

const tokenHash = (token: string) => sha256(token).toString('hex');

export async function createSession(req: Request, res: Response): Promise<void> {
  const secret = requireSecret();
  const token = randomBytes(32).toString('base64url');
  await getPool().query(
    `INSERT INTO sessions (token_hash, username, password_tag, client_ip, user_agent, expires_at)
     VALUES ($1, $2, $3, $4, $5, now() + make_interval(secs => $6))`,
    [tokenHash(token), secret.username, secret.tag, req.ip ?? null, (req.get('user-agent') ?? '').slice(0, 300) || null, ABSOLUTE_TTL_MS / 1000],
  );
  res.cookie(SESSION_COOKIE, token, { ...cookieOptions(req), maxAge: ABSOLUTE_TTL_MS });
}

export async function destroySession(req: Request, res: Response): Promise<void> {
  const token = req.cookies?.[SESSION_COOKIE];
  if (typeof token === 'string' && token) {
    await getPool().query('DELETE FROM sessions WHERE token_hash = $1', [tokenHash(token)]);
  }
  res.clearCookie(SESSION_COOKIE, cookieOptions(req));
}

/** 관리자 세션 확인. 통과하면 res.locals.admin 에 아이디 */
export const requireAdmin: RequestHandler = async (req, res, next) => {
  const secret = requireSecret();
  const token = req.cookies?.[SESSION_COOKIE];
  if (typeof token !== 'string' || !token) {
    // 로그인 화면 진입 시의 /me 확인은 정상 동작이라 제외, 그 외는 세션 없이 관리자 API를 호출한 것
    if (req.path !== '/me') await audit(req, 'ADMIN_NO_SESSION', { outcome: 'WARN', status: 401 });
    res.status(401).json({ error: 'UNAUTHORIZED' });
    return;
  }
  const hash = tokenHash(token);
  const { rows } = await getPool().query<{ username: string; password_tag: string; stale: boolean }>(
    `SELECT username, password_tag, last_seen_at < now() - interval '1 minute' AS stale
       FROM sessions
      WHERE token_hash = $1 AND expires_at > now() AND last_seen_at > now() - make_interval(mins => $2)`,
    [hash, IDLE_TTL_MINUTES],
  );
  const session = rows[0];
  if (!session || session.password_tag !== secret.tag || session.username !== secret.username) {
    // 만료된 세션(정상)과 DB에 없는 토큰(위조 가능성)을 구분해 기록
    const known = await getPool().query('SELECT 1 FROM sessions WHERE token_hash = $1', [hash]);
    await audit(req, 'SESSION_INVALID', {
      outcome: known.rowCount ? 'INFO' : 'WARN',
      status: 401,
      detail: { reason: known.rowCount ? 'expired_or_password_changed' : 'unknown_token' },
    });
    res.clearCookie(SESSION_COOKIE, cookieOptions(req));
    res.status(401).json({ error: 'UNAUTHORIZED' });
    return;
  }
  if (session.stale) await getPool().query('UPDATE sessions SET last_seen_at = now() WHERE token_hash = $1', [hash]);
  res.locals.admin = session.username;
  next();
};

/**
 * CSRF 방지: 상태를 바꾸는 요청은 허용된 Origin + 사용자 정의 헤더(X-Ochi-Admin: 1)가 있어야 함.
 * 사용자 정의 헤더가 붙은 교차 출처 요청은 CORS 사전 요청을 거치므로 허용 목록 밖에서는 보낼 수 없음
 */
export const csrfGuard: RequestHandler = async (req, res, next) => {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
    next();
    return;
  }
  const origin = req.get('origin');
  if (req.get('x-ochi-admin') !== '1' || (origin && !config.corsOrigins.includes(origin))) {
    await audit(req, 'CSRF_BLOCKED', { outcome: 'BLOCK', status: 403, detail: { origin: origin ?? null, header: req.get('x-ochi-admin') === '1' } });
    res.status(403).json({ error: 'FORBIDDEN' });
    return;
  }
  next();
};
