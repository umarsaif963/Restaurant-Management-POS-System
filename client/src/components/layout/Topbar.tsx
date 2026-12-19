import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ChevronDown, LogOut, Menu, ShieldCheck, UserRound } from 'lucide-react';
import { APP_BASE_PATH, APP_NAME, NAV_SECTIONS } from '@/constants/routes';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { toggleSidebar } from '@/store/slices/uiSlice';
import { useLogoutMutation } from '@/store/api/authApi';
import { Spinner } from '@/components/ui/Spinner';
import { getInitials } from '@/utils/user';

function matchesPath(item: { to: string; end?: boolean }, pathname: string): boolean {
  return item.end ? pathname === item.to : pathname.startsWith(item.to);
}

export function Topbar() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const user = useAppSelector((state) => state.auth.user);
  const [logout, { isLoading: loggingOut }] = useLogoutMutation();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const activeItem = NAV_SECTIONS.flatMap((section) => section.items).find((item) =>
    matchesPath(item, location.pathname),
  );

  // Close the dropdown on route change and whenever the pointer goes down
  // outside of it. Escape mirrors the usual menu behaviour.
  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname, location.hash]);

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen]);

  async function handleLogout() {
    setMenuOpen(false);
    try {
      await logout().unwrap();
    } catch {
      // local state is cleared regardless so the user can sign back in
    }
    navigate('/', { replace: true });
  }

  function goToProfile() {
    setMenuOpen(false);
    navigate(`${APP_BASE_PATH}/profile`);
  }

  function goToSecurity() {
    setMenuOpen(false);
    navigate(`${APP_BASE_PATH}/profile#account-security`);
  }

  return (
    <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center justify-between gap-3 border-b border-slate-200/70 bg-white/95 px-4 backdrop-blur md:px-6">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={() => dispatch(toggleSidebar())}
          className="rounded-lg p-2 text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 md:hidden"
          aria-label="Toggle navigation"
        >
          <Menu className="h-5 w-5" />
        </button>
        <h2 className="truncate text-sm font-semibold tracking-tight text-slate-800 md:text-[15px]">
          {activeItem?.label ?? (user?.restaurantName?.trim() || APP_NAME)}
        </h2>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        {user ? (
          <div className="relative" ref={menuRef}>
            <button
              type="button"
              onClick={() => setMenuOpen((open) => !open)}
              className="flex items-center gap-2.5 rounded-xl px-1.5 py-1.5 text-left transition hover:bg-slate-100/80 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40"
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              aria-label="Account menu"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-600 text-xs font-bold text-white shadow-sm ring-1 ring-brand-700/20">
                {getInitials(user.name)}
              </span>
              <span className="hidden max-w-[170px] truncate text-sm font-semibold tracking-tight text-slate-800 sm:block">
                {user.name}
              </span>
              <ChevronDown
                className={`h-4 w-4 shrink-0 text-slate-400 transition-transform duration-150 ${
                  menuOpen ? 'rotate-180 text-slate-600' : ''
                }`}
                aria-hidden="true"
              />
            </button>

            {menuOpen && (
              <div
                role="menu"
                aria-label="Account menu"
                className="absolute right-0 top-full z-50 mt-2 w-64 origin-top-right animate-scale-in overflow-hidden rounded-xl border border-slate-200/80 bg-white p-1.5 shadow-pop"
              >
                <div className="border-b border-slate-100 px-3 pb-2.5 pt-1.5">
                  <p className="truncate text-sm font-semibold tracking-tight text-slate-900">
                    {user.name}
                  </p>
                  <p className="truncate text-xs text-slate-500">{user.email}</p>
                </div>

                <div className="py-1.5">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={goToProfile}
                    className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 hover:text-slate-900"
                  >
                    <UserRound className="h-4 w-4 text-slate-400" aria-hidden="true" />
                    My Profile
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={goToSecurity}
                    className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 hover:text-slate-900"
                  >
                    <ShieldCheck className="h-4 w-4 text-slate-400" aria-hidden="true" />
                    Account Security
                  </button>
                </div>

                <div className="border-t border-slate-100 pt-1.5">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={handleLogout}
                    disabled={loggingOut}
                    className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-red-600 transition hover:bg-red-50 disabled:opacity-60"
                  >
                    {loggingOut ? (
                      <Spinner className="h-4 w-4" />
                    ) : (
                      <LogOut className="h-4 w-4" aria-hidden="true" />
                    )}
                    Sign Out
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : (
          <span className="h-9 w-9 animate-pulse rounded-full bg-slate-200" aria-hidden="true" />
        )}
      </div>
    </header>
  );
}
