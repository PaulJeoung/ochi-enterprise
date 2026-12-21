import type { DivisionKey } from '../data/business';
import type { NoticeCategory, NoticePopupConfig } from '../types/notice';
import type { PortfolioCategory, PortfolioLink } from '../types/portfolio';

export type InquiryStatus = 'NEW' | 'CHECKED' | 'ANSWERED' | 'HOLD';

export type InquirySummary = {
  id: number;
  division: DivisionKey;
  company: string;
  name: string;
  email: string;
  phone: string;
  status: InquiryStatus;
  emailSent: boolean | null;
  preview: string;
  createdAt: string;
};

export type InquiryDetail = Omit<InquirySummary, 'preview'> & {
  details: Record<string, string>;
  content: string;
  memo: string;
  clientIp: string | null;
  userAgent: string | null;
  updatedAt: string;
  purgeAt: string;
};

export type InquiryList = {
  items: InquirySummary[];
  total: number;
  page: number;
  pageSize: number;
  statusCounts: Partial<Record<InquiryStatus, number>>;
};

export type Dashboard = {
  inquiryTotal: number;
  inquiryNew: number;
  inquiryThisMonth: number;
  purgeSoon: number;
  noticeCount: number;
  activePopups: number;
  portfolioCount: number;
  fileCount: number;
  fileBytes: number;
  retentionYears: number;
  monthly: { month: string; count: number }[];
  divisions: { division: DivisionKey; count: number }[];
  recent: Pick<InquirySummary, 'id' | 'division' | 'company' | 'name' | 'status' | 'createdAt'>[];
  security: {
    loginFailed24h: number;
    blocked24h: number;
    warnings24h: number;
    suspiciousIps: { ip: string; country: string | null; count: number; lastAt: string }[];
    recentLogins: { createdAt: string; ip: string | null; country: string | null }[];
  };
};

export type AuditOutcome = 'INFO' | 'WARN' | 'BLOCK';

export type AuditLog = {
  id: number;
  createdAt: string;
  event: string;
  outcome: AuditOutcome;
  username: string | null;
  ip: string | null;
  country: string | null;
  method: string | null;
  path: string | null;
  status: number | null;
  target: string | null;
  detail: Record<string, unknown>;
  userAgent: string | null;
};

export type AuditLogList = { items: AuditLog[]; total: number; page: number; pageSize: number; keepDays: number };

export type AdminFile = {
  id: string;
  name: string;
  mime: string;
  size: number;
  kind: 'image' | 'document';
  createdAt: string;
  usedBy: number;
  url: string;
};

export type AdminNotice = {
  id: string;
  category: NoticeCategory;
  title: string;
  author: string;
  date: string;
  content: string;
  visible: boolean;
  pinned: boolean;
  link: { url: string; label: string } | null;
  popup: NoticePopupConfig | null;
  attachments: Pick<AdminFile, 'id' | 'name' | 'mime' | 'size' | 'kind' | 'url'>[];
  updatedAt: string;
};

export type AdminPortfolioItem = {
  id: string;
  category: PortfolioCategory;
  title: string;
  subtitle: string;
  period: string;
  summary: string;
  features: string[];
  tags: string[];
  links: PortfolioLink[];
  imageFileId: string | null;
  logoFileId: string | null;
  imageUrl: string | null;
  logoUrl: string | null;
  visible: boolean;
  sortOrder: number;
  updatedAt: string;
};
