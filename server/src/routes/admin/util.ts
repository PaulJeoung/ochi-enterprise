import type { Response } from 'express';
import type { z } from 'zod';
import { getPool } from '../../db.js';

/** 요청 본문 검사. 실패하면 400 응답 후 null */
export function parseInput<S extends z.ZodType>(schema: S, input: unknown, res: Response): z.output<S> | null {
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    res.status(400).json({
      error: 'INVALID_INPUT',
      issues: parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
    });
    return null;
  }
  return parsed.data;
}

export const notFound = (res: Response) => res.status(404).json({ error: 'NOT_FOUND' });

/** ILIKE 검색어의 %, _ , \ 를 일반 문자로 */
export const escapeLike = (q: string) => q.replace(/[\\%_]/g, '\\$&');

export const fileUrl = (id: string) => `/api/files/${id}`;

/** 주어진 파일 id가 모두 존재하는지 */
export async function filesExist(ids: string[]): Promise<boolean> {
  const unique = [...new Set(ids)];
  if (unique.length === 0) return true;
  const { rows } = await getPool().query<{ n: number }>('SELECT count(*) AS n FROM files WHERE id = ANY($1::uuid[])', [unique]);
  return rows[0].n === unique.length;
}

/** 내부 경로(/notice/...) 또는 http(s) 주소만 허용 */
export const isSafeLink = (url: string) => /^\/(?!\/)/.test(url) || /^https?:\/\/[^\s]+$/i.test(url);
