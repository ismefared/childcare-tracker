import { NavLink } from 'react-router-dom';
import {
  ChevronLeft,
  ChevronRight,
  FileText,
  HeartPulse,
  History,
  LayoutDashboard,
  Pill,
  Settings,
  TrendingUp,
  Users,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/i18n';
import { cn } from '@/utils/cn';

export function AppSidebar({
  collapsed,
  onToggle,
}: {
  collapsed: boolean;
  onToggle: () => void;
}) {
  const { nav, app, common, a11y, t } = useI18n();
  const items = [
    { to: '/', label: nav.dashboard, icon: LayoutDashboard, end: true },
    { to: '/children', label: nav.children, icon: Users },
    { to: '/growth', label: nav.growth, icon: TrendingUp },
    { to: '/medication', label: nav.medication, icon: Pill },
    { to: '/history', label: nav.history, icon: History },
    { to: '/reports', label: nav.reports, icon: FileText },
    { to: '/settings', label: nav.settings, icon: Settings },
  ];

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    cn(
      'group relative flex min-h-11 items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors',
      isActive
        ? 'bg-primary-50 text-primary-dark dark:bg-primary-100 dark:text-primary'
        : 'text-text-secondary hover:bg-surface-secondary hover:text-text-primary',
    );

  return (
    <aside
      className={cn(
        'sticky top-0 hidden h-screen shrink-0 flex-col border-r border-border bg-surface p-3 transition-[width] duration-200 lg:flex',
        collapsed ? 'w-[84px]' : 'w-[260px]',
      )}
    >
      <div className={cn('mb-6 flex items-center gap-3 px-1.5 pt-1', collapsed && 'justify-center')}>
        <div
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-contrast shadow-sm"
          aria-hidden="true"
        >
          <HeartPulse className="h-5 w-5" />
        </div>
        {!collapsed ? (
          <div className="min-w-0">
            <p className="truncate text-[15px] font-bold tracking-tight">{app.shortName}</p>
            <p className="truncate text-[11px] text-text-secondary">{app.localOnly}</p>
          </div>
        ) : null}
      </div>

      <nav aria-label={a11y.primaryNav} className="flex flex-1 flex-col gap-1">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={linkClass}
              title={collapsed ? item.label : undefined}
            >
              {({ isActive }) => (
                <>
                  {isActive ? (
                    <span
                      className="absolute left-0 top-1/2 h-6 w-1 -translate-y-1/2 rounded-r-full bg-primary"
                      aria-hidden="true"
                    />
                  ) : null}
                  <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                  <span className={cn('truncate', collapsed && 'visually-hidden')}>{item.label}</span>
                </>
              )}
            </NavLink>
          );
        })}
      </nav>

      <div className="mt-4 border-t border-border pt-3">
        {!collapsed ? (
          <div className="mb-2 rounded-xl bg-primary-50 px-3 py-2.5 text-xs leading-relaxed text-text-secondary dark:bg-primary-100">
            <p className="font-semibold text-primary-dark dark:text-primary">{t('Local-first records')}</p>
            <p className="mt-0.5">{t('Your data stays on this device.')}</p>
          </div>
        ) : null}
        <Button
          variant="ghost"
          size="sm"
          className={cn('w-full', collapsed ? 'justify-center px-0' : 'justify-start')}
          onClick={onToggle}
          aria-label={collapsed ? t('Expand sidebar') : t('Collapse sidebar')}
        >
          {collapsed ? (
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          ) : (
            <>
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              <span>{common.collapse}</span>
            </>
          )}
        </Button>
      </div>
    </aside>
  );
}
