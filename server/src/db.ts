import pg from 'pg';
import { config } from './config.js';

// DATE 컬럼은 'YYYY-MM-DD' 문자열 그대로 사용 (Date 변환 시 시간대 밀림 방지)
pg.types.setTypeParser(pg.types.builtins.DATE, (v) => v);
// BIGINT(파일 크기 등)는 안전 범위 안이므로 number로
pg.types.setTypeParser(pg.types.builtins.INT8, (v) => Number(v));

let pool: pg.Pool | null = null;

export function getPool(): pg.Pool {
  if (!pool) {
    // 모든 연결의 기본 스키마를 DB_SCHEMA로 지정 (SQL에서는 스키마 이름 없이 테이블명만 사용)
    pool = new pg.Pool({ connectionString: config.databaseUrl(), max: 10, options: `-c search_path=${config.dbSchema}` });
    pool.on('error', (err) => console.error('[db] 유휴 연결 오류', err));
  }
  return pool;
}

/** 트랜잭션 안에서 실행. 오류 시 롤백 */
export async function withTransaction<T>(fn: (client: pg.PoolClient) => Promise<T>): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function closePool(): Promise<void> {
  if (pool) {
    await pool.end();
    pool = null;
  }
}
