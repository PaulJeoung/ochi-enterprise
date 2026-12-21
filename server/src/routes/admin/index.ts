import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { createSession, csrfGuard, destroySession, requireAdmin, verifyCredentials } from '../../auth.js';
import { config } from '../../config.js';
import { getPool } from '../../db.js';
import { audit } from '../../logging.js';
import { adminAuditRouter } from './audit.js';
import { adminFilesRouter } from './files.js';
import { adminInquiriesRouter } from './inquiries.js';
import { adminNoticesRouter } from './notices.js';
import { adminPortfolioRouter } from './portfolio.js';

/** /api/admin 아래 관리자 API. 로그인 외에는 모두 세션 필요 */
export const adminRouter = Router();

adminRouter.use((_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});
adminRouter.use(csrfGuard);

// 같은 IP에서 15분에 로그인 실패 10회까지
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler: async (req, res, _next, options) => {
    await audit(req, 'LOGIN_BLOCKED', { outcome: 'BLOCK', status: options.statusCode, username: attemptedUsername(req.body) });
    res.status(options.statusCode).json({ error: 'TOO_MANY_REQUESTS' });
  },
});

const loginSchema = z.object({
  username: z.string().max(100),
  password: z.string().max(200),
});

/** 로그 기록용: 로그인 시 입력한 아이디 (비밀번호는 기록하지 않음) */
function attemptedUsername(body: unknown): string | null {
  const v = (body as { username?: unknown } | undefined)?.username;
  return typeof v === 'string' ? v.trim().slice(0, 100) : null;
}

adminRouter.post('/login', loginLimiter, async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success || !(await verifyCredentials(parsed.data.username, parsed.data.password))) {
    await audit(req, 'LOGIN_FAILED', { outcome: 'WARN', status: 401, username: attemptedUsername(req.body) });
    res.status(401).json({ error: 'INVALID_CREDENTIALS' });
    return;
  }
  await createSession(req, res);
  await audit(req, 'LOGIN_SUCCESS', { username: parsed.data.username, status: 200 });
  res.json({ username: parsed.data.username });
});

adminRouter.post('/logout', async (req, res) => {
  await destroySession(req, res);
  await audit(req, 'LOGOUT', { status: 200 });
  res.json({ ok: true });
});

adminRouter.use(requireAdmin);

adminRouter.get('/me', (_req, res) => {
  res.json({ username: res.locals.admin });
});

/** 대시보드 요약 */
adminRouter.get('/dashboard', async (_req, res) => {
  const pool = getPool();
  const years = config.inquiryRetentionYears;
  const [summary, monthly, divisions, recent, security, suspiciousIps, recentLogins] = await Promise.all([
    pool.query(
      `SELECT
         (SELECT count(*) FROM inquiries)                                                        AS "inquiryTotal",
         (SELECT count(*) FROM inquiries WHERE status = 'NEW')                                   AS "inquiryNew",
         (SELECT count(*) FROM inquiries WHERE created_at >= date_trunc('month', now()))         AS "inquiryThisMonth",
         (SELECT count(*) FROM inquiries
           WHERE created_at < now() - make_interval(years => $1) + interval '90 days')           AS "purgeSoon",
         (SELECT count(*) FROM notices WHERE deleted_at IS NULL AND visible)                     AS "noticeCount",
         (SELECT count(*) FROM notices WHERE deleted_at IS NULL AND visible AND popup_enabled
             AND current_date BETWEEN popup_start AND popup_end)                                 AS "activePopups",
         (SELECT count(*) FROM portfolio_items WHERE deleted_at IS NULL AND visible)             AS "portfolioCount",
         (SELECT count(*) FROM files)                                                            AS "fileCount",
         (SELECT COALESCE(sum(size_bytes), 0)::bigint FROM files)                                AS "fileBytes"`,
      [years],
    ),
    pool.query(
      `SELECT to_char(m, 'YYYY-MM') AS month, count(i.id) AS count
         FROM generate_series(date_trunc('month', now()) - interval '5 months', date_trunc('month', now()), interval '1 month') AS m
         LEFT JOIN inquiries i ON i.created_at >= m AND i.created_at < m + interval '1 month'
        GROUP BY m ORDER BY m`,
    ),
    pool.query(`SELECT division, count(*) AS count FROM inquiries GROUP BY division`),
    pool.query(
      `SELECT id, division, company, name, status, created_at AS "createdAt"
         FROM inquiries ORDER BY created_at DESC LIMIT 6`,
    ),
    // 보안: 최근 24시간
    pool.query(
      `SELECT
         count(*) FILTER (WHERE event = 'LOGIN_FAILED')      AS "loginFailed24h",
         count(*) FILTER (WHERE outcome = 'BLOCK')           AS "blocked24h",
         count(*) FILTER (WHERE outcome IN ('WARN', 'BLOCK')) AS "warnings24h"
         FROM audit_logs WHERE created_at > now() - interval '24 hours'`,
    ),
    pool.query(
      `SELECT ip, max(country) AS country, count(*) AS count, max(created_at) AS "lastAt"
         FROM audit_logs
        WHERE created_at > now() - interval '24 hours' AND outcome IN ('WARN', 'BLOCK') AND ip IS NOT NULL
        GROUP BY ip ORDER BY count DESC LIMIT 5`,
    ),
    pool.query(
      `SELECT created_at AS "createdAt", ip, country
         FROM audit_logs WHERE event = 'LOGIN_SUCCESS' ORDER BY created_at DESC LIMIT 3`,
    ),
  ]);
  res.json({
    ...summary.rows[0],
    retentionYears: years,
    monthly: monthly.rows,
    divisions: divisions.rows,
    recent: recent.rows,
    security: { ...security.rows[0], suspiciousIps: suspiciousIps.rows, recentLogins: recentLogins.rows },
  });
});

adminRouter.use(adminInquiriesRouter);
adminRouter.use(adminNoticesRouter);
adminRouter.use(adminPortfolioRouter);
adminRouter.use(adminFilesRouter);
adminRouter.use(adminAuditRouter);
