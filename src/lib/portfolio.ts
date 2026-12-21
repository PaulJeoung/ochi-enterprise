import type { PortfolioCategory, PortfolioItem, PortfolioLink, PortfolioLinkType } from '../types/portfolio';
import { resolveAssetUrl } from './api';

export const PORTFOLIO_CATEGORIES: PortfolioCategory[] = ['APP', 'WEB', 'TOOL', 'PROJECT'];
const LINK_TYPES: PortfolioLinkType[] = ['web', 'playstore', 'chrome', 'instagram', 'blog', 'youtube'];

type Raw = Record<string, unknown>;
const isObject = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);
const text = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');
const texts = (v: unknown): string[] => (Array.isArray(v) ? v.map(text).filter(Boolean) : []);

function warn(where: string, message: string) {
  console.warn(`[portfolio.json] ${where}: ${message} → 이 항목은 건너뜁니다.`);
}

function parseLinks(raw: unknown): PortfolioLink[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((l): PortfolioLink[] => {
    if (!isObject(l)) return [];
    const type = text(l.type) as PortfolioLinkType;
    const url = text(l.url);
    if (!url || !LINK_TYPES.includes(type)) return [];
    return [{ type, url, label: text(l.label) || undefined }];
  });
}

function parseItem(raw: unknown, index: number): PortfolioItem | null {
  const where = `items[${index}]`;
  if (!isObject(raw)) {
    warn(where, '객체 형식이 아닙니다');
    return null;
  }
  const id = text(raw.id);
  const title = text(raw.title);
  const category = text(raw.category) as PortfolioCategory;
  const error = !id
    ? 'id가 비어 있습니다'
    : !title
      ? 'title이 비어 있습니다'
      : !PORTFOLIO_CATEGORIES.includes(category)
        ? `category는 ${PORTFOLIO_CATEGORIES.join(', ')} 중 하나여야 합니다`
        : null;
  if (error) {
    warn(id || where, error);
    return null;
  }

  return {
    id,
    category,
    title,
    subtitle: text(raw.subtitle),
    period: text(raw.period),
    summary: text(raw.summary),
    features: texts(raw.features),
    tags: texts(raw.tags),
    links: parseLinks(raw.links),
    image: resolveAssetUrl(text(raw.image)),
    logo: resolveAssetUrl(text(raw.logo)),
    visible: typeof raw.visible === 'boolean' ? raw.visible : true,
  };
}

/** portfolio.json 검증. 파일에 적힌 순서가 곧 화면 순서. visible:false와 중복 id는 제외 */
export function parsePortfolio(data: unknown): PortfolioItem[] {
  const list = isObject(data) && Array.isArray(data.items) ? data.items : null;
  if (!list) {
    console.warn('[portfolio.json] 최상위에 "items" 배열이 없습니다.');
    return [];
  }
  const seen = new Set<string>();
  const result: PortfolioItem[] = [];
  list.forEach((raw, i) => {
    const item = parseItem(raw, i);
    if (!item || !item.visible) return;
    if (seen.has(item.id)) {
      warn(item.id, 'id가 중복되었습니다');
      return;
    }
    seen.add(item.id);
    result.push(item);
  });
  return result;
}
