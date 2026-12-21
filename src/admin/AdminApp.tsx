import { useCallback, useEffect, useState } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { adminApi, UNAUTHORIZED_EVENT } from './api';
import AdminLayout from './AdminLayout';
import { AdminAuthContext } from './authContext';
import { Loading } from './ui';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Inquiries from './pages/Inquiries';
import Notices from './pages/Notices';
import NoticeEdit from './pages/NoticeEdit';
import Portfolio from './pages/Portfolio';
import PortfolioEdit from './pages/PortfolioEdit';
import Files from './pages/Files';
import AuditLogs from './pages/AuditLogs';

/** 검색엔진에 관리자 화면이 노출되지 않도록 */
function useNoIndex() {
  useEffect(() => {
    const meta = document.createElement('meta');
    meta.name = 'robots';
    meta.content = 'noindex, nofollow';
    document.head.appendChild(meta);
    const prevTitle = document.title;
    document.title = '오치상사 관리자';
    return () => {
      meta.remove();
      document.title = prevTitle;
    };
  }, []);
}

/** /admin/* 관리자 화면 (홈페이지와 별도 번들로 지연 로드) */
export default function AdminApp() {
  useNoIndex();
  const [user, setUser] = useState<string | null | undefined>(undefined);

  useEffect(() => {
    adminApi<{ username: string }>('/me')
      .then((me) => setUser(me.username))
      .catch(() => setUser(null));
    const onUnauthorized = () => setUser(null);
    window.addEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
  }, []);

  const logout = useCallback(async () => {
    await adminApi('/logout', { method: 'POST' }).catch(() => undefined);
    setUser(null);
  }, []);

  if (user === undefined) return <Loading />;
  if (user === null) return <Login onLogin={setUser} />;

  return (
    <AdminAuthContext.Provider value={{ username: user, logout }}>
      <Routes>
        <Route element={<AdminLayout />}>
          <Route index element={<Dashboard />} />
          <Route path="inquiries" element={<Inquiries />} />
          <Route path="notices" element={<Notices />} />
          <Route path="notices/new" element={<NoticeEdit />} />
          <Route path="notices/:id" element={<NoticeEdit />} />
          <Route path="portfolio" element={<Portfolio />} />
          <Route path="portfolio/new" element={<PortfolioEdit />} />
          <Route path="portfolio/:id" element={<PortfolioEdit />} />
          <Route path="files" element={<Files />} />
          <Route path="audit" element={<AuditLogs />} />
          <Route path="*" element={<Navigate to="/admin" replace />} />
        </Route>
      </Routes>
    </AdminAuthContext.Provider>
  );
}
