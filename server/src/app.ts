import express, { type ErrorRequestHandler } from 'express';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import helmet from 'helmet';
import { config } from './config.js';
import { getPool } from './db.js';
import { accessLog } from './logging.js';
import { adminRouter } from './routes/admin/index.js';
import { inquiriesRouter } from './routes/inquiries.js';
import { publicRouter } from './routes/public.js';

export function createApp() {
  const app = express();

  // cloudflared가 같은 PC(127.0.0.1)에서 요청을 넘겨주므로 loopback 프록시만 신뢰
  app.set('trust proxy', 'loopback');
  app.disable('x-powered-by');

  // 모든 요청을 접속 로그 파일에 기록 (차단·오류 응답 포함)
  app.use(accessLog);
  app.use(helmet());
  app.use(
    cors({
      origin: config.corsOrigins,
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  /** 상태 확인: 서버·DB 연결 */
  app.get('/api/health', async (_req, res) => {
    try {
      await getPool().query('SELECT 1');
      res.json({ ok: true, db: true });
    } catch {
      res.status(503).json({ ok: false, db: false });
    }
  });

  app.use('/api/admin', adminRouter);
  app.use('/api', publicRouter);
  app.use('/api', inquiriesRouter);

  // 그 외 주소(/wp-admin, /.env 등 스캔 포함)는 모두 404. 접속 로그에 남음
  app.use((_req, res) => {
    res.status(404).json({ error: 'NOT_FOUND' });
  });

  const onError: ErrorRequestHandler = (err, _req, res, _next) => {
    // 잘못된 JSON 본문·용량 초과 등 요청 쪽 오류는 그대로 4xx로 응답
    const status = typeof err?.status === 'number' && err.status >= 400 && err.status < 500 ? err.status : 500;
    if (status !== 500) {
      res.status(status).json({ error: 'BAD_REQUEST' });
      return;
    }
    console.error('[api] 처리 중 오류', err);
    res.status(500).json({ error: 'INTERNAL_ERROR' });
  };
  app.use(onError);

  return app;
}
