import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { getPool } from '../db.js';
import { audit } from '../logging.js';

/** 홈페이지 문의·견적 접수 (공개). 관리자 조회·처리는 3단계 관리자 API에서 */
export const inquiriesRouter = Router();

const inquirySchema = z.object({
  division: z.enum(['MATERIAL', 'SOURCING', 'IT']),
  company: z.string().trim().max(100).default(''),
  name: z.string().trim().min(1).max(50),
  email: z.email().max(200),
  phone: z.string().trim().regex(/^[0-9+\-()\s]{8,20}$/),
  // 사업부별 세부 견적 항목 { "품목": "...", "수량": "..." }
  details: z
    .record(z.string().trim().min(1).max(50), z.string().trim().max(300))
    .refine((d) => Object.keys(d).length <= 10)
    .default({}),
  content: z.string().trim().min(1).max(5000),
  consent: z.literal(true),
  /** EmailJS 발송 결과 (홈페이지가 알려줌) */
  emailSent: z.boolean().optional(),
  /** 스팸 봇 차단용 숨김 필드 */
  website: z.string().optional(),
});

// 같은 IP에서 10분에 5건까지
const submitLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  limit: 5,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler: async (req, res, _next, options) => {
    await audit(req, 'INQUIRY_SUBMIT_BLOCKED', { outcome: 'BLOCK', status: options.statusCode });
    res.status(options.statusCode).json({ error: 'TOO_MANY_REQUESTS' });
  },
});

inquiriesRouter.post('/inquiries', submitLimiter, async (req, res) => {
  const parsed = inquirySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'INVALID_INPUT', fields: [...new Set(parsed.error.issues.map((i) => String(i.path[0] ?? '')))] });
    return;
  }
  const d = parsed.data;

  // 봇이 숨김 필드를 채운 경우: 저장하지 않고 성공처럼 응답
  if (d.website) {
    await audit(req, 'INQUIRY_SPAM', { outcome: 'BLOCK', status: 201, detail: { reason: 'honeypot' } });
    res.status(201).json({ ok: true });
    return;
  }

  const details = Object.fromEntries(Object.entries(d.details).filter(([, v]) => v));
  const { rows } = await getPool().query<{ id: number }>(
    `INSERT INTO inquiries (division, company, name, email, phone, details, content, email_sent, client_ip, user_agent)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     RETURNING id`,
    [
      d.division,
      d.company,
      d.name,
      d.email.trim(),
      d.phone,
      JSON.stringify(details),
      d.content,
      d.emailSent ?? null,
      req.ip ?? null,
      (req.get('user-agent') ?? '').slice(0, 300) || null,
    ],
  );
  res.status(201).json({ ok: true, id: rows[0].id });
});
