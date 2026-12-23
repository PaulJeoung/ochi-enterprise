import { FILM_ENABLED, FILM_SKIP_BOTS } from './filmConfig';

const STORAGE_KEY = 'ochi_film_seen';

/** 구글·네이버(Yeti)·다음(Daum)·빙 등 검색 봇, 카카오톡·페이스북 미리보기, 속도 측정 도구 */
const BOT_PATTERN =
  /bot\b|crawl|spider|slurp|yeti|daum\/|kakaotalk-scrap|facebookexternalhit|facebookcatalog|meta-external|google-inspectiontool|googleother|mediapartners-google|bingpreview|lighthouse|headless/i;

/** 봇이나 자동화 브라우저로 보이는지 확인. 일반 브라우저로 위장한 봇은 구분할 수 없음 (CUBOT은 휴대폰 제조사라 제외) */
function isBot(): boolean {
  return navigator.webdriver === true || BOT_PATTERN.test(navigator.userAgent.replace(/cubot/i, ''));
}

/** 소개 영상 자동 재생 여부: 첫 화면(/)에 처음 들어온 방문자에게만, 봇과 '동작 줄이기' 설정은 제외 */
export function shouldAutoPlayFilm(): boolean {
  if (!FILM_ENABLED) return false;
  if (window.location.pathname !== '/') return false;
  if (FILM_SKIP_BOTS && isBot()) return false;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
  try {
    return localStorage.getItem(STORAGE_KEY) === null;
  } catch {
    // 기록할 수 없는 환경에서는 방문할 때마다 나오게 되므로 재생하지 않음
    return false;
  }
}

export function markFilmSeen(): void {
  try {
    localStorage.setItem(STORAGE_KEY, '1');
  } catch {
    // 저장 실패 시 다음 방문에 다시 나올 수 있음
  }
}
