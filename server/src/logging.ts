import { appendFile, mkdir, readdir, rm } from 'node:fs/promises';
import path from 'node:path';
import type { Request, RequestHandler } from 'express';
import { config } from './config.js';
import { getPool } from './db.js';

const kstDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' });
const ACCESS_FILE_RE = /^access-(\d{4}-\d{2}-\d{2})\.log$/;

/** 실제 접속자 정보 (Cloudflare Tunnel 경유: IP는 trust proxy로, 국가는 CF-IPCountry 헤더) */
export function clientInfo(req: Request) {
  return {
    ip: req.ip ?? null,
    country: (req.get('cf-ipcountry') ?? '').slice(0, 8) || null,
    userAgent: (req.get('user-agent') ?? '').slice(0, 300) || null,
  };
}

/** 관리자 API는 검색어 등 개인정보가 섞일 수 있어 쿼리 문자열을 빼고 기록 */
function loggedPath(req: Request): string {
  const url = req.originalUrl;
  const clean = url.startsWith('/api/admin') ? url.split('?')[0] : url;
  return clean.slice(0, 500);
}

// ---------------------------------------------------------------------------
// ① 접속 로그 (파일): 모든 요청 1줄씩 JSON. 하루 1파일, 기록 순서 유지
// ---------------------------------------------------------------------------
let writeChain: Promise<unknown> = Promise.resolve();
let dirReady = false;

function writeAccessLine(entry: Record<string, unknown>) {
  const file = path.join(config.logDir, `access-${kstDate.format(new Date())}.log`);
  const line = `${JSON.stringify(entry)}\n`;
  writeChain = writeChain
    .then(async () => {
      if (!dirReady) {
        await mkdir(config.logDir, { recursive: true });
        dirReady = true;
      }
      await appendFile(file, line, 'utf8');
    })
    .catch((err) => console.error('[log] 접속 로그 기록 실패', err instanceof Error ? err.message : err));
}

export const accessLog: RequestHandler = (req, res, next) => {
  const started = process.hrtime.bigint();
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    const { ip, country, userAgent } = clientInfo(req);
    writeAccessLine({
      t: new Date().toISOString(),
      ip,
      country,
      method: req.method,
      path: loggedPath(req),
      status: res.headersSent ? res.statusCode : 0, // 0 = 응답 전에 연결이 끊김
      ms: Number((process.hrtime.bigint() - started) / 1_000_000n),
      admin: typeof res.locals.admin === 'string' ? res.locals.admin : undefined,
      ua: userAgent,
    });
  };
  res.on('finish', finish);
  res.on('close', finish);
  next();
};

/** 보관 기간이 지난 접속 로그 파일 삭제 */
export async function pruneAccessLogs(): Promise<number> {
  const cutoff = kstDate.format(new Date(Date.now() - config.accessLogKeepDays * 24 * 60 * 60 * 1000));
  const names = await readdir(config.logDir).catch(() => [] as string[]);
  const old = names.filter((n) => {
    const m = ACCESS_FILE_RE.exec(n);
    return m !== null && m[1] < cutoff;
  });
  await Promise.all(old.map((n) => rm(path.join(config.logDir, n), { force: true })));
  return old.length;
}

// ---------------------------------------------------------------------------
// ② 보안·감사 로그 (DB): 로그인 시도, 차단, 관리자 작업
// ---------------------------------------------------------------------------
export type AuditOutcome = 'INFO' | 'WARN' | 'BLOCK';

export type AuditEvent =
  | 'LOGIN_SUCCESS'
  | 'LOGIN_FAILED'
  | 'LOGIN_BLOCKED'
  | 'LOGOUT'
  | 'SESSION_INVALID'
  | 'ADMIN_NO_SESSION'
  | 'CSRF_BLOCKED'
  | 'INQUIRY_SUBMIT_BLOCKED'
  | 'INQUIRY_SPAM'
  | 'INQUIRY_LIST'
  | 'INQUIRY_VIEW'
  | 'INQUIRY_UPDATE'
  | 'INQUIRY_DELETE'
  | 'NOTICE_CREATE'
  | 'NOTICE_UPDATE'
  | 'NOTICE_DELETE'
  | 'PORTFOLIO_CREATE'
  | 'PORTFOLIO_UPDATE'
  | 'PORTFOLIO_DELETE'
  | 'FILE_UPLOAD'
  | 'FILE_DELETE';

type AuditOptions = {
  outcome?: AuditOutcome;
  username?: string | null;
  status?: number;
  target?: string | number | null;
  detail?: Record<string, unknown>;
};

/** 보안·감사 로그 기록. 기록 실패가 본래 요청을 막지 않도록 오류는 콘솔에만 남김 */
export async function audit(req: Request, event: AuditEvent, opts: AuditOptions = {}): Promise<void> {
  const { ip, country, userAgent } = clientInfo(req);
  const username = opts.username !== undefined ? opts.username : typeof req.res?.locals.admin === 'string' ? req.res.locals.admin : null;
  try {
    await getPool().query(
      `INSERT INTO audit_logs (event, outcome, username, ip, country, method, path, status, target, detail, user_agent)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
      [
        event,
        opts.outcome ?? 'INFO',
        username ? username.slice(0, 100) : null,
        ip,
        country,
        req.method,
        loggedPath(req),
        opts.status ?? null,
        opts.target === undefined || opts.target === null ? null : String(opts.target).slice(0, 200),
        JSON.stringify(opts.detail ?? {}),
        userAgent,
      ],
    );
  } catch (err) {
    console.error(`[audit] ${event} 기록 실패`, err instanceof Error ? err.message : err);
  }
}

/** 보관 기간이 지난 보안·감사 로그 삭제 */
export async function pruneAuditLogs(): Promise<number> {
  const { rowCount } = await getPool().query('DELETE FROM audit_logs WHERE created_at < now() - make_interval(days => $1)', [config.auditLogKeepDays]);
  return rowCount ?? 0;
}
