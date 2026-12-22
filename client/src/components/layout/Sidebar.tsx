import { Link, NavLink } from 'react-router-dom';
import { X } from 'lucide-react';
import type { Permission } from '@restaurant/shared';
import { APP_NAME, APP_BASE_PATH, NAV_SECTIONS, type NavSection } from '@/constants/routes';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { closeSidebar } from '@/store/slices/uiSlice';
import { OrderRailMark } from '@/components/brand/OrderRailMark';

const ENV_LABEL = import.meta.env.DEV ? 'Development' : 'Production';

function isAllowed(
  required: Permission[] | undefined,
  granted: readonly Permission[] | undefined,
): boolean {
  if (!required || required.length === 0) return true;
  if (!granted) return false;
  return required.some((permission) => granted.includes(permission));
}

function visibleSections(granted?: readonly Permission[]): NavSection[] {
  return NAV_SECTIONS.filter((section) => isAllowed(section.permissions, granted))
    .map((section) => ({
      ...section,
      items: section.items.filter((item) => isAllowed(item.permissions, granted)),
    }))
    .filter((section) => section.items.length > 0);
}

export function Sidebar() {
  const dispatch = useAppDispatch();
  const sidebarOpen = useAppSelector((state) => state.ui.sidebarOpen);
  const currentUser = useAppSelector((state) => state.auth.user);
  const sections = visibleSections(currentUser?.permissions);
  const restaurantName = currentUser?.restaurantName?.trim() || null;

  const handleNavigate = () => {
    dispatch(closeSidebar());
  };

  return (
    <>
      {sidebarOpen && (
        <button
          type="button"
          aria-label="Close navigation"
          onClick={() => dispatch(closeSidebar())}
          className="fixed inset-0 z-30 bg-forest-950/60 backdrop-blur-[2px] md:hidden"
        />
      )}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-[264px] flex-col border-r border-white/[0.07] bg-forest-950 text-forest-100 transition-transform duration-200 md:static md:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-16 shrink-0 items-center justify-between border-b border-white/[0.07] px-4">
          <Link
            to={APP_BASE_PATH}
            onClick={handleNavigate}
            className="group flex min-w-0 items-center gap-3"
            aria-label={`${APP_NAME} home`}
          >
            <OrderRailMark className="h-9 w-9" />
            <span className="min-w-0 leading-tight">
              <span className="block truncate text-[15px] font-bold tracking-tight text-white">
                {APP_NAME}
              </span>
              {restaurantName && (
                <span
                  className="mt-0.5 block truncate text-[11px] font-medium text-forest-300/65"
                  title={restaurantName}
                >
                  {restaurantName}
                </span>
              )}
            </span>
          </Link>
          <button
            type="button"
            onClick={() => dispatch(closeSidebar())}
            className="rounded-lg p-1.5 text-forest-300/70 transition hover:bg-white/10 hover:text-white md:hidden"
            aria-label="Close sidebar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="scrollbar-forest flex-1 space-y-6 overflow-y-auto px-3 py-5" aria-label="Main navigation">
          {sections.map((section) => (
            <div key={section.title}>
              <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-forest-300/50">
                {section.title}
              </p>
              <ul className="space-y-0.5">
                {section.items.map((item) => (
                  <li key={item.to}>
                    <NavLink
                      to={item.to}
                      end={item.end}
                      onClick={handleNavigate}
                      className={({ isActive }) =>
                        `group flex items-center gap-3 rounded-lg px-3 py-2 text-[13px] font-medium transition-colors ${
                          isActive
                            ? 'bg-clay-500 text-white shadow-sm shadow-clay-900/40'
                            : 'text-forest-100/70 hover:bg-white/[0.06] hover:text-white'
                        }`
                      }
                    >
                      {({ isActive }) => (
                        <>
                          <item.icon
                            className={`h-4 w-4 shrink-0 transition-colors ${
                              isActive
                                ? 'text-white'
                                : 'text-forest-300/60 group-hover:text-clay-200'
                            }`}
                          />
                          <span className="truncate">{item.label}</span>
                        </>
                      )}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>

        <div className="shrink-0 border-t border-white/[0.07] p-3">
          <div className="rounded-xl border border-white/[0.07] bg-white/[0.04] px-3 py-2.5">
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-forest-300/50">
              Environment
            </p>
            <p className="mt-1 flex items-center gap-2 text-xs font-medium text-forest-100">
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  import.meta.env.DEV ? 'bg-amber-400' : 'bg-emerald-400'
                }`}
                aria-hidden="true"
              />
              {ENV_LABEL}
            </p>
          </div>
        </div>
      </aside>
    </>
  );
}
