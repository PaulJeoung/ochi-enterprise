import { Link } from 'react-router-dom';
import { EyeOff, Plus } from 'lucide-react';
import { CATEGORY_META } from '../../features/portfolio/portfolioMeta';
import { resolveAssetUrl } from '../../lib/api';
import { adminApi } from '../api';
import type { AdminPortfolioItem } from '../types';
import { btn, Card, ErrorBox, Loading, PageTitle, useLoad } from '../ui';

export default function Portfolio() {
  const { data, error, loading } = useLoad(() => adminApi<{ items: AdminPortfolioItem[] }>('/portfolio'), []);

  return (
    <>
      <PageTitle
        title="제작 사례"
        desc="홈페이지 제작 사례 페이지에 표시되는 항목입니다. 정렬 순서 숫자가 작을수록 앞에 나옵니다."
        actions={
          <Link to="/admin/portfolio/new" className={btn.primary}>
            <Plus className="h-4 w-4" /> 새 제작 사례
          </Link>
        }
      />
      <ErrorBox error={error} />
      {loading && !data ? (
        <Loading />
      ) : !data || data.items.length === 0 ? (
        <Card>
          <p className="py-10 text-center text-sm text-slate-400">등록된 제작 사례가 없습니다.</p>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {data.items.map((item) => {
            const Icon = CATEGORY_META[item.category].icon;
            return (
              <Link key={item.id} to={`/admin/portfolio/${item.id}`} className={`overflow-hidden rounded-lg border border-slate-200 bg-white transition hover:shadow-sm ${item.visible ? '' : 'opacity-60'}`}>
                <div className="flex aspect-video items-center justify-center bg-ochi-navy-800">
                  {item.imageUrl ? (
                    <img src={resolveAssetUrl(item.imageUrl)} alt="" loading="lazy" className="h-full w-full object-cover" />
                  ) : (
                    <Icon className="h-10 w-10 text-ochi-amber-400" />
                  )}
                </div>
                <div className="p-4">
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <span className="font-semibold text-ochi-amber-600">{CATEGORY_META[item.category].label.ko}</span>
                    <span>순서 {item.sortOrder}</span>
                    {!item.visible && (
                      <span className="inline-flex items-center gap-1">
                        <EyeOff className="h-3.5 w-3.5" /> 숨김
                      </span>
                    )}
                  </div>
                  <div className="mt-1 font-semibold text-slate-800">{item.title}</div>
                  <div className="mt-0.5 truncate text-xs text-slate-500">{item.subtitle}</div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </>
  );
}
