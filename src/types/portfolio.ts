export type PortfolioCategory = 'APP' | 'WEB' | 'TOOL' | 'PROJECT';

export type PortfolioLinkType = 'web' | 'playstore' | 'chrome' | 'instagram' | 'blog' | 'youtube';

export type PortfolioLink = {
  type: PortfolioLinkType;
  url: string;
  /** 비우면 링크 종류별 기본 문구 사용 */
  label?: string;
};

export type PortfolioItem = {
  id: string;
  category: PortfolioCategory;
  title: string;
  subtitle: string;
  /** 예: "2026.05 ~ 2026.12", "2026.11 출시" */
  period: string;
  summary: string;
  features: string[];
  tags: string[];
  links: PortfolioLink[];
  /** 대표 이미지 경로 (예: /data/portfolio/gamdori.webp). 비우면 아이콘 카드 */
  image: string;
  /** 고객사·서비스 로고 경로. 있으면 표지 위에 흰 배지로 표시 */
  logo: string;
  visible: boolean;
};
