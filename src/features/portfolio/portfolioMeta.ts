import { BookOpen, Briefcase, Chrome, Globe, Instagram, Puzzle, Smartphone, Youtube, type LucideIcon } from 'lucide-react';
import type { L } from '../../i18n/LanguageContext';
import type { PortfolioCategory, PortfolioLinkType } from '../../types/portfolio';

export const CATEGORY_META: Record<PortfolioCategory, { label: L; icon: LucideIcon }> = {
  APP: { label: { ko: '앱', en: 'Apps' }, icon: Smartphone },
  WEB: { label: { ko: '웹 서비스', en: 'Web services' }, icon: Globe },
  TOOL: { label: { ko: '프로그램', en: 'Tools' }, icon: Puzzle },
  PROJECT: { label: { ko: 'IT 공급 프로젝트', en: 'IT projects' }, icon: Briefcase },
};

export const LINK_META: Record<PortfolioLinkType, { label: L; icon: LucideIcon }> = {
  web: { label: { ko: '사이트 바로가기', en: 'Visit site' }, icon: Globe },
  playstore: { label: { ko: 'Google Play', en: 'Google Play' }, icon: Smartphone },
  chrome: { label: { ko: 'Chrome 웹 스토어', en: 'Chrome Web Store' }, icon: Chrome },
  instagram: { label: { ko: '인스타그램', en: 'Instagram' }, icon: Instagram },
  blog: { label: { ko: '블로그 소개글', en: 'Blog post' }, icon: BookOpen },
  youtube: { label: { ko: '유튜브', en: 'YouTube' }, icon: Youtube },
};
