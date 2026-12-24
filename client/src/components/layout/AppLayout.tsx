import { useEffect } from 'react';
import { Outlet } from 'react-router-dom';
import { Sidebar } from './Sidebar';
import { Topbar } from './Topbar';
import { Toaster } from '@/components/ui/Toaster';
import { useRealtimeSync } from '@/hooks/useRealtimeSync';
import { useAppSelector } from '@/store/hooks';
import { syncThemeFromServer } from '@/utils/theme';

function RealtimeSync() {
  useRealtimeSync();
  return null;
}

function ThemeSync() {
  const preference = useAppSelector((state) => state.auth.user?.themePreference);
  useEffect(() => {
    syncThemeFromServer(preference);
  }, [preference]);
  return null;
}

export function AppLayout() {
  return (
    <div className="app-shell relative flex h-screen overflow-hidden bg-paper">
      <Sidebar />
      <div className="relative flex min-w-0 flex-1 flex-col">
        <Topbar />
        <main className="flex-1 overflow-y-auto">
          <div className="mx-auto w-full max-w-[1600px] px-4 py-5 md:px-6 md:py-6 lg:px-8">
            <Outlet />
          </div>
        </main>
      </div>
      <Toaster />
      <RealtimeSync />
      <ThemeSync />
    </div>
  );
}
