import { Link, useParams } from 'react-router-dom';
import { ArrowRight, Check, ExternalLink, List } from 'lucide-react';
import PageHeader from '../components/ui/PageHeader';
import { PortfolioCover } from '../features/portfolio/PortfolioCard';
import { CATEGORY_META, LINK_META } from '../features/portfolio/portfolioMeta';
import { usePortfolio } from '../features/portfolio/usePortfolio';
import { usePageMeta } from '../hooks/usePageMeta';
import { useLang } from '../i18n/LanguageContext';
import { hostOf } from '../lib/link';

export default function PortfolioDetail() {
  const { t } = useLang();
  const { id } = useParams();
  const { status, items } = usePortfolio();
  const item = items.find((i) => i.id === id);

  usePageMeta(
    item ? { ko: item.title, en: item.title } : { ko: '제작 사례', en: 'Portfolio' },
    item ? { ko: item.summary.slice(0, 120), en: item.summary.slice(0, 120) } : { ko: '오치상사 제작 사례', en: 'OCHI GLOBAL portfolio' },
  );

  return (
    <>
      <PageHeader title={{ ko: '제작 사례', en: 'Portfolio' }} subtitle={{ ko: '직접 기획·개발한 앱, 웹 서비스, 프로그램과 IT 공급 프로젝트입니다.', en: 'Apps, web services, tools and IT projects we have planned and built.' }} />

      <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
        {status === 'loading' && <p className="py-16 text-center text-sm text-slate-400">{t({ ko: '불러오는 중…', en: 'Loading…' })}</p>}

        {status !== 'loading' && !item && (
          <p className="py-16 text-center text-sm text-slate-500">{t({ ko: '해당 제작 사례를 찾을 수 없습니다.', en: "We couldn't find that project." })}</p>
        )}

        {item && (
          <article className="border-t-2 border-ochi-navy-600 pt-8">
            <div className="grid gap-8 lg:grid-cols-5">
              <PortfolioCover item={item} className="aspect-[16/9] w-full rounded lg:col-span-2 lg:aspect-[4/3]" />

              <header className="lg:col-span-3">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-semibold text-ochi-amber-600">{t(CATEGORY_META[item.category].label)}</span>
                  {item.period && <span className="text-slate-400">· {item.period}</span>}
                </div>
                <h2 className="mt-2 text-2xl font-bold leading-snug text-ochi-navy-800">{item.title}</h2>
                {item.subtitle && <p className="mt-1 text-sm font-medium text-slate-500">{item.subtitle}</p>}
                <p className="mt-4 text-sm leading-relaxed text-slate-700 sm:text-base">{item.summary}</p>

                {item.tags.length > 0 && (
                  <ul className="mt-4 flex flex-wrap gap-1.5">
                    {item.tags.map((tag) => (
                      <li key={tag} className="rounded bg-ochi-navy-50 px-2 py-0.5 text-xs text-ochi-navy-600">
                        {tag}
                      </li>
                    ))}
                  </ul>
                )}

                {item.links.length > 0 && (
                  <div className="mt-6 flex flex-wrap gap-2">
                    {item.links.map((link, i) => {
                      const { icon: LinkIcon, label: linkLabel } = LINK_META[link.type];
                      return (
                        <a
                          key={link.url}
                          href={link.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          title={hostOf(link.url)}
                          className={`inline-flex items-center gap-2 rounded px-4 py-2.5 text-sm font-semibold ${
                            i === 0
                              ? 'bg-ochi-amber-500 text-ochi-amber-900 hover:bg-ochi-amber-400'
                              : 'border border-slate-300 text-slate-700 hover:border-ochi-navy-500 hover:text-ochi-navy-600'
                          }`}
                        >
                          <LinkIcon className="h-4 w-4" aria-hidden="true" />
                          {link.label || t(linkLabel)}
                          <ExternalLink className="h-3.5 w-3.5 opacity-70" aria-hidden="true" />
                        </a>
                      );
                    })}
                  </div>
                )}
              </header>
            </div>

            {item.features.length > 0 && (
              <section className="mt-10">
                <h3 className="text-lg font-bold text-ochi-navy-800">{t({ ko: '주요 기능', en: 'Key features' })}</h3>
                <ul className="mt-4 grid gap-3 sm:grid-cols-2">
                  {item.features.map((f) => (
                    <li key={f} className="flex items-start gap-2 rounded border border-slate-200 p-3 text-sm leading-relaxed text-slate-700">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-ochi-amber-500" aria-hidden="true" />
                      {f}
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <div className="mt-10 flex flex-col items-start justify-between gap-4 rounded bg-ochi-navy-800 px-6 py-6 text-white sm:flex-row sm:items-center">
              <p className="text-sm sm:text-base">{t({ ko: '비슷한 앱·웹 서비스나 프로그램이 필요하신가요?', en: 'Need a similar app, web service or tool?' })}</p>
              <Link
                to="/contact?division=IT"
                className="inline-flex shrink-0 items-center gap-2 rounded bg-ochi-amber-500 px-5 py-2.5 text-sm font-semibold text-ochi-amber-900 hover:bg-ochi-amber-400"
              >
                {t({ ko: '제작 문의하기', en: 'Request a quote' })} <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </article>
        )}

        <div className="mt-8 flex justify-center border-t border-slate-200 pt-6">
          <Link to="/portfolio" className="inline-flex items-center gap-2 rounded border border-slate-300 px-5 py-2 text-sm text-slate-700 hover:bg-slate-50">
            <List className="h-4 w-4" /> {t({ ko: '목록으로', en: 'Back to list' })}
          </Link>
        </div>
      </div>
    </>
  );
}
