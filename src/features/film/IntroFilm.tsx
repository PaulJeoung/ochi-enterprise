import { useEffect, useRef, useState } from 'react';
import { PHOTOS, type PhotoKey } from '../../data/photos';
import { useLang, type Lang } from '../../i18n/LanguageContext';
import { markFilmSeen } from './filmStorage';

/** public/film/index.html이 보내는 신호 */
type FilmMessage = {
  source: 'ochi-film';
  type: 'alive' | 'ready' | 'close' | 'fail';
  lang: Lang;
};

const START_TIMEOUT = 10_000; // 영상 페이지가 응답하지 않으면 홈페이지로
const READY_TIMEOUT = 45_000; // 느린 회선에서 로딩이 끝나지 않으면 홈페이지로
const FADE_MS = 700;

function filmUrl(): string {
  const params = new URLSearchParams();
  (Object.keys(PHOTOS) as PhotoKey[]).forEach((key) => {
    const src = PHOTOS[key];
    if (src) params.set(key, src);
  });
  return `/film/index.html?${params}`;
}

/** 홈페이지 위를 덮는 소개 영상. 끝나거나 건너뛰면 서서히 사라진 뒤 onClose 호출 */
export default function IntroFilm({ onClose }: { onClose: () => void }) {
  const { t, setLang } = useLang();
  const frameRef = useRef<HTMLIFrameElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const [src] = useState(filmUrl);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const leave = () => setLeaving(true);
    let timer = window.setTimeout(leave, START_TIMEOUT);

    const onMessage = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.source !== frameRef.current?.contentWindow) return;
      const data = e.data as FilmMessage | null;
      if (data?.source !== 'ochi-film') return;

      window.clearTimeout(timer);
      if (data.type === 'alive') {
        timer = window.setTimeout(leave, READY_TIMEOUT);
      } else if (data.type === 'ready') {
        markFilmSeen();
      } else {
        markFilmSeen();
        if (data.type === 'close') setLang(data.lang);
        leave();
      }
    };
    window.addEventListener('message', onMessage);

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('message', onMessage);
      document.body.style.overflow = prevOverflow;
    };
  }, [setLang]);

  useEffect(() => {
    if (!leaving) return;
    const id = window.setTimeout(() => onCloseRef.current(), FADE_MS);
    return () => window.clearTimeout(id);
  }, [leaving]);

  return (
    <div
      className={`fixed inset-0 z-[60] bg-[#0b1a2b] transition-opacity duration-700 ${
        leaving ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
    >
      <iframe
        ref={frameRef}
        src={src}
        title={t({ ko: '오치상사 소개 영상', en: 'OCHI GLOBAL introduction film' })}
        onLoad={() => frameRef.current?.focus()}
        className="h-full w-full border-0"
      />
    </div>
  );
}
