import { useEffect } from 'react';
import { BrowserRouter } from 'react-router-dom';

import { SelectedChildProvider } from '@/app/providers/SelectedChildProvider';
import { I18nProvider } from '@/i18n';
import { ThemeProvider } from '@/app/providers/ThemeProvider';
import { AppRoutes } from '@/app/router';
import { seedBundledCatalogueOnFirstRun } from '@/services/bundledCatalogue.service';

export default function App() {
  useEffect(() => {
    void seedBundledCatalogueOnFirstRun();
  }, []);

  return (
    <ThemeProvider>
      <I18nProvider>
        <SelectedChildProvider>
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
        </SelectedChildProvider>
      </I18nProvider>
    </ThemeProvider>
  );
}
