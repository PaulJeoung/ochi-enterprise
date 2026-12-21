# 오치상사 (OCHI GLOBAL) 홈페이지

원자재 수입·납품, 국내 제품 소싱·수출, IT 공급·운영을 소개하고 온라인 견적 문의를 받는 회사 홈페이지입니다. (한/영 지원)

## 사업 영역
1. **원자재 수입·납품** — 네오디뮴 맥세이프 자석, 모터용 페라이트 자석, 실리콘 소재
2. **국내 제품 소싱** — 한인 사업자 대상 카페·베이커리 부자재 수출·공급
3. **IT 공급·운영** — 앱·홈페이지 제작, SW 기업 SI/SM 인력 소싱·공급

## 기술 스택
React 18 · TypeScript · Vite 5 · Tailwind CSS 3 · React Router 6 · EmailJS · lucide-react

## 실행
```bash
npm install
npm run dev        # http://localhost:5164
npm run typecheck  # 타입 검사
npm run build      # dist/ 생성
```

## 운영 문서
- [API 서버 운영 가이드](docs/server-setup.md) — 사무실 PC의 API 서버(pm2), Cloudflare Tunnel, Render 연동, 월간 백업·복원, 관리자 계정
- [데이터 편집 가이드](docs/data-guide.md) — 공지·팝업(`public/data/notices.json`), 회사정보(`public/data/site.json`), 제작 사례(`public/data/portfolio.json`), 사진 교체
- [설정·배포 가이드](docs/setup-guide.md) — 환경 변수, EmailJS, 배포, 검색 등록

공지·제작 사례·문의·파일은 관리자 화면(`/admin`)에서 관리합니다. API 서버(`VITE_API_BASE_URL`)가 없거나 응답하지 않으면 `public/data/*.json`을 대신 사용합니다.

## 구조
```text
public/data/        notices.json, site.json, portfolio.json (API 서버가 없을 때의 대체 데이터)
server/             API 서버 (Express + PostgreSQL, pm2로 사무실 PC에서 실행)
src/
  admin/            관리자 화면 (/admin, 별도 번들): 대시보드, 문의·견적, 공지, 제작 사례, 파일
  pages/            Home, About, Business, PortfolioList, PortfolioDetail, NoticeList, NoticeDetail, Contact, NotFound
  layouts/          Header(+서브바), Footer, MobileQuickBar, SiteLayout
  features/         notice(목록 로딩·팝업), portfolio(제작 사례), contact(문의 폼), site(회사정보 로딩)
  components/ui/    Modal, PageHeader, Photo, SectionTitle, SmartLink
  data/             사업영역·메뉴·문의 항목·사진 정의
  lib/              API 호출(JSON 대체), 공지 검증/필터, 팝업 숨김 저장, 날짜(KST)
  services/         email.ts EmailJS 발송, inquiry.ts 문의 저장
  i18n/             한/영 전환
```
