import { Fragment, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { adminApi } from '../api';
import type { AuditLog, AuditLogList, AuditOutcome } from '../types';
import { btn, Card, ErrorBox, formatDateTime, inputClass, Loading, PageTitle, useLoad } from '../ui';

export const EVENT_LABEL: Record<string, string> = {
  LOGIN_SUCCESS: '로그인 성공',
  LOGIN_FAILED: '로그인 실패',
  LOGIN_BLOCKED: '로그인 차단',
  LOGOUT: '로그아웃',
  SESSION_INVALID: '세션 무효',
  ADMIN_NO_SESSION: '로그인 없이 접근',
  CSRF_BLOCKED: '위조 요청 차단',
  INQUIRY_SUBMIT_BLOCKED: '문의 과다 차단',
  INQUIRY_SPAM: '스팸 문의 차단',
  INQUIRY_LIST: '문의 목록 조회',
  INQUIRY_VIEW: '문의 열람',
  INQUIRY_UPDATE: '문의 상태·메모 변경',
  INQUIRY_DELETE: '문의 삭제',
  NOTICE_CREATE: '공지 등록',
  NOTICE_UPDATE: '공지 수정',
  NOTICE_DELETE: '공지 삭제',
  PORTFOLIO_CREATE: '제작 사례 등록',
  PORTFOLIO_UPDATE: '제작 사례 수정',
  PORTFOLIO_DELETE: '제작 사례 삭제',
  FILE_UPLOAD: '파일 업로드',
  FILE_DELETE: '파일 삭제',
};

const OUTCOME_META: Record<AuditOutcome, { label: string; className: string }> = {
  INFO: { label: '정보', className: 'bg-slate-100 text-slate-600' },
  WARN: { label: '주의', className: 'bg-ochi-amber-100 text-ochi-amber-900' },
  BLOCK: { label: '차단', className: 'bg-red-100 text-red-700' },
};

const GROUPS = [
  { value: '', label: '전체' },
  { value: 'SECURITY', label: '로그인·차단' },
  { value: 'ADMIN', label: '관리자 작업' },
] as const;

function summarize(log: AuditLog): string {
  const parts: string[] = [];
  if (log.target) parts.push(`#${log.target}`);
  const d = log.detail;
  if (typeof d.title === 'string') parts.push(d.title);
  if (typeof d.name === 'string') parts.push(d.name);
  if (typeof d.reason === 'string') parts.push(d.reason);
  if (typeof d.status === 'string') parts.push(`상태→${d.status}`);
  if (d.memoChanged === true) parts.push('메모 수정');
  if (typeof d.accepted === 'number') parts.push(`${d.accepted}개 업로드`);
  if (Array.isArray(d.rejected) && d.rejected.length) parts.push(`거부: ${d.rejected.join(', ')}`);
  if (typeof d.origin === 'string') parts.push(`origin ${d.origin}`);
  return parts.join(' · ');
}

export default function AuditLogs() {
  const [params, setParams] = useSearchParams();
  const group = params.get('group') ?? '';
  const outcome = params.get('outcome') ?? '';
  const ip = params.get('ip') ?? '';
  const from = params.get('from') ?? '';
  const to = params.get('to') ?? '';
  const page = Number(params.get('page')) || 1;
  const [ipInput, setIpInput] = useState(ip);
  const [open, setOpen] = useState<number | null>(null);

  const qs = new URLSearchParams({ group, outcome, ip, from, to, page: String(page) }).toString();
  const { data, error, loading } = useLoad(() => adminApi<AuditLogList>(`/audit-logs?${qs}`), [qs]);

  const update = (next: Record<string, string | null>) => {
    const p = new URLSearchParams(params);
    Object.entries(next).forEach(([k, v]) => (v ? p.set(k, v) : p.delete(k)));
    if (!('page' in next)) p.delete('page');
    setParams(p);
  };
  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <>
      <PageTitle
        title="보안 로그"
        desc={`관리자 로그인 시도, 차단된 요청, 관리자 작업(개인정보 열람 포함) 기록입니다. ${data ? `${data.keepDays}일 보관 후 자동 삭제.` : ''} 모든 요청의 상세 기록은 서버 PC의 server\\logs\\access-날짜.log 에 있습니다.`}
      />

      <div className="mb-3 flex flex-wrap gap-1.5">
        {GROUPS.map((g) => (
          <button
            key={g.value || 'ALL'}
            type="button"
            onClick={() => update({ group: g.value || null })}
            className={`rounded-full border px-3 py-1 text-xs font-semibold ${group === g.value ? 'border-ochi-navy-600 bg-ochi-navy-600 text-white' : 'border-slate-300 bg-white text-slate-600'}`}
          >
            {g.label}
          </button>
        ))}
        <span className="mx-1 w-px bg-slate-200" />
        {(['', 'WARN', 'BLOCK'] as const).map((o) => (
          <button
            key={o || 'ALL'}
            type="button"
            onClick={() => update({ outcome: o || null })}
            className={`rounded-full border px-3 py-1 text-xs font-semibold ${outcome === o ? 'border-ochi-navy-600 bg-ochi-navy-600 text-white' : 'border-slate-300 bg-white text-slate-600'}`}
          >
            {o ? OUTCOME_META[o].label : '모든 등급'}
          </button>
        ))}
      </div>

      <form
        className="mb-4 flex flex-wrap items-center gap-2"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          update({ ip: ipInput.trim() || null });
        }}
      >
        <input type="date" className={`${inputClass} w-auto`} value={from} onChange={(e) => update({ from: e.target.value || null })} aria-label="시작일" />
        <span className="text-slate-400">~</span>
        <input type="date" className={`${inputClass} w-auto`} value={to} onChange={(e) => update({ to: e.target.value || null })} aria-label="종료일" />
        <input className={`${inputClass} min-w-0 flex-1`} value={ipInput} onChange={(e) => setIpInput(e.target.value)} placeholder="IP 주소로 찾기" />
        <button type="submit" className={btn.secondary}>
          <Search className="h-4 w-4" /> 검색
        </button>
        {(ip || from || to) && (
          <button
            type="button"
            className={btn.secondary}
            onClick={() => {
              setIpInput('');
              update({ ip: null, from: null, to: null });
            }}
          >
            초기화
          </button>
        )}
      </form>

      <ErrorBox error={error} />

      <Card className="overflow-x-auto p-0">
        {loading && !data ? (
          <Loading />
        ) : !data || data.items.length === 0 ? (
          <p className="py-16 text-center text-sm text-slate-400">조건에 맞는 기록이 없습니다.</p>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs text-slate-500">
              <tr>
                <th className="whitespace-nowrap px-4 py-2 font-semibold">시각</th>
                <th className="px-4 py-2 font-semibold">등급</th>
                <th className="px-4 py-2 font-semibold">사건</th>
                <th className="px-4 py-2 font-semibold">IP</th>
                <th className="px-4 py-2 font-semibold">계정</th>
                <th className="px-4 py-2 font-semibold">내용</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.items.map((log) => (
                <Fragment key={log.id}>
                  <tr onClick={() => setOpen(open === log.id ? null : log.id)} className="cursor-pointer hover:bg-slate-50">
                    <td className="whitespace-nowrap px-4 py-2 text-xs text-slate-500">{formatDateTime(log.createdAt)}</td>
                    <td className="px-4 py-2">
                      <span className={`rounded px-1.5 py-0.5 text-xs font-semibold ${OUTCOME_META[log.outcome].className}`}>{OUTCOME_META[log.outcome].label}</span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-2 text-slate-800">{EVENT_LABEL[log.event] ?? log.event}</td>
                    <td className="whitespace-nowrap px-4 py-2">
                      {log.ip ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setIpInput(log.ip ?? '');
                            update({ ip: log.ip });
                          }}
                          className="text-ochi-navy-600 hover:underline"
                        >
                          {log.ip}
                        </button>
                      ) : (
                        '-'
                      )}
                      {log.country && <span className="ml-1 text-xs text-slate-400">{log.country}</span>}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2 text-slate-600">{log.username ?? '-'}</td>
                    <td className="max-w-xs truncate px-4 py-2 text-xs text-slate-500">{summarize(log)}</td>
                  </tr>
                  {open === log.id && (
                    <tr className="bg-slate-50">
                      <td colSpan={6} className="px-4 py-3 text-xs text-slate-600">
                        <div>
                          {log.method} {log.path} {log.status !== null && `→ ${log.status}`}
                        </div>
                        <div className="mt-1 break-all text-slate-400">{log.userAgent}</div>
                        {Object.keys(log.detail).length > 0 && <pre className="mt-1 whitespace-pre-wrap break-all text-slate-500">{JSON.stringify(log.detail)}</pre>}
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        )}
        {data && data.total > data.pageSize && (
          <div className="flex items-center justify-center gap-3 border-t border-slate-100 py-3 text-sm">
            <button type="button" disabled={page <= 1} onClick={() => update({ page: String(page - 1) })} className="rounded p-1 disabled:opacity-30" aria-label="이전 페이지">
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="text-slate-600">
              {page} / {totalPages}
            </span>
            <button type="button" disabled={page >= totalPages} onClick={() => update({ page: String(page + 1) })} className="rounded p-1 disabled:opacity-30" aria-label="다음 페이지">
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        )}
      </Card>
    </>
  );
}
