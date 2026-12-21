import { Router } from 'express';
import type { PoolClient } from 'pg';
import { z } from 'zod';
import { getPool, withTransaction } from '../../db.js';
import { audit } from '../../logging.js';
import { fileUrl, filesExist, isSafeLink, notFound, parseInput } from './util.js';

export const adminNoticesRouter = Router();

const CATEGORIES = ['NOTICE', 'MATERIAL', 'SOURCING', 'IT'] as const;

const noticeSchema = z.object({
  category: z.enum(CATEGORIES),
  title: z.string().trim().min(1).max(200),
  author: z.string().trim().min(1).max(50).default('오치상사'),
  date: z.iso.date(),
  content: z.string().max(20000).default(''),
  visible: z.boolean().default(true),
  pinned: z.boolean().default(false),
  link: z
    .object({
      url: z.string().trim().min(1).max(500).refine(isSafeLink, '내부 경로(/...) 또는 http(s) 주소만 쓸 수 있습니다'),
      label: z.string().trim().min(1).max(50),
    })
    .nullable()
    .default(null),
  popup: z
    .object({
      enabled: z.boolean(),
      start: z.iso.date(),
      end: z.iso.date(),
      priority: z.number().int().min(0).max(999),
      allowHideToday: z.boolean(),
      allowHideForever: z.boolean(),
    })
    .refine((p) => p.start <= p.end, '팝업 종료일이 시작일보다 빠릅니다')
    .nullable()
    .default(null),
  /** 첨부 파일 id (표시 순서대로) */
  attachmentIds: z.array(z.uuid()).max(30).default([]),
});
type NoticeInput = z.output<typeof noticeSchema>;

type Row = {
  id: string;
  category: string;
  title: string;
  author: string;
  notice_date: string;
  content: string;
  visible: boolean;
  pinned: boolean;
  link_url: string | null;
  link_label: string | null;
  popup_enabled: boolean;
  popup_start: string | null;
  popup_end: string | null;
  popup_priority: number;
  popup_allow_hide_today: boolean;
  popup_allow_hide_forever: boolean;
  updated_at: Date;
  attachments: { id: string; name: string; mime: string; size: number; kind: string }[];
};

const SELECT = `
  SELECT n.*,
         COALESCE(
           json_agg(json_build_object('id', f.id, 'name', f.original_name, 'mime', f.mime_type, 'size', f.size_bytes, 'kind', f.kind)
                    ORDER BY a.sort_order, f.created_at) FILTER (WHERE f.id IS NOT NULL),
           '[]'
         ) AS attachments
    FROM notices n
    LEFT JOIN notice_attachments a ON a.notice_id = n.id
    LEFT JOIN files f ON f.id = a.file_id
   WHERE n.deleted_at IS NULL`;

const toDto = (r: Row) => ({
  id: r.id,
  category: r.category,
  title: r.title,
  author: r.author,
  date: r.notice_date,
  content: r.content,
  visible: r.visible,
  pinned: r.pinned,
  link: r.link_url ? { url: r.link_url, label: r.link_label ?? '' } : null,
  popup:
    r.popup_start && r.popup_end
      ? {
          enabled: r.popup_enabled,
          start: r.popup_start,
          end: r.popup_end,
          priority: r.popup_priority,
          allowHideToday: r.popup_allow_hide_today,
          allowHideForever: r.popup_allow_hide_forever,
        }
      : null,
  attachments: r.attachments.map((f) => ({ ...f, url: fileUrl(f.id) })),
  updatedAt: r.updated_at,
});

adminNoticesRouter.get('/notices', async (_req, res) => {
  const { rows } = await getPool().query<Row>(`${SELECT} GROUP BY n.id ORDER BY n.pinned DESC, n.notice_date DESC, n.id DESC`);
  res.json({ notices: rows.map(toDto) });
});

adminNoticesRouter.get('/notices/:id', async (req, res) => {
  const { rows } = await getPool().query<Row>(`${SELECT} AND n.id = $1 GROUP BY n.id`, [req.params.id]);
  if (!rows[0]) return void notFound(res);
  res.json(toDto(rows[0]));
});

/** 공통 컬럼 값 ($2~$15) */
const columnValues = (d: NoticeInput) => [
  d.category,
  d.title,
  d.author,
  d.date,
  d.content,
  d.visible,
  d.pinned,
  d.link?.url ?? null,
  d.link?.label ?? null,
  d.popup?.enabled ?? false,
  d.popup?.start ?? null,
  d.popup?.end ?? null,
  d.popup?.priority ?? 100,
  d.popup?.allowHideToday ?? true,
  d.popup?.allowHideForever ?? true,
];

async function replaceAttachments(client: PoolClient,noticeId: string, fileIds: string[]) {
  await client.query('DELETE FROM notice_attachments WHERE notice_id = $1', [noticeId]);
  const unique = [...new Set(fileIds)];
  for (const [i, fileId] of unique.entries()) {
    await client.query('INSERT INTO notice_attachments (notice_id, file_id, sort_order) VALUES ($1, $2, $3)', [noticeId, fileId, i]);
  }
}

/** 새 공지. id는 공지 날짜의 연도 기준 YYYY-NNN 자동 부여 */
adminNoticesRouter.post('/notices', async (req, res) => {
  const d = parseInput(noticeSchema, req.body, res);
  if (!d) return;
  if (!(await filesExist(d.attachmentIds))) return void res.status(400).json({ error: 'FILE_NOT_FOUND' });

  const id = await withTransaction(async (client) => {
    // 동시에 두 건이 만들어지는 경우를 막기 위해 트랜잭션 잠금
    await client.query(`SELECT pg_advisory_xact_lock(hashtext('notices_id'))`);
    const year = d.date.slice(0, 4);
    const { rows } = await client.query<{ max: number | null }>(
      `SELECT max(substring(id FROM '^\\d{4}-(\\d+)$')::int) AS max FROM notices WHERE id LIKE $1`,
      [`${year}-%`],
    );
    const newId = `${year}-${String((rows[0].max ?? 0) + 1).padStart(3, '0')}`;
    await client.query(
      `INSERT INTO notices (id, category, title, author, notice_date, content, visible, pinned, link_url, link_label,
                            popup_enabled, popup_start, popup_end, popup_priority, popup_allow_hide_today, popup_allow_hide_forever)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)`,
      [newId, ...columnValues(d)],
    );
    await replaceAttachments(client, newId, d.attachmentIds);
    return newId;
  });
  await audit(req, 'NOTICE_CREATE', { target: id, detail: { title: d.title, visible: d.visible, popup: d.popup?.enabled ?? false } });
  res.status(201).json({ id });
});

adminNoticesRouter.put('/notices/:id', async (req, res) => {
  const d = parseInput(noticeSchema, req.body, res);
  if (!d) return;
  if (!(await filesExist(d.attachmentIds))) return void res.status(400).json({ error: 'FILE_NOT_FOUND' });

  const found = await withTransaction(async (client) => {
    const { rowCount } = await client.query(
      `UPDATE notices
          SET category = $2, title = $3, author = $4, notice_date = $5, content = $6, visible = $7, pinned = $8,
              link_url = $9, link_label = $10, popup_enabled = $11, popup_start = $12, popup_end = $13,
              popup_priority = $14, popup_allow_hide_today = $15, popup_allow_hide_forever = $16, updated_at = now()
        WHERE id = $1 AND deleted_at IS NULL`,
      [req.params.id, ...columnValues(d)],
    );
    if (!rowCount) return false;
    await replaceAttachments(client, req.params.id, d.attachmentIds);
    return true;
  });
  if (!found) return void notFound(res);
  await audit(req, 'NOTICE_UPDATE', { target: req.params.id, detail: { title: d.title, visible: d.visible, popup: d.popup?.enabled ?? false } });
  res.json({ id: req.params.id });
});

/** 삭제 (복구 가능하도록 표시만) */
adminNoticesRouter.delete('/notices/:id', async (req, res) => {
  const { rowCount } = await getPool().query(
    'UPDATE notices SET deleted_at = now(), updated_at = now() WHERE id = $1 AND deleted_at IS NULL',
    [req.params.id],
  );
  if (!rowCount) return void notFound(res);
  await audit(req, 'NOTICE_DELETE', { outcome: 'WARN', target: req.params.id });
  res.json({ ok: true });
});
