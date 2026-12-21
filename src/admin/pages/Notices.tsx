import { Link } from 'react-router-dom';
import { EyeOff, Layers, Paperclip, Pin, Plus } from 'lucide-react';
import { NOTICE_CATEGORY_LABEL } from '../../data/noticeCategories';
import { todayKST } from '../../lib/date';
import { adminApi } from '../api';
import type { AdminNotice } from '../types';
import { btn, Card, ErrorBox, Loading, PageTitle, useLoad } from '../ui';

export default function Notices() {
  const { data, error, loading } = useLoad(() => adminApi<{ notices: AdminNotice[] }>('/notices'), []);
  const today = todayKST();

  return (
    <>
      <PageTitle
        title="공지사항"
        desc="홈페이지 공지사항과 팝업을 관리합니다. 고정 글이 위에, 나머지는 날짜 최신순입니다."
        actions={
          <Link to="/admin/notices/new" className={btn.primary}>
            <Plus className="h-4 w-4" /> 새 공지
          </Link>
        }
      />
      <ErrorBox error={error} />
      <Card className="overflow-hidden p-0">
        {loading && !data ? (
          <Loading />
        ) : !data || data.notices.length === 0 ? (
          <p className="py-16 text-center text-sm text-slate-400">등록된 공지가 없습니다.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {data.notices.map((n) => {
              const popupLive = n.popup?.enabled && n.popup.start <= today && today <= n.popup.end;
              return (
                <li key={n.id}>
                  <Link to={`/admin/notices/${n.id}`} className={`flex flex-wrap items-center gap-2 px-4 py-3 text-sm hover:bg-slate-50 ${n.visible ? '' : 'opacity-60'}`}>
                    <span className="w-16 shrink-0 text-xs font-semibold text-ochi-amber-600">{NOTICE_CATEGORY_LABEL[n.category].ko}</span>
                    {n.pinned && <Pin className="h-3.5 w-3.5 text-ochi-navy-500" aria-label="고정" />}
                    <span className="min-w-0 flex-1 truncate font-medium text-slate-800">{n.title}</span>
                    {n.attachments.length > 0 && (
                      <span className="inline-flex items-center gap-0.5 text-xs text-slate-500">
                        <Paperclip className="h-3.5 w-3.5" /> {n.attachments.length}
                      </span>
                    )}
                    {n.popup?.enabled && (
                      <span className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-xs ${popupLive ? 'bg-ochi-amber-100 text-ochi-amber-900' : 'bg-slate-100 text-slate-500'}`}>
                        <Layers className="h-3 w-3" /> 팝업 {popupLive ? '노출 중' : `${n.popup.start.slice(5)}~${n.popup.end.slice(5)}`}
                      </span>
                    )}
                    {!n.visible && (
                      <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                        <EyeOff className="h-3.5 w-3.5" /> 숨김
                      </span>
                    )}
                    <span className="w-20 shrink-0 text-right text-xs text-slate-400">{n.date}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </>
  );
}
