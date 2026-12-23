import { Navigate, Route, Routes } from 'react-router-dom';

import { AppShell } from '@/layouts/AppShell';
import { ChildrenPage } from '@/pages/Children/ChildrenPage';
import { DashboardPage } from '@/pages/Dashboard/DashboardPage';
import { GrowthPage } from '@/pages/Growth/GrowthPage';
import { HistoryPage } from '@/pages/History/HistoryPage';
import { MedicationCalculatorPage } from '@/pages/Medication/MedicationCalculatorPage';
import { MedicationPage } from '@/pages/Medication/MedicationPage';
import { ReportsPage } from '@/pages/Reports/ReportsPage';
import { SettingsPage } from '@/pages/Settings/SettingsPage';

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<DashboardPage />} />
        <Route path="children" element={<ChildrenPage />} />
        <Route path="growth" element={<GrowthPage />} />
        <Route path="medication" element={<MedicationPage />} />
        <Route path="medication/:productId" element={<MedicationCalculatorPage />} />
        <Route path="history" element={<HistoryPage />} />
        <Route path="reports" element={<ReportsPage />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
