import { Router } from 'express';
import { z } from 'zod';
import { config } from '../../config.js';
import { getPool } from '../../db.js';

/** 보안·감사 로그 조회 */
export const adminAuditRouter = Router();

const PAGE_SIZE = 50;

const listQuery = z.object({
  event: z.string().regex(/^[A-Z_]{2,40}$/).optional().catch(undefined),
  outcome: z.enum(['INFO', 'WARN', 'BLOCK']).optional().catch(undefined),
  /** 'SECURITY' = 로그인·차단 관련, 'ADMIN' = 관리자 작업 */
  group: z.enum(['SECURITY', 'ADMIN']).optional().catch(undefined),
  ip: z.string().trim().max(64).optional().catch(undefined),
  from: z.iso.date().optional().catch(undefined),
  to: z.iso.date().optional().catch(undefined),
  page: z.coerce.number().int().min(1).max(10000).catch(1),
});

const SECURITY_EVENTS = ['LOGIN_SUCCESS', 'LOGIN_FAILED', 'LOGIN_BLOCKED', 'LOGOUT', 'SESSION_INVALID', 'ADMIN_NO_SESSION', 'CSRF_BLOCKED', 'INQUIRY_SUBMIT_BLOCKED', 'INQUIRY_SPAM'];

adminAuditRouter.get('/audit-logs', async (req, res) => {
  const { event, outcome, group, ip, from, to, page } = listQuery.parse(req.query);
  const where: string[] = [];
  const params: unknown[] = [];
  if (event) where.push(`event = $${params.push(event)}`);
  if (outcome) where.push(`outcome = $${params.push(outcome)}`);
  if (group === 'SECURITY') where.push(`event = ANY($${params.push(SECURITY_EVENTS)}::text[])`);
  if (group === 'ADMIN') where.push(`NOT (event = ANY($${params.push(SECURITY_EVENTS)}::text[]))`);
  if (ip) where.push(`ip = $${params.push(ip)}`);
  // 날짜는 한국시간 기준
  if (from) where.push(`created_at >= ($${params.push(from)}::date)::timestamp AT TIME ZONE 'Asia/Seoul'`);
  if (to) where.push(`created_at < ($${params.push(to)}::date + 1)::timestamp AT TIME ZONE 'Asia/Seoul'`);
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

  const pool = getPool();
  const [list, total] = await Promise.all([
    pool.query(
      `SELECT id, created_at AS "createdAt", event, outcome, username, ip, country, method, path, status, target, detail, user_agent AS "userAgent"
         FROM audit_logs ${whereSql}
        ORDER BY created_at DESC, id DESC
        LIMIT ${PAGE_SIZE} OFFSET ${(page - 1) * PAGE_SIZE}`,
      params,
    ),
    pool.query<{ n: number }>(`SELECT count(*) AS n FROM audit_logs ${whereSql}`, params),
  ]);
  res.json({ items: list.rows, total: total.rows[0].n, page, pageSize: PAGE_SIZE, keepDays: config.auditLogKeepDays });
});
