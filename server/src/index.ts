import { mkdir } from 'node:fs/promises';
import { adminConfig, config } from './config.js';
import { createApp } from './app.js';
import { closePool, getPool } from './db.js';

async function main() {
  // 관리자 비밀번호가 없거나 짧으면 여기서 중단
  adminConfig();
  await mkdir(config.uploadDir, { recursive: true });
  await getPool().query('SELECT 1');

  const app = createApp();
  const server = app.listen(config.port, config.host, () => {
    console.log(`[ochi-api] http://${config.host}:${config.port} 에서 실행 중`);
  });

  const shutdown = (signal: string) => {
    console.log(`[ochi-api] ${signal} 수신, 종료합니다.`);
    server.close(() => {
      closePool().finally(() => process.exit(0));
    });
    setTimeout(() => process.exit(1), 10_000).unref();
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

main().catch((err) => {
  console.error('[ochi-api] 시작 실패:', err instanceof Error ? err.message : err);
  process.exit(1);
});
