import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { useLang } from '../../i18n/LanguageContext';
import type { PortfolioItem } from '../../types/portfolio';
import { CATEGORY_META } from './portfolioMeta';

/** 대표 이미지 또는 카테고리 아이콘 */
export function PortfolioCover({ item, className = '' }: { item: PortfolioItem; className?: string }) {
  const Icon = CATEGORY_META[item.category].icon;
  return (
    <div className={`relative overflow-hidden ${className}`}>
      {item.image ? (
        <img src={item.image} alt={item.title} loading="lazy" className="h-full w-full object-cover" />
      ) : (
        <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-ochi-navy-600 to-ochi-navy-800" aria-hidden="true">
          {!item.logo && <Icon className="h-12 w-12 text-ochi-amber-400" strokeWidth={1.5} />}
        </div>
      )}
      {item.logo && (
        <span className="absolute bottom-3 left-3 rounded bg-white/95 px-3 py-2 shadow-sm">
          <img src={item.logo} alt="" className="h-6 w-auto" />
        </span>
      )}
    </div>
  );
}

export default function PortfolioCard({ item }: { item: PortfolioItem }) {
  const { t } = useLang();
  return (
    <Link
      to={`/portfolio/${item.id}`}
      className="group flex flex-col overflow-hidden rounded border border-slate-200 bg-white transition-shadow hover:shadow-md"
    >
      <PortfolioCover item={item} className="aspect-[16/9] w-full" />
      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-ochi-amber-600">{t(CATEGORY_META[item.category].label)}</span>
          {item.period && <span className="text-slate-400">{item.period}</span>}
        </div>
        <h3 className="mt-2 text-lg font-bold text-ochi-navy-800 group-hover:text-ochi-navy-500">{item.title}</h3>
        {item.subtitle && <p className="mt-0.5 text-sm text-slate-500">{item.subtitle}</p>}
        <p className="mt-3 line-clamp-3 text-sm leading-relaxed text-slate-600">{item.summary}</p>
        {item.tags.length > 0 && (
          <ul className="mt-4 flex flex-wrap gap-1.5">
            {item.tags.map((tag) => (
              <li key={tag} className="rounded bg-ochi-navy-50 px-2 py-0.5 text-xs text-ochi-navy-600">
                {tag}
              </li>
            ))}
          </ul>
        )}
        <span className="mt-auto inline-flex items-center gap-1 pt-4 text-sm font-semibold text-ochi-navy-600">
          {t({ ko: '자세히 보기', en: 'Learn more' })} <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
        </span>
      </div>
    </Link>
  );
}
