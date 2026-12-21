import { useEffect, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Mail, Phone, Search, Trash2, X } from 'lucide-react';
import type { DivisionKey } from '../../data/business';
import { adminApi } from '../api';
import type { InquiryDetail, InquiryList, InquiryStatus } from '../types';
import { btn, Card, DIVISION_LABEL, ErrorBox, formatDateTime, inputClass, Loading, PageTitle, StatusBadge, STATUS_META, STATUSES, useLoad } from '../ui';

function Detail({ id, onChanged, onClose }: { id: number; onChanged: () => void; onClose: () => void }) {
  const { data, error, loading, reload } = useLoad(() => adminApi<InquiryDetail>(`/inquiries/${id}`), [id]);
  const [memo, setMemo] = useState('');
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState<unknown>(null);

  useEffect(() => setMemo(data?.memo ?? ''), [data]);

  const patch = async (body: { status?: InquiryStatus; memo?: string }) => {
    setSaving(true);
    setActionError(null);
    try {
      await adminApi(`/inquiries/${id}`, { method: 'PATCH', body });
      reload();
      onChanged();
    } catch (err) {
      setActionError(err);
    } finally {
      setSaving(false);
    }
  };

  // 처음 열어 본 신규 문의는 '확인'으로 자동 변경
  useEffect(() => {
    if (data?.status === 'NEW') void patch({ status: 'CHECKED' });
  }, [data?.id]);

  const remove = async () => {
    if (!window.confirm(`${data?.name}님의 문의를 삭제할까요?\n삭제하면 되돌릴 수 없습니다.`)) return;
    try {
      await adminApi(`/inquiries/${id}`, { method: 'DELETE' });
      onChanged();
      onClose();
    } catch (err) {
      setActionError(err);
    }
  };

  if (loading && !data) return <Card><Loading /></Card>;
  if (!data) return <Card><ErrorBox error={error} /></Card>;

  const subject = encodeURIComponent(`[오치상사] ${DIVISION_LABEL[data.division]} 문의 회신드립니다`);
  const details = Object.entries(data.details);

  return (
    <Card className="space-y-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-xs text-slate-500">
            #{data.id} · {DIVISION_LABEL[data.division]} · {formatDateTime(data.createdAt)}
          </div>
          <h2 className="mt-1 text-lg font-bold text-ochi-navy-800">
            {data.name} <span className="text-sm font-normal text-slate-500">{data.company}</span>
          </h2>
        </div>
        <button type="button" onClick={onClose} className="rounded p-1 text-slate-400 hover:bg-slate-100" aria-label="닫기">
          <X className="h-5 w-5" />
        </button>
      </div>

      <ErrorBox error={actionError} />

      <div className="flex flex-wrap gap-2">
        <a href={`mailto:${data.email}?subject=${subject}`} className={btn.primary}>
          <Mail className="h-4 w-4" /> {data.email}
        </a>
        {data.phone && (
          <a href={`tel:${data.phone}`} className={btn.secondary}>
            <Phone className="h-4 w-4" /> {data.phone}
          </a>
        )}
      </div>

      <div>
        <div className="mb-1.5 text-xs font-semibold text-slate-600">처리 상태</div>
        <div className="flex flex-wrap gap-1.5">
          {STATUSES.map((s) => (
            <button
              key={s}
              type="button"
              disabled={saving}
              onClick={() => void patch({ status: s })}
              className={`rounded border px-3 py-1.5 text-xs font-semibold ${data.status === s ? 'border-ochi-navy-600 bg-ochi-navy-600 text-white' : 'border-slate-300 text-slate-600 hover:bg-slate-50'}`}
            >
              {STATUS_META[s].label}
            </button>
          ))}
        </div>
      </div>

      {details.length > 0 && (
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 rounded bg-ochi-navy-50 p-3 text-sm">
          {details.map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-slate-500">{k}</dt>
              <dd className="text-slate-800">{v}</dd>
            </div>
          ))}
        </dl>
      )}

      <div>
        <div className="mb-1.5 text-xs font-semibold text-slate-600">문의 내용</div>
        <p className="whitespace-pre-line rounded border border-slate-200 p-3 text-sm leading-relaxed text-slate-800">{data.content}</p>
      </div>

      <form
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          void patch({ memo });
        }}
      >
        <label className="mb-1.5 block text-xs font-semibold text-slate-600" htmlFor="inquiry-memo">
          내부 메모 (고객에게 보이지 않음)
        </label>
        <textarea id="inquiry-memo" rows={3} className={inputClass} value={memo} onChange={(e) => setMemo(e.target.value)} placeholder="예: 12/20 견적서 메일 발송, 샘플 요청 대기" />
        <div className="mt-2 flex justify-end">
          <button type="submit" disabled={saving || memo === data.memo} className={btn.secondary}>
            메모 저장
          </button>
        </div>
      </form>

      <div className="space-y-0.5 border-t border-slate-100 pt-3 text-xs text-slate-400">
        <div>메일 알림: {data.emailSent === null ? '알 수 없음' : data.emailSent ? '발송됨' : '발송 실패 (이 화면에서만 확인 가능)'}</div>
        <div>자동 파기 예정: {formatDateTime(data.purgeAt).slice(0, 10)}</div>
        {data.clientIp && <div>접속 IP: {data.clientIp}</div>}
      </div>

      <div className="flex justify-end">
        <button type="button" onClick={() => void remove()} className={btn.danger}>
          <Trash2 className="h-4 w-4" /> 삭제
        </button>
      </div>
    </Card>
  );
}

export default function Inquiries() {
  const [params, setParams] = useSearchParams();
  const status = params.get('status') ?? '';
  const division = params.get('division') ?? '';
  const q = params.get('q') ?? '';
  const page = Number(params.get('page')) || 1;
  const selected = Number(params.get('id')) || null;
  const [query, setQuery] = useState(q);

  const qs = new URLSearchParams({ status, division, q, page: String(page) }).toString();
  const { data, error, loading, reload } = useLoad(() => adminApi<InquiryList>(`/inquiries?${qs}`), [qs]);

  const update = (next: Record<string, string | null>) => {
    const p = new URLSearchParams(params);
    Object.entries(next).forEach(([k, v]) => (v ? p.set(k, v) : p.delete(k)));
    setParams(p);
  };
  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <>
      <PageTitle title="문의·견적" desc="홈페이지 문의하기로 접수된 내용입니다. 행을 누르면 상세 내용이 열립니다." />

      <div className="mb-4 flex flex-wrap gap-1.5">
        {['', ...STATUSES].map((s) => (
          <button
            key={s || 'ALL'}
            type="button"
            onClick={() => update({ status: s || null, page: null })}
            className={`rounded-full border px-3 py-1 text-xs font-semibold ${status === s ? 'border-ochi-navy-600 bg-ochi-navy-600 text-white' : 'border-slate-300 bg-white text-slate-600'}`}
          >
            {s ? STATUS_META[s as InquiryStatus].label : '전체'}
            {s && data?.statusCounts[s as InquiryStatus] ? ` ${data.statusCounts[s as InquiryStatus]}` : ''}
          </button>
        ))}
      </div>

      <form
        className="mb-4 flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          update({ q: query.trim() || null, page: null });
        }}
      >
        <select className={`${inputClass} w-auto`} value={division} onChange={(e) => update({ division: e.target.value || null, page: null })} aria-label="사업부">
          <option value="">전체 사업부</option>
          {(Object.keys(DIVISION_LABEL) as DivisionKey[]).map((d) => (
            <option key={d} value={d}>
              {DIVISION_LABEL[d]}
            </option>
          ))}
        </select>
        <input className={`${inputClass} min-w-0 flex-1`} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="이름·회사·이메일·연락처·내용 검색" />
        <button type="submit" className={btn.secondary}>
          <Search className="h-4 w-4" /> 검색
        </button>
      </form>

      <ErrorBox error={error} />

      <div className={`grid gap-4 ${selected ? 'lg:grid-cols-2' : ''}`}>
        <Card className="overflow-hidden p-0">
          {loading && !data ? (
            <Loading />
          ) : !data || data.items.length === 0 ? (
            <p className="py-16 text-center text-sm text-slate-400">조건에 맞는 문의가 없습니다.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {data.items.map((r) => (
                <li key={r.id}>
                  <button
                    type="button"
                    onClick={() => update({ id: String(r.id) })}
                    className={`block w-full px-4 py-3 text-left hover:bg-slate-50 ${selected === r.id ? 'bg-ochi-navy-50' : ''}`}
                  >
                    <div className="flex flex-wrap items-center gap-2 text-sm">
                      <StatusBadge status={r.status} />
                      <span className="text-xs text-slate-500">{DIVISION_LABEL[r.division]}</span>
                      <span className={`text-slate-800 ${r.status === 'NEW' ? 'font-bold' : 'font-medium'}`}>{r.name}</span>
                      <span className="text-slate-500">{r.company}</span>
                      <span className="ml-auto text-xs text-slate-400">{formatDateTime(r.createdAt)}</span>
                    </div>
                    <p className="mt-1 truncate text-xs text-slate-500">{r.preview}</p>
                  </button>
                </li>
              ))}
            </ul>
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

        {selected && <Detail key={selected} id={selected} onChanged={reload} onClose={() => update({ id: null })} />}
      </div>
    </>
  );
}
