/**
 * 기존 정적 데이터 이관: public/data/notices.json, portfolio.json, public/data/portfolio/* 이미지 → DB·업로드 폴더
 *   npm run db:import-json               이미 DB에 있는 id는 건너뜀 (관리자 화면에서 고친 내용 보호)
 *   npm run db:import-json -- --overwrite JSON 내용으로 덮어씀
 * 같은 이미지는 SHA-256으로 확인해 다시 복사하지 않으므로 여러 번 실행해도 안전합니다.
 */
import { existsSync } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import type pg from 'pg';
import { z } from 'zod';
import { REPO_ROOT } from '../config.js';
import { closePool, withTransaction } from '../db.js';
import { MIME_BY_EXT, copyIntoStorage, newStoredPath, removeFromStorage, sha256OfFile } from '../storage.js';

const overwrite = process.argv.includes('--overwrite');
const PUBLIC_DIR = path.join(REPO_ROOT, 'public');

const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'YYYY-MM-DD 형식이어야 합니다');

const NoticeSchema = z.object({
  id: z.string().min(1),
  category: z.enum(['NOTICE', 'MATERIAL', 'SOURCING', 'IT']),
  title: z.string().min(1),
  author: z.string().default('오치상사'),
  date: dateStr,
  content: z.string().default(''),
  visible: z.boolean().default(true),
  pinned: z.boolean().default(false),
  link: z.object({ url: z.string().min(1), label: z.string().min(1) }).optional(),
  popup: z
    .object({
      enabled: z.boolean(),
      start: dateStr,
      end: dateStr,
      priority: z.number().int().default(100),
      allowHideToday: z.boolean().default(true),
      allowHideForever: z.boolean().default(true),
    })
    .optional(),
});

const PortfolioSchema = z.object({
  id: z.string().min(1),
  category: z.enum(['APP', 'WEB', 'TOOL', 'PROJECT']),
  title: z.string().min(1),
  subtitle: z.string().default(''),
  period: z.string().default(''),
  summary: z.string().default(''),
  features: z.array(z.string()).default([]),
  tags: z.array(z.string()).default([]),
  links: z
    .array(z.object({ type: z.string(), url: z.string(), label: z.string().optional() }))
    .default([]),
  image: z.string().default(''),
  logo: z.string().default(''),
  visible: z.boolean().default(true),
});

async function readJson(file: string): Promise<unknown> {
  return JSON.parse(await readFile(path.join(PUBLIC_DIR, 'data', file), 'utf8'));
}

/** 잘못된 항목은 경고 후 건너뜀 */
function parseList<T>(label: string, list: unknown, schema: z.ZodType<T>): T[] {
  if (!Array.isArray(list)) throw new Error(`${label}: 배열이 아닙니다.`);
  return list.flatMap((raw, i) => {
    const r = schema.safeParse(raw);
    if (r.success) return [r.data];
    console.warn(`[import] ${label}[${i}] 건너뜀: ${r.error.issues.map((x) => `${x.path.join('.')} ${x.message}`).join(', ')}`);
    return [];
  });
}

/** 이번 실행에서 새로 복사한 파일 (실패 시 정리용) */
const copiedThisRun: string[] = [];

/** /data/portfolio/x.webp 같은 공개 경로의 이미지를 files 테이블에 등록하고 id 반환 */
async function importImage(client: pg.PoolClient, publicPath: string): Promise<string | null> {
  if (!publicPath) return null;
  const source = path.join(PUBLIC_DIR, publicPath.replace(/^\/+/, ''));
  if (!existsSync(source)) {
    console.warn(`[import] 이미지 없음, 건너뜀: ${publicPath}`);
    return null;
  }
  const ext = path.extname(source).toLowerCase();
  const type = MIME_BY_EXT[ext];
  if (!type) {
    console.warn(`[import] 지원하지 않는 형식, 건너뜀: ${publicPath}`);
    return null;
  }

  const sha256 = await sha256OfFile(source);
  const originalName = path.basename(source);
  const existing = await client.query<{ id: string }>('SELECT id FROM files WHERE sha256 = $1 AND original_name = $2 LIMIT 1', [
    sha256,
    originalName,
  ]);
  if (existing.rows[0]) return existing.rows[0].id;

  const storedPath = newStoredPath(ext);
  await copyIntoStorage(source, storedPath);
  copiedThisRun.push(storedPath);
  const { size } = await stat(source);
  const inserted = await client.query<{ id: string }>(
    `INSERT INTO files (original_name, stored_path, mime_type, size_bytes, kind, sha256)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
    [originalName, storedPath, type.mime, size, type.kind, sha256],
  );
  return inserted.rows[0].id;
}

async function main() {
  const noticesRaw = (await readJson('notices.json')) as { notices?: unknown };
  const portfolioRaw = (await readJson('portfolio.json')) as { items?: unknown };
  const notices = parseList('notices', noticesRaw.notices, NoticeSchema);
  const items = parseList('portfolio', portfolioRaw.items, PortfolioSchema);

  const conflict = (cols: string[]) =>
    overwrite ? `ON CONFLICT (id) DO UPDATE SET ${cols.map((c) => `${c} = EXCLUDED.${c}`).join(', ')}, updated_at = now(), deleted_at = NULL` : 'ON CONFLICT (id) DO NOTHING';

  const result = await withTransaction(async (client) => {
    let noticeCount = 0;
    for (const n of notices) {
      const cols = [
        'category', 'title', 'author', 'notice_date', 'content', 'visible', 'pinned', 'link_url', 'link_label',
        'popup_enabled', 'popup_start', 'popup_end', 'popup_priority', 'popup_allow_hide_today', 'popup_allow_hide_forever',
      ];
      const r = await client.query(
        `INSERT INTO notices (id, ${cols.join(', ')})
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
         ${conflict(cols)}`,
        [
          n.id, n.category, n.title, n.author, n.date, n.content, n.visible, n.pinned,
          n.link?.url ?? null, n.link?.label ?? null,
          n.popup?.enabled ?? false, n.popup?.start ?? null, n.popup?.end ?? null, n.popup?.priority ?? 100,
          n.popup?.allowHideToday ?? true, n.popup?.allowHideForever ?? true,
        ],
      );
      noticeCount += r.rowCount ?? 0;
    }

    let portfolioCount = 0;
    for (const [index, p] of items.entries()) {
      const imageId = await importImage(client, p.image);
      const logoId = await importImage(client, p.logo);
      const cols = [
        'category', 'title', 'subtitle', 'period', 'summary', 'features', 'tags', 'links',
        'image_file_id', 'logo_file_id', 'visible', 'sort_order',
      ];
      const r = await client.query(
        `INSERT INTO portfolio_items (id, ${cols.join(', ')})
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
         ${conflict(cols)}`,
        [
          p.id, p.category, p.title, p.subtitle, p.period, p.summary, p.features, p.tags, JSON.stringify(p.links),
          imageId, logoId, p.visible, (index + 1) * 10,
        ],
      );
      portfolioCount += r.rowCount ?? 0;
    }

    const totals = await client.query<{ notices: number; portfolio: number; files: number }>(
      `SELECT (SELECT count(*)::int FROM notices WHERE deleted_at IS NULL) AS notices,
              (SELECT count(*)::int FROM portfolio_items WHERE deleted_at IS NULL) AS portfolio,
              (SELECT count(*)::int FROM files) AS files`,
    );
    return { noticeCount, portfolioCount, totals: totals.rows[0] };
  });

  console.log(`[import] 모드: ${overwrite ? '덮어쓰기(--overwrite)' : '신규만 추가'}`);
  console.log(`[import] JSON 읽음 — 공지 ${notices.length}건, 제작 사례 ${items.length}건`);
  console.log(`[import] 반영 — 공지 ${result.noticeCount}건, 제작 사례 ${result.portfolioCount}건, 새 파일 ${copiedThisRun.length}개`);
  console.log(`[import] DB 현재 — 공지 ${result.totals.notices}건, 제작 사례 ${result.totals.portfolio}건, 파일 ${result.totals.files}개`);
}

main()
  .catch(async (err) => {
    // 트랜잭션이 롤백됐으므로 이번에 복사한 파일도 정리
    await Promise.all(copiedThisRun.map((p) => removeFromStorage(p).catch(() => undefined)));
    console.error('[import] 실패:', err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(closePool);
