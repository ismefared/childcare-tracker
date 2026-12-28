import { NavLink } from 'react-router-dom';
import { History, LayoutDashboard, Pill, Settings, Users } from 'lucide-react';
import { useI18n } from '@/i18n';
import { cn } from '@/utils/cn';

export function MobileNavigation() {
  const { nav, a11y } = useI18n();
  const items = [
    { to: '/', label: nav.dashboard, icon: LayoutDashboard, end: true },
    { to: '/children', label: nav.children, icon: Users },
    { to: '/medication', label: nav.medication, icon: Pill },
    { to: '/history', label: nav.history, icon: History },
    { to: '/settings', label: nav.settings, icon: Settings },
  ];
  return (
    <nav
      aria-label={a11y.mobileNav}
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden"
    >
      <ul className="mx-auto grid max-w-lg grid-cols-5">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <li key={item.to}>
              <NavLink
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  cn(
                    'relative flex min-h-16 flex-col items-center justify-center gap-1 px-1 py-2 text-[11px] font-semibold transition-colors',
                    isActive ? 'text-primary' : 'text-text-secondary hover:text-text-primary',
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    {isActive ? (
                      <span
                        className="absolute top-0 h-0.5 w-8 rounded-b-full bg-primary"
                        aria-hidden="true"
                      />
                    ) : null}
                    <Icon className="h-5 w-5" aria-hidden="true" />
                    <span className="max-w-full truncate">{item.label}</span>
                  </>
                )}
              </NavLink>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
