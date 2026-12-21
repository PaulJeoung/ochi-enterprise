import { Router } from 'express';
import { z } from 'zod';
import { getPool } from '../../db.js';
import { fileUrl } from './util.js';

/** 파일 목록 (업로드·삭제는 4단계) */
export const adminFilesRouter = Router();

const listQuery = z.object({
  kind: z.enum(['image', 'document']).optional().catch(undefined),
});

adminFilesRouter.get('/files', async (req, res) => {
  const { kind } = listQuery.parse(req.query);
  const { rows } = await getPool().query<{ id: string }>(
    `SELECT f.id, f.original_name AS name, f.mime_type AS mime, f.size_bytes AS size, f.kind, f.created_at AS "createdAt",
            (SELECT count(*) FROM notice_attachments a JOIN notices n ON n.id = a.notice_id
              WHERE a.file_id = f.id AND n.deleted_at IS NULL)
          + (SELECT count(*) FROM portfolio_items p
              WHERE (p.image_file_id = f.id OR p.logo_file_id = f.id) AND p.deleted_at IS NULL) AS "usedBy"
       FROM files f
      WHERE ($1::text IS NULL OR f.kind = $1)
      ORDER BY f.created_at DESC`,
    [kind ?? null],
  );
  res.json({ files: rows.map((r) => ({ ...r, url: fileUrl(r.id) })) });
});
