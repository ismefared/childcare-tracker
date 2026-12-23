import { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import {
  ChevronLeft,
  ChevronRight,
  FileText,
  History,
  LayoutDashboard,
  Moon,
  Pill,
  RefreshCw,
  Settings,
  Sun,
  TrendingUp,
  Users,
} from 'lucide-react';
import { useTheme } from '@/app/providers/ThemeProvider';
import { useSelectedChild } from '@/app/providers/SelectedChildProvider';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/i18n';
import { cn } from '@/utils/cn';

type NavItem = {
  to: string;
  label: string;
  icon: typeof LayoutDashboard;
  end?: boolean;
};

export function AppShell() {
  const i18n = useI18n();
  const { theme, toggleTheme } = useTheme();
  const { children, selectedChildId, setSelectedChildId } = useSelectedChild();
  const [collapsed, setCollapsed] = useState(false);
  const [needRefresh, setNeedRefresh] = useState(false);
  const [offlineReady, setOfflineReady] = useState(false);
  const updateRef = useRef<((reload?: boolean) => Promise<void>) | null>(null);

  useEffect(() => {
    let active = true;
    import('virtual:pwa-register')
      .then(({ registerSW }) => {
        if (!active) return;
        const update = registerSW({
          immediate: true,
          onNeedRefresh() {
            setNeedRefresh(true);
          },
          onOfflineReady() {
            setOfflineReady(true);
          },
        });
        updateRef.current = update;
      })
      .catch(() => {
        // PWA registration is unavailable outside a production build.
      });
    return () => {
      active = false;
    };
  }, []);

  const desktopNav: NavItem[] = [
    { to: '/', label: i18n.nav.dashboard, icon: LayoutDashboard, end: true },
    { to: '/children', label: i18n.nav.children, icon: Users },
    { to: '/growth', label: i18n.nav.growth, icon: TrendingUp },
    { to: '/medication', label: i18n.nav.medication, icon: Pill },
    { to: '/history', label: i18n.nav.history, icon: History },
    { to: '/reports', label: i18n.nav.reports, icon: FileText },
    { to: '/settings', label: i18n.nav.settings, icon: Settings },
  ];

  const mobileNav: NavItem[] = desktopNav.filter((item) =>
    ['/', '/children', '/medication', '/history', '/settings'].includes(item.to),
  );

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    cn(
      'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors',
      isActive
        ? 'bg-secondary text-primary-dark dark:text-primary'
        : 'text-text-secondary hover:bg-surface-muted hover:text-text-primary',
    );

  return (
    <div className="min-h-screen bg-background lg:flex">
      <a
        href="#main-content"
        className="visually-hidden focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-primary focus:px-3 focus:py-2 focus:text-primary-contrast"
      >
        {i18n.a11y.skipToContent}
      </a>

      <aside
        className={cn(
          'sticky top-0 hidden h-screen shrink-0 flex-col border-r border-border bg-surface p-3 lg:flex',
          collapsed ? 'w-20' : 'w-60',
        )}
      >
        <div className="mb-4 flex items-center gap-2 px-1">
          <div
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary text-sm font-bold text-primary-contrast"
            aria-hidden="true"
          >
            CC
          </div>
          {!collapsed ? (
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">{i18n.app.shortName}</p>
              <p className="truncate text-xs text-text-secondary">Local-first records</p>
            </div>
          ) : null}
        </div>

        <nav aria-label="Primary" className="flex flex-1 flex-col gap-1">
          {desktopNav.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={linkClass}
                title={collapsed ? item.label : undefined}
              >
                <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span className={cn(collapsed && 'visually-hidden')}>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <Button
          variant="ghost"
          size="sm"
          className="mt-2 justify-start"
          onClick={() => setCollapsed((value) => !value)}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {collapsed ? (
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          ) : (
            <>
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              <span>Collapse</span>
            </>
          )}
        </Button>
      </aside>

      <div className="flex min-h-screen min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex min-h-14 items-center gap-2 border-b border-border bg-background/95 px-3 py-2 backdrop-blur sm:px-4">
          <div className="flex items-center gap-2 lg:hidden">
            <div
              className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-xs font-bold text-primary-contrast"
              aria-hidden="true"
            >
              CC
            </div>
            <span className="text-sm font-semibold">{i18n.app.shortName}</span>
          </div>

          <div className="ml-auto flex items-center gap-2">
            {children.length > 0 ? (
              <label className="flex items-center gap-2">
                <span className="visually-hidden">Selected child</span>
                <select
                  className="min-h-10 max-w-40 rounded-xl border border-border bg-surface px-2 py-1 text-sm text-text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:max-w-56"
                  value={selectedChildId}
                  onChange={(event) => setSelectedChildId(event.target.value)}
                >
                  {children.map((child) => (
                    <option key={child.id} value={child.id}>
                      {child.name}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            <Button
              variant="ghost"
              size="icon"
              onClick={toggleTheme}
              aria-label={i18n.a11y.toggleTheme}
              title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            >
              {theme === 'dark' ? (
                <Sun className="h-5 w-5" aria-hidden="true" />
              ) : (
                <Moon className="h-5 w-5" aria-hidden="true" />
              )}
            </Button>
          </div>
        </header>

        <main
          id="main-content"
          className="mx-auto w-full max-w-6xl flex-1 px-3 pb-28 pt-4 sm:px-4 lg:pb-8"
        >
          {needRefresh ? (
            <Alert variant="warning" className="mb-4" title="New version available">
              <div className="flex flex-wrap items-center gap-2">
                <span>A new version of the application is ready.</span>
                <Button
                  size="sm"
                  onClick={() => {
                    void updateRef.current?.(true);
                  }}
                >
                  <RefreshCw className="h-4 w-4" aria-hidden="true" />
                  Reload to update
                </Button>
              </div>
            </Alert>
          ) : null}
          {offlineReady ? (
            <Alert variant="success" className="mb-4">
              Application cached. Core features are available offline.
            </Alert>
          ) : null}
          <Outlet />
        </main>

        <nav
          aria-label="Primary mobile navigation"
          className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden"
        >
          <ul className="grid grid-cols-5">
            {mobileNav.map((item) => {
              const Icon = item.icon;
              return (
                <li key={item.to}>
                  <NavLink
                    to={item.to}
                    end={item.end}
                    className={({ isActive }) =>
                      cn(
                        'flex min-h-14 flex-col items-center justify-center gap-1 px-1 py-2 text-[11px] font-medium',
                        isActive ? 'text-primary' : 'text-text-secondary',
                      )
                    }
                  >
                    <Icon className="h-5 w-5" aria-hidden="true" />
                    <span>{item.label}</span>
                  </NavLink>
                </li>
              );
            })}
          </ul>
        </nav>
      </div>
    </div>
  );
}
