import { useCallback, useEffect, useRef, useState } from 'react';
import { Outlet } from 'react-router-dom';
import Header from './Header';
import Footer from './Footer';
import MobileQuickBar from './MobileQuickBar';
import ScrollManager from './ScrollManager';
import IntroFilm from '../features/film/IntroFilm';
import { FILM_ENABLED } from '../features/film/filmConfig';
import { shouldAutoPlayFilm } from '../features/film/filmStorage';
import NoticePopup from '../features/notice/NoticePopup';

/** 하위 페이지가 useOutletContext로 받는 값 */
export type SiteOutletContext = {
  /** 소개 영상 열기. 영상을 끈 상태(FILM_ENABLED = false)면 undefined */
  onPlayFilm?: () => void;
};

export default function SiteLayout() {
  const [filmOpen, setFilmOpen] = useState(shouldAutoPlayFilm);
  // 공지 팝업은 자동 재생 영상이 끝난 뒤 한 번 뜨고, 영상을 다시 봐도 새로 뜨지 않음
  const [popupReady, setPopupReady] = useState(!filmOpen);
  const siteRef = useRef<HTMLDivElement>(null);
  const openFilm = useCallback(() => setFilmOpen(true), []);
  const onPlayFilm = FILM_ENABLED ? openFilm : undefined;
  const closeFilm = useCallback(() => {
    setFilmOpen(false);
    setPopupReady(true);
  }, []);

  // 영상이 덮고 있는 동안 뒤쪽 홈페이지가 키보드·화면낭독기로 선택되지 않게 함
  useEffect(() => {
    siteRef.current?.toggleAttribute('inert', filmOpen);
  }, [filmOpen]);

  return (
    <>
      <div ref={siteRef} className="flex min-h-screen flex-col pb-14 lg:pb-0">
        <ScrollManager />
        <Header />
        <main className="flex-1">
          <Outlet context={{ onPlayFilm } satisfies SiteOutletContext} />
        </main>
        <Footer onPlayFilm={onPlayFilm} />
        <MobileQuickBar />
      </div>
      {popupReady && <NoticePopup />}
      {filmOpen && <IntroFilm onClose={closeFilm} />}
    </>
  );
}
