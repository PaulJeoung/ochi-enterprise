import { Router } from 'express';
import { getPool } from '../db.js';
import { absoluteStoredPath } from '../storage.js';

/** 홈페이지가 읽는 공개 API (공지·제작 사례·파일). 응답 형식은 기존 notices.json / portfolio.json과 같음 */
export const publicRouter = Router();

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const fileUrl = (id: string) => `/api/files/${id}`;

type AttachmentRow = { id: string; name: string; mime: string; size: number; kind: 'image' | 'document' };

type NoticeRow = {
  id: string;
  category: string;
  title: string;
  author: string;
  notice_date: string;
  content: string;
  pinned: boolean;
  link_url: string | null;
  link_label: string | null;
  popup_enabled: boolean;
  popup_start: string | null;
  popup_end: string | null;
  popup_priority: number;
  popup_allow_hide_today: boolean;
  popup_allow_hide_forever: boolean;
  attachments: AttachmentRow[];
};

const NOTICE_SELECT = `
  SELECT n.id, n.category, n.title, n.author, n.notice_date, n.content, n.pinned,
         n.link_url, n.link_label, n.popup_enabled, n.popup_start, n.popup_end, n.popup_priority,
         n.popup_allow_hide_today, n.popup_allow_hide_forever,
         COALESCE(
           json_agg(json_build_object('id', f.id, 'name', f.original_name, 'mime', f.mime_type, 'size', f.size_bytes, 'kind', f.kind)
                    ORDER BY a.sort_order, f.created_at) FILTER (WHERE f.id IS NOT NULL),
           '[]'
         ) AS attachments
    FROM notices n
    LEFT JOIN notice_attachments a ON a.notice_id = n.id
    LEFT JOIN files f ON f.id = a.file_id
   WHERE n.deleted_at IS NULL AND n.visible`;

function toNotice(r: NoticeRow) {
  return {
    id: r.id,
    category: r.category,
    title: r.title,
    author: r.author,
    date: r.notice_date,
    content: r.content,
    visible: true,
    pinned: r.pinned,
    link: r.link_url ? { url: r.link_url, label: r.link_label ?? '' } : undefined,
    popup:
      r.popup_start && r.popup_end
        ? {
            enabled: r.popup_enabled,
            start: r.popup_start,
            end: r.popup_end,
            priority: r.popup_priority,
            allowHideToday: r.popup_allow_hide_today,
            allowHideForever: r.popup_allow_hide_forever,
          }
        : undefined,
    attachments: r.attachments.map((f) => ({ ...f, url: fileUrl(f.id) })),
  };
}

publicRouter.get('/notices', async (_req, res) => {
  const { rows } = await getPool().query<NoticeRow>(`${NOTICE_SELECT} GROUP BY n.id ORDER BY n.pinned DESC, n.notice_date DESC, n.id DESC`);
  res.set('Cache-Control', 'no-cache').json({ notices: rows.map(toNotice) });
});

publicRouter.get('/notices/:id', async (req, res) => {
  const { rows } = await getPool().query<NoticeRow>(`${NOTICE_SELECT} AND n.id = $1 GROUP BY n.id`, [req.params.id]);
  if (!rows[0]) {
    res.status(404).json({ error: 'NOT_FOUND' });
    return;
  }
  res.set('Cache-Control', 'no-cache').json({ notice: toNotice(rows[0]) });
});

type PortfolioRow = {
  id: string;
  category: string;
  title: string;
  subtitle: string;
  period: string;
  summary: string;
  features: string[];
  tags: string[];
  links: unknown[];
  image_file_id: string | null;
  logo_file_id: string | null;
};

const PORTFOLIO_SELECT = `
  SELECT id, category, title, subtitle, period, summary, features, tags, links, image_file_id, logo_file_id
    FROM portfolio_items
   WHERE deleted_at IS NULL AND visible`;

function toPortfolioItem(r: PortfolioRow) {
  return {
    id: r.id,
    category: r.category,
    title: r.title,
    subtitle: r.subtitle,
    period: r.period,
    summary: r.summary,
    features: r.features,
    tags: r.tags,
    links: r.links,
    image: r.image_file_id ? fileUrl(r.image_file_id) : '',
    logo: r.logo_file_id ? fileUrl(r.logo_file_id) : '',
    visible: true,
  };
}

publicRouter.get('/portfolio', async (_req, res) => {
  const { rows } = await getPool().query<PortfolioRow>(`${PORTFOLIO_SELECT} ORDER BY sort_order, created_at`);
  res.set('Cache-Control', 'no-cache').json({ items: rows.map(toPortfolioItem) });
});

publicRouter.get('/portfolio/:id', async (req, res) => {
  const { rows } = await getPool().query<PortfolioRow>(`${PORTFOLIO_SELECT} AND id = $1`, [req.params.id]);
  if (!rows[0]) {
    res.status(404).json({ error: 'NOT_FOUND' });
    return;
  }
  res.set('Cache-Control', 'no-cache').json({ item: toPortfolioItem(rows[0]) });
});

type FileRow = { original_name: string; stored_path: string; mime_type: string; kind: 'image' | 'document' };

/** 업로드 파일 내려주기. 파일 id(uuid)는 바뀌지 않으므로 오래 캐시 */
publicRouter.get('/files/:id', async (req, res) => {
  if (!UUID_RE.test(req.params.id)) {
    res.status(404).json({ error: 'NOT_FOUND' });
    return;
  }
  const { rows } = await getPool().query<FileRow>('SELECT original_name, stored_path, mime_type, kind FROM files WHERE id = $1', [req.params.id]);
  const file = rows[0];
  if (!file) {
    res.status(404).json({ error: 'NOT_FOUND' });
    return;
  }

  res.set({
    'Content-Type': file.mime_type,
    'Content-Disposition': `inline; filename*=UTF-8''${encodeURIComponent(file.original_name)}`,
    'Cache-Control': 'public, max-age=31536000, immutable',
    // 홈페이지(다른 도메인)의 <img>에서 불러올 수 있도록 허용
    'Cross-Origin-Resource-Policy': 'cross-origin',
  });
  if (file.kind === 'image') {
    // 이미지를 직접 열어도 스크립트가 실행되지 않도록 격리
    res.set('Content-Security-Policy', "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox");
  } else {
    // PDF는 sandbox를 걸면 브라우저 PDF 뷰어가 열리지 않아 CSP를 빼고 nosniff·정확한 MIME으로 처리
    res.removeHeader('Content-Security-Policy');
  }

  res.sendFile(absoluteStoredPath(file.stored_path), (err) => {
    if (err && !res.headersSent) res.status(404).json({ error: 'NOT_FOUND' });
  });
});
