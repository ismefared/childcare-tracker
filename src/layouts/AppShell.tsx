import { useEffect, useRef, useState } from 'react';
import { Outlet } from 'react-router-dom';
import { RefreshCw } from 'lucide-react';
import { AppHeader } from '@/components/layout/AppHeader';
import { AppSidebar } from '@/components/layout/AppSidebar';
import { MobileNavigation } from '@/components/layout/MobileNavigation';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/i18n';

const SIDEBAR_KEY = 'childcare.sidebarCollapsed';

function readCollapsed(): boolean {
  try {
    return window.localStorage.getItem(SIDEBAR_KEY) === '1';
  } catch {
    return false;
  }
}

export function AppShell() {
  const { t, a11y } = useI18n();
  const [collapsed, setCollapsed] = useState(readCollapsed);
  const [needRefresh, setNeedRefresh] = useState(false);
  const [offlineReady, setOfflineReady] = useState(false);
  const updateRef = useRef<((reload?: boolean) => Promise<void>) | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(SIDEBAR_KEY, collapsed ? '1' : '0');
    } catch {
      // UI preference persistence is best-effort.
    }
  }, [collapsed]);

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

  return (
    <div className="min-h-screen bg-background lg:flex">
      <a
        href="#main-content"
        className="visually-hidden focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-primary focus:px-3 focus:py-2 focus:text-primary-contrast"
      >
        {a11y.skipToContent}
      </a>

      <AppSidebar collapsed={collapsed} onToggle={() => setCollapsed((value) => !value)} />

      <div className="flex min-h-screen min-w-0 flex-1 flex-col">
        <AppHeader />

        <main
          id="main-content"
          tabIndex={-1}
          className="mx-auto w-full max-w-[1400px] flex-1 px-4 pb-28 pt-5 focus:outline-none sm:px-6 lg:px-8 lg:pb-10 lg:pt-7"
        >
          {needRefresh ? (
            <Alert variant="warning" className="mb-5" title={t('New version available')}>
              <div className="flex flex-wrap items-center gap-2">
                <span>{t('A new version of the application is ready.')}</span>
                <Button
                  size="sm"
                  onClick={() => {
                    void updateRef.current?.(true);
                  }}
                >
                  <RefreshCw className="h-4 w-4" aria-hidden="true" />
                  {t('Reload to update')}
                </Button>
              </div>
            </Alert>
          ) : null}
          {offlineReady ? (
            <Alert variant="success" className="mb-5">
              {t('Application cached. Core features are available offline.')}
            </Alert>
          ) : null}
          <Outlet />
        </main>

        <MobileNavigation />
      </div>
    </div>
  );
}
