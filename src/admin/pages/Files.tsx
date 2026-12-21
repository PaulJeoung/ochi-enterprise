import { useState } from 'react';
import { ExternalLink, FileText } from 'lucide-react';
import { resolveAssetUrl } from '../../lib/api';
import { adminApi } from '../api';
import type { AdminFile } from '../types';
import { Card, ErrorBox, formatBytes, formatDateTime, Loading, PageTitle, useLoad } from '../ui';

const FILTERS = [
  { value: '', label: '전체' },
  { value: 'image', label: '이미지' },
  { value: 'document', label: '문서(PDF)' },
] as const;

export default function Files() {
  const [kind, setKind] = useState<'' | 'image' | 'document'>('');
  const { data, error, loading } = useLoad(() => adminApi<{ files: AdminFile[] }>(`/files${kind ? `?kind=${kind}` : ''}`), [kind]);
  const total = data?.files.reduce((s, f) => s + f.size, 0) ?? 0;

  return (
    <>
      <PageTitle title="파일" desc="공지 첨부와 제작 사례 이미지로 쓰는 파일입니다. 업로드·삭제 기능은 다음 단계에서 추가됩니다." />
      <div className="mb-4 flex flex-wrap items-center gap-1.5">
        {FILTERS.map((f) => (
          <button
            key={f.value || 'ALL'}
            type="button"
            onClick={() => setKind(f.value)}
            className={`rounded-full border px-3 py-1 text-xs font-semibold ${kind === f.value ? 'border-ochi-navy-600 bg-ochi-navy-600 text-white' : 'border-slate-300 bg-white text-slate-600'}`}
          >
            {f.label}
          </button>
        ))}
        {data && (
          <span className="ml-auto text-xs text-slate-500">
            {data.files.length}개 · {formatBytes(total)}
          </span>
        )}
      </div>
      <ErrorBox error={error} />
      <Card className="overflow-x-auto p-0">
        {loading && !data ? (
          <Loading />
        ) : !data || data.files.length === 0 ? (
          <p className="py-16 text-center text-sm text-slate-400">파일이 없습니다.</p>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs text-slate-500">
              <tr>
                <th className="px-4 py-2 font-semibold">미리보기</th>
                <th className="px-4 py-2 font-semibold">파일명</th>
                <th className="px-4 py-2 font-semibold">크기</th>
                <th className="px-4 py-2 font-semibold">사용처</th>
                <th className="px-4 py-2 font-semibold">등록일</th>
                <th className="px-4 py-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.files.map((f) => (
                <tr key={f.id}>
                  <td className="px-4 py-2">
                    {f.kind === 'image' ? (
                      <img src={resolveAssetUrl(f.url)} alt="" loading="lazy" className="h-10 w-16 rounded bg-slate-50 object-contain" />
                    ) : (
                      <FileText className="h-6 w-16 text-ochi-navy-500" />
                    )}
                  </td>
                  <td className="max-w-xs truncate px-4 py-2 text-slate-800">{f.name}</td>
                  <td className="whitespace-nowrap px-4 py-2 text-slate-500">{formatBytes(f.size)}</td>
                  <td className="whitespace-nowrap px-4 py-2">
                    {f.usedBy > 0 ? <span className="text-slate-600">{f.usedBy}곳</span> : <span className="text-ochi-amber-600">사용 안 함</span>}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2 text-xs text-slate-400">{formatDateTime(f.createdAt)}</td>
                  <td className="px-4 py-2 text-right">
                    <a href={resolveAssetUrl(f.url)} target="_blank" rel="noopener noreferrer" className="inline-flex text-slate-400 hover:text-ochi-navy-600" aria-label="새 창에서 열기">
                      <ExternalLink className="h-4 w-4" />
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </>
  );
}
