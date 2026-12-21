import { Router } from 'express';
import { z } from 'zod';
import { getPool } from '../../db.js';
import { audit } from '../../logging.js';
import { fileUrl, filesExist, notFound, parseInput } from './util.js';

export const adminPortfolioRouter = Router();

const CATEGORIES = ['APP', 'WEB', 'TOOL', 'PROJECT'] as const;
const LINK_TYPES = ['web', 'playstore', 'chrome', 'instagram', 'blog', 'youtube'] as const;
const ID_RE = /^[a-z0-9][a-z0-9-]{1,62}$/;

const itemSchema = z.object({
  category: z.enum(CATEGORIES),
  title: z.string().trim().min(1).max(200),
  subtitle: z.string().trim().max(200).default(''),
  period: z.string().trim().max(50).default(''),
  summary: z.string().trim().max(5000).default(''),
  features: z.array(z.string().trim().min(1).max(300)).max(30).default([]),
  tags: z.array(z.string().trim().min(1).max(40)).max(20).default([]),
  links: z
    .array(
      z.object({
        type: z.enum(LINK_TYPES),
        url: z.string().trim().regex(/^https?:\/\/\S+$/i, 'http(s) 주소만 쓸 수 있습니다').max(500),
        label: z.string().trim().max(50).optional(),
      }),
    )
    .max(10)
    .default([]),
  imageFileId: z.uuid().nullable().default(null),
  logoFileId: z.uuid().nullable().default(null),
  visible: z.boolean().default(true),
  sortOrder: z.number().int().min(0).max(100000).default(0),
});
const createSchema = itemSchema.extend({
  id: z.string().trim().regex(ID_RE, 'id는 영문 소문자·숫자·하이픈(-)으로 2~63자'),
});
type ItemInput = z.output<typeof itemSchema>;

type Row = {
  id: string;
  category: string;
  title: string;
  subtitle: string;
  period: string;
  summary: string;
  features: string[];
  tags: string[];
  links: unknown[];
  image_file_id: string | null;
  logo_file_id: string | null;
  visible: boolean;
  sort_order: number;
  updated_at: Date;
};

const toDto = (r: Row) => ({
  id: r.id,
  category: r.category,
  title: r.title,
  subtitle: r.subtitle,
  period: r.period,
  summary: r.summary,
  features: r.features,
  tags: r.tags,
  links: r.links,
  imageFileId: r.image_file_id,
  logoFileId: r.logo_file_id,
  imageUrl: r.image_file_id ? fileUrl(r.image_file_id) : null,
  logoUrl: r.logo_file_id ? fileUrl(r.logo_file_id) : null,
  visible: r.visible,
  sortOrder: r.sort_order,
  updatedAt: r.updated_at,
});

adminPortfolioRouter.get('/portfolio', async (_req, res) => {
  const { rows } = await getPool().query<Row>('SELECT * FROM portfolio_items WHERE deleted_at IS NULL ORDER BY sort_order, created_at');
  res.json({ items: rows.map(toDto) });
});

adminPortfolioRouter.get('/portfolio/:id', async (req, res) => {
  const { rows } = await getPool().query<Row>('SELECT * FROM portfolio_items WHERE id = $1 AND deleted_at IS NULL', [req.params.id]);
  if (!rows[0]) return void notFound(res);
  res.json(toDto(rows[0]));
});

/** 공통 컬럼 값 ($2~$13) */
const columnValues = (d: ItemInput) => [
  d.category,
  d.title,
  d.subtitle,
  d.period,
  d.summary,
  d.features,
  d.tags,
  JSON.stringify(d.links.map((l) => (l.label ? l : { type: l.type, url: l.url }))),
  d.imageFileId,
  d.logoFileId,
  d.visible,
  d.sortOrder,
];

const fileIdsOf = (d: ItemInput) => [d.imageFileId, d.logoFileId].filter((v): v is string => Boolean(v));

/** 새 제작 사례. 같은 id가 삭제된 상태로 남아 있으면 그 자리에 새로 씀 */
adminPortfolioRouter.post('/portfolio', async (req, res) => {
  const d = parseInput(createSchema, req.body, res);
  if (!d) return;
  if (!(await filesExist(fileIdsOf(d)))) return void res.status(400).json({ error: 'FILE_NOT_FOUND' });
  const { rowCount } = await getPool().query(
    `INSERT INTO portfolio_items (id, category, title, subtitle, period, summary, features, tags, links,
                                  image_file_id, logo_file_id, visible, sort_order)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
     ON CONFLICT (id) DO UPDATE
        SET category = EXCLUDED.category, title = EXCLUDED.title, subtitle = EXCLUDED.subtitle, period = EXCLUDED.period,
            summary = EXCLUDED.summary, features = EXCLUDED.features, tags = EXCLUDED.tags, links = EXCLUDED.links,
            image_file_id = EXCLUDED.image_file_id, logo_file_id = EXCLUDED.logo_file_id, visible = EXCLUDED.visible,
            sort_order = EXCLUDED.sort_order, created_at = now(), updated_at = now(), deleted_at = NULL
      WHERE portfolio_items.deleted_at IS NOT NULL`,
    [d.id, ...columnValues(d)],
  );
  if (!rowCount) return void res.status(409).json({ error: 'DUPLICATE_ID' });
  await audit(req, 'PORTFOLIO_CREATE', { target: d.id, detail: { title: d.title, visible: d.visible } });
  res.status(201).json({ id: d.id });
});

adminPortfolioRouter.put('/portfolio/:id', async (req, res) => {
  const d = parseInput(itemSchema, req.body, res);
  if (!d) return;
  if (!(await filesExist(fileIdsOf(d)))) return void res.status(400).json({ error: 'FILE_NOT_FOUND' });
  const { rowCount } = await getPool().query(
    `UPDATE portfolio_items
        SET category = $2, title = $3, subtitle = $4, period = $5, summary = $6, features = $7, tags = $8, links = $9,
            image_file_id = $10, logo_file_id = $11, visible = $12, sort_order = $13, updated_at = now()
      WHERE id = $1 AND deleted_at IS NULL`,
    [req.params.id, ...columnValues(d)],
  );
  if (!rowCount) return void notFound(res);
  await audit(req, 'PORTFOLIO_UPDATE', { target: req.params.id, detail: { title: d.title, visible: d.visible } });
  res.json({ id: req.params.id });
});

/** 삭제 (복구 가능하도록 표시만) */
adminPortfolioRouter.delete('/portfolio/:id', async (req, res) => {
  const { rowCount } = await getPool().query(
    'UPDATE portfolio_items SET deleted_at = now(), updated_at = now() WHERE id = $1 AND deleted_at IS NULL',
    [req.params.id],
  );
  if (!rowCount) return void notFound(res);
  await audit(req, 'PORTFOLIO_DELETE', { outcome: 'WARN', target: req.params.id });
  res.json({ ok: true });
});
