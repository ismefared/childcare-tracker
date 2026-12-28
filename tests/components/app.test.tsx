import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

import { SelectedChildProvider } from '@/app/providers/SelectedChildProvider';
import { ThemeProvider } from '@/app/providers/ThemeProvider';
import { I18nProvider } from '@/i18n';
import { AppRoutes } from '@/app/router';
import { db } from '@/database/db';
import { createChild } from '@/database/repositories/children.repo';
import { clearAllData } from '@/services/backup.service';

function renderApp(initialPath = '/') {
  return render(
    <ThemeProvider>
      <I18nProvider>
        <SelectedChildProvider>
        <MemoryRouter initialEntries={[initialPath]}>
          <AppRoutes />
        </MemoryRouter>
        </SelectedChildProvider>
      </I18nProvider>
    </ThemeProvider>,
  );
}

beforeEach(async () => {
  await clearAllData();
  window.localStorage.clear();
  document.documentElement.classList.remove('dark');
});

describe('application shell and core screens', () => {
  it('shows a clear empty state on the dashboard when no child profile exists', async () => {
    renderApp('/');
    expect(await screen.findByText('No child profiles yet')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /add a child profile/i })).toBeInTheDocument();
    // No fake child records are created automatically.
    expect(await db.children.count()).toBe(0);
  });

  it('creates a child profile through the form', async () => {
    renderApp('/children');
    const addButton = await screen.findByRole('button', { name: /add your first child/i });
    fireEvent.click(addButton);

    fireEvent.change(screen.getByLabelText('Child name'), { target: { value: 'Aisyah' } });
    fireEvent.change(screen.getByLabelText('Date of birth'), {
      target: { value: '2024-01-15' },
    });
    fireEvent.click(screen.getByRole('button', { name: /save child/i }));

    await waitFor(async () => {
      expect(await db.children.count()).toBe(1);
    });
    const names = await screen.findAllByText('Aisyah');
    expect(names.length).toBeGreaterThan(0);
  });

  it('keeps all medication calculators unavailable when no configuration is active', async () => {
    await createChild({ name: 'Medication Child', dateOfBirth: '2024-01-15' });
    renderApp('/medication');

    const messages = await screen.findAllByText(/Medication calculation is currently unavailable/i);
    expect(messages.length).toBeGreaterThan(0);
    expect(screen.queryByText('Calculate dose')).not.toBeInTheDocument();
  });

  it('renders the settings page with clinical configuration management and backup sections', async () => {
    renderApp('/settings');
    expect(
      await screen.findByText('Clinical configuration management'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /export json backup/i })).toBeInTheDocument();
    expect(screen.getByText('No medication products yet')).toBeInTheDocument();
  });
});
