import { BrowserRouter } from 'react-router-dom';

import { SelectedChildProvider } from '@/app/providers/SelectedChildProvider';
import { ThemeProvider } from '@/app/providers/ThemeProvider';
import { AppRoutes } from '@/app/router';

export default function App() {
  return (
    <ThemeProvider>
      <SelectedChildProvider>
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
      </SelectedChildProvider>
    </ThemeProvider>
  );
}
