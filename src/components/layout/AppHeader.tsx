import { Globe2, Moon, Sun } from 'lucide-react';
import { useSelectedChild } from '@/app/providers/SelectedChildProvider';
import { useTheme } from '@/app/providers/ThemeProvider';
import { Button } from '@/components/ui/button';
import { LOCALES, useI18n } from '@/i18n';

export function AppHeader() {
  const { app, a11y, t, locale, setLocale } = useI18n();
  const { theme, toggleTheme } = useTheme();
  const { children, selectedChildId, setSelectedChildId } = useSelectedChild();

  return (
    <header className="sticky top-0 z-30 border-b border-border bg-surface/90 backdrop-blur-md">
      <div className="flex min-h-[60px] items-center gap-2 px-3 py-2 sm:px-5 lg:px-8">
        <div className="flex min-w-0 items-center gap-2.5 lg:hidden">
          <div
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-contrast"
            aria-hidden="true"
          >
            <span className="text-xs font-bold">CC</span>
          </div>
          <span className="truncate text-sm font-bold tracking-tight">{app.shortName}</span>
        </div>

        <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
          {children.length > 0 ? (
            <label className="flex min-w-0 items-center gap-2 rounded-xl border border-border bg-surface-secondary/60 px-2.5 py-1.5">
              <span className="visually-hidden">{t('Selected child')}</span>
              <span
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary-100 text-xs font-bold text-primary-dark dark:text-primary"
                aria-hidden="true"
              >
                {children.find((child) => child.id === selectedChildId)?.name.slice(0, 1).toUpperCase() ?? '?'}
              </span>
              <select
                aria-label={t('Selected child')}
                className="min-h-8 max-w-32 bg-transparent pr-1 text-sm font-medium text-text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:max-w-48"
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

          <label className="relative flex items-center">
            <Globe2
              className="pointer-events-none absolute left-2.5 h-4 w-4 text-text-muted"
              aria-hidden="true"
            />
            <select
              aria-label={t('Select language')}
              className="min-h-10 rounded-xl border border-border bg-surface py-1 pl-8 pr-2 text-xs font-semibold text-text-secondary hover:bg-surface-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              value={locale}
              onChange={(event) => setLocale(event.target.value as 'en' | 'ms')}
            >
              {LOCALES.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.value === 'en' ? 'EN' : 'BM'}
                </option>
              ))}
            </select>
          </label>

          <Button
            variant="ghost"
            size="icon"
            onClick={toggleTheme}
            aria-label={a11y.toggleTheme}
            title={theme === 'dark' ? t('Switch to light theme') : t('Switch to dark theme')}
            className="min-h-10 w-10"
          >
            {theme === 'dark' ? (
              <Sun className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Moon className="h-5 w-5" aria-hidden="true" />
            )}
          </Button>
        </div>
      </div>
    </header>
  );
}
