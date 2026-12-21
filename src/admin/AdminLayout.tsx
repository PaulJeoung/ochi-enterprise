import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { Briefcase, ExternalLink, FolderOpen, LayoutDashboard, LogOut, Megaphone, MessageSquareText, ShieldCheck, type LucideIcon } from 'lucide-react';
import { adminApi } from './api';
import { useAdminAuth } from './authContext';

const MENU: { to: string; label: string; icon: LucideIcon; badge?: boolean }[] = [
  { to: '/admin', label: '대시보드', icon: LayoutDashboard },
  { to: '/admin/inquiries', label: '문의·견적', icon: MessageSquareText, badge: true },
  { to: '/admin/notices', label: '공지사항', icon: Megaphone },
  { to: '/admin/portfolio', label: '제작 사례', icon: Briefcase },
  { to: '/admin/files', label: '파일', icon: FolderOpen },
  { to: '/admin/audit', label: '보안 로그', icon: ShieldCheck },
];

/** 신규 문의 수: 화면 이동 시와 1분마다 갱신 */
function useNewInquiryCount(): number {
  const { pathname } = useLocation();
  const [count, setCount] = useState(0);
  useEffect(() => {
    let alive = true;
    const load = () =>
      adminApi<{ count: number }>('/inquiries/new-count')
        .then((r) => alive && setCount(r.count))
        .catch(() => undefined);
    load();
    const timer = setInterval(load, 60_000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [pathname]);
  return count;
}

export default function AdminLayout() {
  const { username, logout } = useAdminAuth();
  const newCount = useNewInquiryCount();

  return (
    <div className="min-h-screen bg-slate-50 md:flex">
      <aside className="bg-ochi-navy-800 text-white md:sticky md:top-0 md:h-screen md:w-56 md:shrink-0">
        <div className="flex items-center justify-between px-5 py-4 md:block">
          <Link to="/admin" className="block">
            <div className="text-sm font-bold">오치상사</div>
            <div className="text-xs text-ochi-navy-200">관리자</div>
          </Link>
        </div>
        <nav className="flex gap-1 overflow-x-auto px-2 pb-2 md:flex-col md:overflow-visible md:pb-0">
          {MENU.map(({ to, label, icon: Icon, badge }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/admin'}
              className={({ isActive }) =>
                `flex shrink-0 items-center gap-2.5 rounded px-3 py-2 text-sm transition ${
                  isActive ? 'bg-white/15 font-semibold text-white' : 'text-ochi-navy-100 hover:bg-white/10'
                }`
              }
            >
              <Icon className="h-4 w-4" />
              {label}
              {badge && newCount > 0 && (
                <span className="ml-auto rounded-full bg-ochi-amber-500 px-1.5 text-xs font-bold text-ochi-amber-900">{newCount}</span>
              )}
            </NavLink>
          ))}
        </nav>
      </aside>

      <div className="min-w-0 flex-1">
        <header className="flex items-center justify-end gap-4 border-b border-slate-200 bg-white px-6 py-3 text-sm">
          <a href="/" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-slate-500 hover:text-ochi-navy-600">
            홈페이지 <ExternalLink className="h-3.5 w-3.5" />
          </a>
          <span className="text-slate-400">|</span>
          <span className="text-slate-600">{username}</span>
          <button type="button" onClick={() => void logout()} className="inline-flex items-center gap-1 text-slate-500 hover:text-red-600">
            <LogOut className="h-4 w-4" /> 로그아웃
          </button>
        </header>
        <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
