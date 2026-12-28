import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';

import { ThemeProvider, useTheme } from '@/app/providers/ThemeProvider';
import { I18nProvider, LOCALES, useI18n } from '@/i18n';

function LocaleProbe() {
  const { t, locale, setLocale } = useI18n();
  return (
    <div>
      <span data-testid="locale">{locale}</span>
      <span data-testid="translated">{t('Dashboard')}</span>
      <span data-testid="interpolated">{t('{{count}} measurement(s) recorded.', { count: 3 })}</span>
      {LOCALES.map((option) => (
        <button key={option.value} type="button" onClick={() => setLocale(option.value)}>
          {option.label}
        </button>
      ))}
    </div>
  );
}

function ThemeProbe() {
  const { theme, themeMode, setThemeMode, toggleTheme } = useTheme();
  return (
    <div>
      <span data-testid="theme">{theme}</span>
      <span data-testid="theme-mode">{themeMode}</span>
      <button type="button" onClick={() => setThemeMode('dark')}>
        set dark
      </button>
      <button type="button" onClick={() => setThemeMode('light')}>
        set light
      </button>
      <button type="button" onClick={() => setThemeMode('system')}>
        set system
      </button>
      <button type="button" onClick={toggleTheme}>
        toggle
      </button>
    </div>
  );
}

beforeEach(() => {
  window.localStorage.clear();
  document.documentElement.classList.remove('dark');
  document.documentElement.lang = '';
});

describe('language selection', () => {
  it('defaults to English and switches to Bahasa Melayu with interpolation', () => {
    render(
      <I18nProvider>
        <LocaleProbe />
      </I18nProvider>,
    );
    expect(screen.getByTestId('locale')).toHaveTextContent('en');
    expect(screen.getByTestId('translated')).toHaveTextContent('Dashboard');

    fireEvent.click(screen.getByRole('button', { name: 'Bahasa Melayu' }));
    expect(screen.getByTestId('locale')).toHaveTextContent('ms');
    expect(screen.getByTestId('translated')).toHaveTextContent('Papan Pemuka');
    expect(screen.getByTestId('interpolated')).toHaveTextContent('3 ukuran direkodkan.');
    expect(document.documentElement.lang).toBe('ms');
    expect(window.localStorage.getItem('childcare.locale')).toBe('ms');
  });

  it('restores the saved language on mount', () => {
    window.localStorage.setItem('childcare.locale', 'ms');
    render(
      <I18nProvider>
        <LocaleProbe />
      </I18nProvider>,
    );
    expect(screen.getByTestId('translated')).toHaveTextContent('Papan Pemuka');
  });
});

describe('theme selection', () => {
  it('supports light, dark and system modes and persists the mode', () => {
    render(
      <ThemeProvider>
        <ThemeProbe />
      </ThemeProvider>,
    );
    // Default is system; the test matchMedia stub resolves light.
    expect(screen.getByTestId('theme-mode')).toHaveTextContent('system');
    expect(screen.getByTestId('theme')).toHaveTextContent('light');

    fireEvent.click(screen.getByRole('button', { name: 'set dark' }));
    expect(screen.getByTestId('theme')).toHaveTextContent('dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(window.localStorage.getItem('childcare.theme')).toBe('dark');

    fireEvent.click(screen.getByRole('button', { name: 'set light' }));
    expect(screen.getByTestId('theme')).toHaveTextContent('light');
    expect(document.documentElement.classList.contains('dark')).toBe(false);

    fireEvent.click(screen.getByRole('button', { name: 'toggle' }));
    expect(screen.getByTestId('theme')).toHaveTextContent('dark');

    fireEvent.click(screen.getByRole('button', { name: 'set system' }));
    expect(screen.getByTestId('theme-mode')).toHaveTextContent('system');
    expect(window.localStorage.getItem('childcare.theme')).toBe('system');
  });
});
