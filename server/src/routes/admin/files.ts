import { rm } from 'node:fs/promises';
import path from 'node:path';
import { Router, type RequestHandler } from 'express';
import { fileTypeFromFile } from 'file-type';
import multer from 'multer';
import { z } from 'zod';
import { config } from '../../config.js';
import { getPool } from '../../db.js';
import { audit } from '../../logging.js';
import { moveIntoStorage, newStoredPath, removeFromStorage, sha256OfFile, uploadTempDir, type FileKind } from '../../storage.js';
import { fileUrl, notFound } from './util.js';

/** 파일 목록·업로드·삭제 */
export const adminFilesRouter = Router();

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_FILES_PER_UPLOAD = 10;

/**
 * 업로드 허용 형식. 확장자가 아니라 파일 내용(시그니처)으로 판별.
 * SVG는 스크립트를 담을 수 있어 업로드 금지
 */
const ALLOWED: Record<string, { ext: string; kind: FileKind }> = {
  'image/jpeg': { ext: '.jpg', kind: 'image' },
  'image/png': { ext: '.png', kind: 'image' },
  'image/webp': { ext: '.webp', kind: 'image' },
  'image/gif': { ext: '.gif', kind: 'image' },
  'application/pdf': { ext: '.pdf', kind: 'document' },
};

const SELECT_FILES = `
  SELECT f.id, f.original_name AS name, f.mime_type AS mime, f.size_bytes AS size, f.kind, f.created_at AS "createdAt",
         (SELECT count(*) FROM notice_attachments a JOIN notices n ON n.id = a.notice_id
           WHERE a.file_id = f.id AND n.deleted_at IS NULL)
       + (SELECT count(*) FROM portfolio_items p
           WHERE (p.image_file_id = f.id OR p.logo_file_id = f.id) AND p.deleted_at IS NULL) AS "usedBy"
    FROM files f`;

type FileDto = { id: string; usedBy: number };
const withUrl = <T extends { id: string }>(r: T) => ({ ...r, url: fileUrl(r.id) });

const listQuery = z.object({
  kind: z.enum(['image', 'document']).optional().catch(undefined),
});

adminFilesRouter.get('/files', async (req, res) => {
  const { kind } = listQuery.parse(req.query);
  const { rows } = await getPool().query<FileDto>(`${SELECT_FILES} WHERE ($1::text IS NULL OR f.kind = $1) ORDER BY f.created_at DESC`, [kind ?? null]);
  res.json({ files: rows.map(withUrl) });
});

const upload = multer({
  dest: uploadTempDir(),
  limits: { fileSize: config.uploadMaxBytes, files: MAX_FILES_PER_UPLOAD, fields: 5 },
  // 한글 파일명이 깨지지 않도록
  defParamCharset: 'utf8',
});

/** multer 오류(용량 초과 등)를 400 응답으로 */
const receiveFiles: RequestHandler = (req, res, next) => {
  upload.array('files', MAX_FILES_PER_UPLOAD)(req, res, (err: unknown) => {
    if (err instanceof multer.MulterError) {
      const error = err.code === 'LIMIT_FILE_SIZE' ? 'FILE_TOO_LARGE' : err.code === 'LIMIT_FILE_COUNT' || err.code === 'LIMIT_UNEXPECTED_FILE' ? 'TOO_MANY_FILES' : 'UPLOAD_ERROR';
      res.status(400).json({ error, maxMb: config.uploadMaxBytes / 1024 / 1024, maxFiles: MAX_FILES_PER_UPLOAD });
      return;
    }
    next(err);
  });
};

/** 화면에 보일 원래 파일명 정리 (경로·제어문자 제거, 길이 제한) */
function cleanName(name: string, ext: string): string {
  const base = path.basename(name).replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 200);
  return base || `file${ext}`;
}

/** 여러 파일 업로드 (form-data 필드명 files). 같은 내용의 파일이 이미 있으면 기존 파일을 돌려줌 */
adminFilesRouter.post('/files', receiveFiles, async (req, res) => {
  const incoming = (req.files as Express.Multer.File[] | undefined) ?? [];
  if (incoming.length === 0) return void res.status(400).json({ error: 'NO_FILE' });

  const pool = getPool();
  const accepted: string[] = [];
  const rejected: { name: string; reason: 'UNSUPPORTED_TYPE' }[] = [];

  try {
    for (const file of incoming) {
      const detected = await fileTypeFromFile(file.path);
      const allowed = detected ? ALLOWED[detected.mime] : undefined;
      if (!detected || !allowed) {
        rejected.push({ name: cleanName(file.originalname, ''), reason: 'UNSUPPORTED_TYPE' });
        continue;
      }

      const sha256 = await sha256OfFile(file.path);
      const existing = await pool.query<{ id: string }>('SELECT id FROM files WHERE sha256 = $1 ORDER BY created_at LIMIT 1', [sha256]);
      if (existing.rows[0]) {
        accepted.push(existing.rows[0].id);
        continue;
      }

      const storedPath = newStoredPath(allowed.ext);
      await moveIntoStorage(file.path, storedPath);
      try {
        const { rows } = await pool.query<{ id: string }>(
          `INSERT INTO files (original_name, stored_path, mime_type, size_bytes, kind, sha256)
           VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
          [cleanName(file.originalname, allowed.ext), storedPath, detected.mime, file.size, allowed.kind, sha256],
        );
        accepted.push(rows[0].id);
      } catch (err) {
        await removeFromStorage(storedPath);
        throw err;
      }
    }
  } finally {
    // 이동되지 않은 임시 파일 정리 (이미 이동된 파일은 경로에 없으므로 무시됨)
    await Promise.all(incoming.map((f) => rm(f.path, { force: true })));
  }

  await audit(req, 'FILE_UPLOAD', {
    outcome: rejected.length ? 'WARN' : 'INFO',
    detail: { accepted: accepted.length, rejected: rejected.map((r) => r.name).slice(0, 10) },
  });
  if (accepted.length === 0) return void res.status(400).json({ error: 'UNSUPPORTED_TYPE', rejected });
  const { rows } = await pool.query<FileDto>(`${SELECT_FILES} WHERE f.id = ANY($1::uuid[])`, [accepted]);
  // 올린 순서대로
  const byId = new Map(rows.map((r) => [r.id, withUrl(r)]));
  res.status(201).json({ files: [...new Set(accepted)].map((id) => byId.get(id)).filter(Boolean), rejected });
});

/** 파일 삭제. 공지·제작 사례에서 쓰는 중이면 거부 */
adminFilesRouter.delete('/files/:id', async (req, res) => {
  if (!UUID_RE.test(req.params.id)) return void notFound(res);
  const pool = getPool();
  const { rows } = await pool.query<FileDto>(`${SELECT_FILES} WHERE f.id = $1`, [req.params.id]);
  if (!rows[0]) return void notFound(res);
  if (rows[0].usedBy > 0) return void res.status(409).json({ error: 'FILE_IN_USE', usedBy: rows[0].usedBy });

  const deleted = await pool.query<{ stored_path: string; original_name: string }>(
    'DELETE FROM files WHERE id = $1 RETURNING stored_path, original_name',
    [req.params.id],
  );
  if (deleted.rows[0]) {
    await removeFromStorage(deleted.rows[0].stored_path);
    await audit(req, 'FILE_DELETE', { outcome: 'WARN', target: req.params.id, detail: { name: deleted.rows[0].original_name } });
  }
  res.json({ ok: true });
});
