import { Link } from 'react-router-dom';
import { AlertTriangle, Briefcase, FolderOpen, Megaphone, MessageSquareText, ShieldCheck, type LucideIcon } from 'lucide-react';
import { adminApi } from '../api';
import type { Dashboard as DashboardData } from '../types';
import { Card, DIVISION_LABEL, ErrorBox, formatBytes, formatDateTime, Loading, PageTitle, StatusBadge, useLoad } from '../ui';

function Stat({ icon: Icon, label, value, sub, to, highlight }: { icon: LucideIcon; label: string; value: number | string; sub?: string; to: string; highlight?: boolean }) {
  return (
    <Link to={to} className={`block rounded-lg border bg-white p-5 transition hover:shadow-sm ${highlight ? 'border-ochi-amber-400' : 'border-slate-200'}`}>
      <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
        <Icon className="h-4 w-4" /> {label}
      </div>
      <div className="mt-2 text-2xl font-bold text-ochi-navy-800">{value}</div>
      {sub && <div className="mt-1 text-xs text-slate-500">{sub}</div>}
    </Link>
  );
}

const DIVISION_COLOR = { MATERIAL: 'bg-ochi-navy-600', SOURCING: 'bg-ochi-amber-500', IT: 'bg-ochi-navy-200' } as const;

export default function Dashboard() {
  const { data, error, loading } = useLoad(() => adminApi<DashboardData>('/dashboard'), []);

  if (loading && !data) return <Loading />;
  if (!data) return <ErrorBox error={error} />;

  const maxMonthly = Math.max(1, ...data.monthly.map((m) => m.count));
  const divisionTotal = data.divisions.reduce((s, d) => s + d.count, 0);

  return (
    <>
      <PageTitle title="대시보드" desc="문의·공지·제작 사례 현황을 한눈에 확인합니다." />
      <ErrorBox error={error} />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat icon={MessageSquareText} label="신규 문의" value={data.inquiryNew} sub={`이번 달 ${data.inquiryThisMonth}건 · 전체 ${data.inquiryTotal}건`} to="/admin/inquiries?status=NEW" highlight={data.inquiryNew > 0} />
        <Stat icon={Megaphone} label="게시 중인 공지" value={data.noticeCount} sub={`오늘 노출 팝업 ${data.activePopups}개`} to="/admin/notices" />
        <Stat icon={Briefcase} label="제작 사례" value={data.portfolioCount} sub="홈페이지 노출 기준" to="/admin/portfolio" />
        <Stat icon={FolderOpen} label="파일" value={data.fileCount} sub={`사용 용량 ${formatBytes(data.fileBytes)}`} to="/admin/files" />
      </div>

      {data.purgeSoon > 0 && (
        <div className="mt-4 flex items-start gap-2 rounded border border-ochi-amber-400 bg-ochi-amber-50 p-3 text-sm text-ochi-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          90일 안에 보관 기간({data.retentionYears}년)이 끝나 자동 파기되는 문의가 {data.purgeSoon}건 있습니다. 필요한 내용은 미리 따로 정리해 두세요.
        </div>
      )}

      <div className="mt-6 grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <h2 className="text-sm font-bold text-ochi-navy-800">월별 문의 (최근 6개월)</h2>
          <div className="mt-6 flex h-40 items-end gap-3">
            {data.monthly.map((m) => (
              <div key={m.month} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
                <span className="text-xs font-semibold text-slate-600">{m.count}</span>
                <div className="w-full max-w-12 rounded-t bg-ochi-navy-500" style={{ height: `${(m.count / maxMonthly) * 75}%`, minHeight: m.count ? 4 : 1 }} />
                <span className="text-xs text-slate-400">{m.month.slice(5)}월</span>
              </div>
            ))}
          </div>
        </Card>

        <Card>
          <h2 className="text-sm font-bold text-ochi-navy-800">사업부별 문의 비율</h2>
          {divisionTotal === 0 ? (
            <p className="mt-6 text-sm text-slate-400">아직 접수된 문의가 없습니다.</p>
          ) : (
            <>
              <div className="mt-6 flex h-3 overflow-hidden rounded-full bg-slate-100">
                {data.divisions.map((d) => (
                  <div key={d.division} className={DIVISION_COLOR[d.division]} style={{ width: `${(d.count / divisionTotal) * 100}%` }} />
                ))}
              </div>
              <ul className="mt-4 space-y-2 text-sm">
                {data.divisions.map((d) => (
                  <li key={d.division} className="flex items-center gap-2">
                    <span className={`h-2.5 w-2.5 rounded-full ${DIVISION_COLOR[d.division]}`} />
                    <span className="text-slate-700">{DIVISION_LABEL[d.division]}</span>
                    <span className="ml-auto text-slate-500">
                      {d.count}건 · {Math.round((d.count / divisionTotal) * 100)}%
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Card>
      </div>

      <Card className={`mt-4 ${data.security.warnings24h > 0 ? 'border-ochi-amber-400' : ''}`}>
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-1.5 text-sm font-bold text-ochi-navy-800">
            <ShieldCheck className="h-4 w-4" /> 보안 (최근 24시간)
          </h2>
          <Link to="/admin/audit?group=SECURITY" className="text-xs text-ochi-navy-500 hover:underline">
            보안 로그 보기
          </Link>
        </div>
        <div className="mt-4 grid gap-4 md:grid-cols-3">
          <div className="flex gap-6 text-sm">
            <div>
              <div className="text-xs text-slate-500">로그인 실패</div>
              <div className={`text-xl font-bold ${data.security.loginFailed24h > 0 ? 'text-ochi-amber-600' : 'text-ochi-navy-800'}`}>{data.security.loginFailed24h}</div>
            </div>
            <div>
              <div className="text-xs text-slate-500">차단</div>
              <div className={`text-xl font-bold ${data.security.blocked24h > 0 ? 'text-red-600' : 'text-ochi-navy-800'}`}>{data.security.blocked24h}</div>
            </div>
          </div>
          <div>
            <div className="mb-1 text-xs font-semibold text-slate-500">주의·차단이 많은 IP</div>
            {data.security.suspiciousIps.length === 0 ? (
              <p className="text-xs text-slate-400">없음</p>
            ) : (
              <ul className="space-y-0.5 text-xs">
                {data.security.suspiciousIps.map((s) => (
                  <li key={s.ip}>
                    <Link to={`/admin/audit?ip=${encodeURIComponent(s.ip)}`} className="text-ochi-navy-600 hover:underline">
                      {s.ip}
                    </Link>
                    <span className="text-slate-400">
                      {' '}
                      {s.country ?? ''} · {s.count}건
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div>
            <div className="mb-1 text-xs font-semibold text-slate-500">최근 관리자 로그인</div>
            {data.security.recentLogins.length === 0 ? (
              <p className="text-xs text-slate-400">기록 없음</p>
            ) : (
              <ul className="space-y-0.5 text-xs text-slate-600">
                {data.security.recentLogins.map((l) => (
                  <li key={l.createdAt}>
                    {formatDateTime(l.createdAt)} · {l.ip ?? '-'} {l.country ?? ''}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </Card>

      <Card className="mt-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-ochi-navy-800">최근 문의</h2>
          <Link to="/admin/inquiries" className="text-xs text-ochi-navy-500 hover:underline">
            전체 보기
          </Link>
        </div>
        {data.recent.length === 0 ? (
          <p className="mt-4 text-sm text-slate-400">아직 접수된 문의가 없습니다.</p>
        ) : (
          <ul className="mt-3 divide-y divide-slate-100">
            {data.recent.map((r) => (
              <li key={r.id}>
                <Link to={`/admin/inquiries?id=${r.id}`} className="flex flex-wrap items-center gap-3 py-2.5 text-sm hover:bg-slate-50">
                  <StatusBadge status={r.status} />
                  <span className="w-12 text-xs text-slate-500">{DIVISION_LABEL[r.division]}</span>
                  <span className="font-medium text-slate-800">{r.name}</span>
                  <span className="text-slate-500">{r.company}</span>
                  <span className="ml-auto text-xs text-slate-400">{formatDateTime(r.createdAt)}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
