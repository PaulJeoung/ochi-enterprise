/**
 * DB 스키마 마이그레이션: server/migrations/*.sql 을 파일명 순서대로 한 번씩 적용
 *   npm run db:migrate
 */
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { config, SERVER_ROOT } from '../config.js';
import { closePool, getPool, withTransaction } from '../db.js';

const MIGRATIONS_DIR = path.join(SERVER_ROOT, 'migrations');

async function main() {
  const pool = getPool();
  // 스키마 이름은 config에서 형식 검사를 마친 값
  await pool.query(`CREATE SCHEMA IF NOT EXISTS ${config.dbSchema}`);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version    text PRIMARY KEY,
      applied_at timestamptz NOT NULL DEFAULT now()
    )
  `);

  const { rows } = await pool.query<{ version: string }>('SELECT version FROM schema_migrations');
  const applied = new Set(rows.map((r) => r.version));
  const files = (await readdir(MIGRATIONS_DIR)).filter((f) => f.endsWith('.sql')).sort();
  const pending = files.filter((f) => !applied.has(f));

  if (pending.length === 0) {
    console.log('[migrate] 적용할 마이그레이션이 없습니다. (최신 상태)');
    return;
  }

  for (const file of pending) {
    const sql = await readFile(path.join(MIGRATIONS_DIR, file), 'utf8');
    await withTransaction(async (client) => {
      await client.query(sql);
      await client.query('INSERT INTO schema_migrations (version) VALUES ($1)', [file]);
    });
    console.log(`[migrate] 적용 완료: ${file}`);
  }
}

main()
  .catch((err) => {
    console.error('[migrate] 실패:', err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(closePool);
