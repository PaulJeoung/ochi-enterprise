import { config } from './config.js';
import { getPool } from './db.js';
import { pruneAccessLogs, pruneAuditLogs } from './logging.js';

const DAY_MS = 24 * 60 * 60 * 1000;

/** 보관 기간이 지난 문의 일괄 파기 + 만료된 관리자 세션·오래된 로그 정리 */
export async function runMaintenance(): Promise<void> {
  const pool = getPool();
  const inquiries = await pool.query('DELETE FROM inquiries WHERE created_at < now() - make_interval(years => $1)', [config.inquiryRetentionYears]);
  const sessions = await pool.query(`DELETE FROM sessions WHERE expires_at < now() OR last_seen_at < now() - interval '1 day'`);
  const auditRows = await pruneAuditLogs();
  const accessFiles = await pruneAccessLogs();
  if (inquiries.rowCount || sessions.rowCount || auditRows || accessFiles) {
    console.log(
      `[jobs] 보관 기간(${config.inquiryRetentionYears}년) 지난 문의 ${inquiries.rowCount}건 파기, 만료 세션 ${sessions.rowCount}건 정리, ` +
        `보안 로그 ${auditRows}건·접속 로그 파일 ${accessFiles}개 삭제`,
    );
  }
}

/** 서버 시작 1분 뒤 1회, 이후 24시간마다 실행. 반환값으로 중지 */
export function startMaintenanceJobs(): () => void {
  const run = () =>
    runMaintenance().catch((err) => console.error('[jobs] 정리 작업 실패', err instanceof Error ? err.message : err));
  const first = setTimeout(run, 60_000);
  const timer = setInterval(run, DAY_MS);
  first.unref();
  timer.unref();
  return () => {
    clearTimeout(first);
    clearInterval(timer);
  };
}
