import type { DivisionKey } from '../data/business';
import { apiFetch } from '../lib/api';

export type InquiryPayload = {
  division: DivisionKey;
  company: string;
  name: string;
  email: string;
  phone: string;
  /** 세부 견적 항목 { "품목": "..." } */
  details: Record<string, string>;
  content: string;
  consent: true;
  /** EmailJS 발송 성공 여부 (관리자 화면 표시용) */
  emailSent: boolean;
};

/** 문의를 API 서버(DB)에 저장. 실패하면 ApiError */
export async function saveInquiry(payload: InquiryPayload): Promise<void> {
  await apiFetch('/api/inquiries', { method: 'POST', body: JSON.stringify(payload) }, 10000);
}
