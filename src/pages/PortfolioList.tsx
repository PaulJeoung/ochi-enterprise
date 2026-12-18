import { useSearchParams } from 'react-router-dom';
import PageHeader from '../components/ui/PageHeader';
import PortfolioCard from '../features/portfolio/PortfolioCard';
import { CATEGORY_META } from '../features/portfolio/portfolioMeta';
import { usePortfolio } from '../features/portfolio/usePortfolio';
import { usePageMeta } from '../hooks/usePageMeta';
import { useLang } from '../i18n/LanguageContext';
import { PORTFOLIO_CATEGORIES } from '../lib/portfolio';
import type { PortfolioCategory } from '../types/portfolio';

export default function PortfolioList() {
  const { t } = useLang();
  const { status, items } = usePortfolio();
  const [params, setParams] = useSearchParams();

  usePageMeta(
    { ko: '제작 사례', en: 'Portfolio' },
    { ko: '오치상사가 직접 만든 앱·웹 서비스·프로그램과 IT 공급 프로젝트를 소개합니다.', en: 'Apps, web services, tools and IT projects built by OCHI GLOBAL.' },
  );

  const raw = params.get('category') as PortfolioCategory | null;
  const category = raw && PORTFOLIO_CATEGORIES.includes(raw) ? raw : null;
  const tabs = PORTFOLIO_CATEGORIES.filter((c) => items.some((i) => i.category === c));
  const shown = category ? items.filter((i) => i.category === category) : items;

  const select = (c: PortfolioCategory | null) => setParams(c ? { category: c } : {}, { replace: true });
  const tabClass = (active: boolean) =>
    `rounded-full border px-4 py-1.5 text-sm transition-colors ${
      active ? 'border-ochi-navy-600 bg-ochi-navy-600 font-semibold text-white' : 'border-slate-300 text-slate-600 hover:border-ochi-navy-500 hover:text-ochi-navy-600'
    }`;

  return (
    <>
      <PageHeader
        title={{ ko: '제작 사례', en: 'Portfolio' }}
        subtitle={{ ko: '직접 기획·개발한 앱, 웹 서비스, 프로그램과 IT 공급 프로젝트입니다.', en: 'Apps, web services, tools and IT projects we have planned and built.' }}
      />

      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        {tabs.length > 1 && (
          <div role="tablist" aria-label={t({ ko: '분류', en: 'Category' })} className="mb-8 flex flex-wrap gap-2">
            <button type="button" role="tab" aria-selected={!category} className={tabClass(!category)} onClick={() => select(null)}>
              {t({ ko: '전체', en: 'All' })} <span className="ml-0.5 text-xs opacity-70">{items.length}</span>
            </button>
            {tabs.map((c) => (
              <button key={c} type="button" role="tab" aria-selected={category === c} className={tabClass(category === c)} onClick={() => select(c)}>
                {t(CATEGORY_META[c].label)} <span className="ml-0.5 text-xs opacity-70">{items.filter((i) => i.category === c).length}</span>
              </button>
            ))}
          </div>
        )}

        {status === 'loading' && <p className="py-16 text-center text-sm text-slate-400">{t({ ko: '불러오는 중…', en: 'Loading…' })}</p>}
        {status === 'error' && (
          <p className="py-16 text-center text-sm text-slate-500">{t({ ko: '제작 사례를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.', en: "Couldn't load the portfolio. Please try again later." })}</p>
        )}
        {status === 'ready' && shown.length === 0 && (
          <p className="py-16 text-center text-sm text-slate-500">{t({ ko: '등록된 제작 사례가 없습니다.', en: 'No items yet.' })}</p>
        )}

        {shown.length > 0 && (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {shown.map((item) => (
              <PortfolioCard key={item.id} item={item} />
            ))}
          </div>
        )}
      </div>
    </>
  );
}
