import { createHash, randomUUID } from 'node:crypto';
import { copyFile, mkdir, readFile, rename, rm } from 'node:fs/promises';
import path from 'node:path';
import { config } from './config.js';

export type FileKind = 'image' | 'document';

/** 확장자 → MIME (업로드 허용 목록과 별개로, 이관용 신뢰 파일 판별에 사용) */
export const MIME_BY_EXT: Record<string, { mime: string; kind: FileKind }> = {
  '.jpg': { mime: 'image/jpeg', kind: 'image' },
  '.jpeg': { mime: 'image/jpeg', kind: 'image' },
  '.png': { mime: 'image/png', kind: 'image' },
  '.webp': { mime: 'image/webp', kind: 'image' },
  '.gif': { mime: 'image/gif', kind: 'image' },
  '.svg': { mime: 'image/svg+xml', kind: 'image' },
  '.pdf': { mime: 'application/pdf', kind: 'document' },
};

export async function sha256OfFile(absPath: string): Promise<string> {
  return createHash('sha256').update(await readFile(absPath)).digest('hex');
}

/** 새 저장 경로 (UPLOAD_DIR 기준 상대 경로): YYYY/MM/<uuid>.<ext> */
export function newStoredPath(ext: string, now = new Date()): string {
  const yyyy = String(now.getFullYear());
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  return path.posix.join(yyyy, mm, `${randomUUID()}${ext.toLowerCase()}`);
}

export function absoluteStoredPath(storedPath: string): string {
  const abs = path.resolve(config.uploadDir, storedPath);
  // 경로 조작(../) 방지
  if (!abs.startsWith(path.resolve(config.uploadDir) + path.sep)) {
    throw new Error(`잘못된 저장 경로: ${storedPath}`);
  }
  return abs;
}

export async function copyIntoStorage(sourceAbs: string, storedPath: string): Promise<void> {
  const dest = absoluteStoredPath(storedPath);
  await mkdir(path.dirname(dest), { recursive: true });
  await copyFile(sourceAbs, dest);
}

/** 업로드 임시 파일을 저장 위치로 이동 (같은 드라이브 안이라 복사 없이 이동) */
export async function moveIntoStorage(tempAbs: string, storedPath: string): Promise<void> {
  const dest = absoluteStoredPath(storedPath);
  await mkdir(path.dirname(dest), { recursive: true });
  await rename(tempAbs, dest);
}

/** 업로드 중간 파일 위치 (UPLOAD_DIR/.tmp) */
export const uploadTempDir = () => path.join(config.uploadDir, '.tmp');

export async function removeFromStorage(storedPath: string): Promise<void> {
  await rm(absoluteStoredPath(storedPath), { force: true });
}
