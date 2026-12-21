import { Router } from 'express';
import { z } from 'zod';
import { config } from '../../config.js';
import { getPool } from '../../db.js';
import { audit } from '../../logging.js';
import { escapeLike, notFound, parseInput } from './util.js';

export const adminInquiriesRouter = Router();

const STATUSES = ['NEW', 'CHECKED', 'ANSWERED', 'HOLD'] as const;
const DIVISIONS = ['MATERIAL', 'SOURCING', 'IT'] as const;
const PAGE_SIZE = 20;

const listQuery = z.object({
  status: z.enum(STATUSES).optional().catch(undefined),
  division: z.enum(DIVISIONS).optional().catch(undefined),
  q: z.string().trim().max(100).optional().catch(undefined),
  page: z.coerce.number().int().min(1).max(10000).catch(1),
});

/** 문의 목록 (필터·검색·페이지) */
adminInquiriesRouter.get('/inquiries', async (req, res) => {
  const { status, division, q, page } = listQuery.parse(req.query);
  const where: string[] = [];
  const params: unknown[] = [];
  if (status) where.push(`status = $${params.push(status)}`);
  if (division) where.push(`division = $${params.push(division)}`);
  if (q) {
    const n = params.push(`%${escapeLike(q)}%`);
    where.push(`(name ILIKE $${n} OR company ILIKE $${n} OR email ILIKE $${n} OR phone ILIKE $${n} OR content ILIKE $${n})`);
  }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const pool = getPool();
  const [list, total, counts] = await Promise.all([
    pool.query(
      `SELECT id, division, company, name, email, phone, status, email_sent AS "emailSent",
              left(content, 80) AS preview, created_at AS "createdAt"
         FROM inquiries ${whereSql}
        ORDER BY created_at DESC
        LIMIT ${PAGE_SIZE} OFFSET ${(page - 1) * PAGE_SIZE}`,
      params,
    ),
    pool.query<{ n: number }>(`SELECT count(*) AS n FROM inquiries ${whereSql}`, params),
    pool.query(`SELECT status, count(*) AS count FROM inquiries GROUP BY status`),
  ]);
  // 개인정보 조회 기록 (검색어 자체는 개인정보일 수 있어 사용 여부만)
  await audit(req, 'INQUIRY_LIST', { detail: { status: status ?? null, division: division ?? null, search: Boolean(q), page, count: list.rows.length } });
  res.json({
    items: list.rows,
    total: total.rows[0].n,
    page,
    pageSize: PAGE_SIZE,
    statusCounts: Object.fromEntries(counts.rows.map((r) => [r.status, r.count])),
  });
});

/** 새 문의 수 (사이드바 배지) */
adminInquiriesRouter.get('/inquiries/new-count', async (_req, res) => {
  const { rows } = await getPool().query<{ n: number }>(`SELECT count(*) AS n FROM inquiries WHERE status = 'NEW'`);
  res.json({ count: rows[0].n });
});

const idParam = z.coerce.number().int().positive();

adminInquiriesRouter.get('/inquiries/:id', async (req, res) => {
  const id = idParam.safeParse(req.params.id);
  if (!id.success) return void notFound(res);
  const { rows } = await getPool().query(
    `SELECT id, division, company, name, email, phone, details, content, status, memo,
            email_sent AS "emailSent", client_ip AS "clientIp", user_agent AS "userAgent",
            created_at AS "createdAt", updated_at AS "updatedAt",
            created_at + make_interval(years => $2) AS "purgeAt"
       FROM inquiries WHERE id = $1`,
    [id.data, config.inquiryRetentionYears],
  );
  if (!rows[0]) return void notFound(res);
  await audit(req, 'INQUIRY_VIEW', { target: id.data });
  res.json(rows[0]);
});

const patchSchema = z
  .object({
    status: z.enum(STATUSES).optional(),
    memo: z.string().max(5000).optional(),
  })
  .refine((v) => v.status !== undefined || v.memo !== undefined);

/** 처리 상태·내부 메모 변경 */
adminInquiriesRouter.patch('/inquiries/:id', async (req, res) => {
  const id = idParam.safeParse(req.params.id);
  if (!id.success) return void notFound(res);
  const body = parseInput(patchSchema, req.body, res);
  if (!body) return;
  const { rowCount } = await getPool().query(
    `UPDATE inquiries
        SET status = COALESCE($2, status), memo = COALESCE($3, memo), updated_at = now()
      WHERE id = $1`,
    [id.data, body.status ?? null, body.memo ?? null],
  );
  if (!rowCount) return void notFound(res);
  await audit(req, 'INQUIRY_UPDATE', { target: id.data, detail: { status: body.status ?? null, memoChanged: body.memo !== undefined } });
  res.json({ ok: true });
});

/** 문의 삭제 (개인정보이므로 바로 삭제) */
adminInquiriesRouter.delete('/inquiries/:id', async (req, res) => {
  const id = idParam.safeParse(req.params.id);
  if (!id.success) return void notFound(res);
  const { rowCount } = await getPool().query('DELETE FROM inquiries WHERE id = $1', [id.data]);
  if (!rowCount) return void notFound(res);
  await audit(req, 'INQUIRY_DELETE', { outcome: 'WARN', target: id.data });
  res.json({ ok: true });
});
