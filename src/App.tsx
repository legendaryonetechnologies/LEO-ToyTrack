import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { AppShell } from './components/layout/AppShell';
import { useAppStore } from './store/useAppStore';
import { hasPermission } from './lib/permissions';
import type { ModuleKey } from './types/domain';
import { DashboardPage } from './pages/DashboardPage';
import { CataloguePage } from './pages/CataloguePage';
import { MembersPage } from './pages/MembersPage';
import { RentalsPage } from './pages/RentalsPage';
import { ReturnsPage } from './pages/ReturnsPage';
import { RetailPage } from './pages/RetailPage';
import { BillingPage } from './pages/BillingPage';
import { ReportsPage } from './pages/ReportsPage';
import { CommunicationsPage } from './pages/CommunicationsPage';
import { AssistantPage } from './pages/AssistantPage';
import { SettingsPage } from './pages/SettingsPage';
import { Card } from './components/ui/primitives';

function RoleGuard({ moduleKey, children }: { moduleKey: ModuleKey; children: React.ReactNode }) {
  const activeRole = useAppStore((s) => s.activeRole);
  if (!hasPermission(activeRole, moduleKey, 'view')) {
    return (
      <Card className="p-8 text-center space-y-2">
        <ShieldAlert className="w-8 h-8 mx-auto text-amber-500" />
        <h2 className="text-base font-bold">Access Restricted (Demo Policy)</h2>
        <p className="text-xs text-slate-500 max-w-md mx-auto">
          Your active demo role (<strong>{activeRole.replace(/_/g, ' ')}</strong>) does not have view permission for the <strong>{moduleKey}</strong> module. Switch roles in the header to test other personas.
        </p>
      </Card>
    );
  }
  return <>{children}</>;
}

export function App() {
  return (
    <BrowserRouter>
      <AppShell>
        <Routes>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/catalogue" element={<RoleGuard moduleKey="catalogue"><CataloguePage /></RoleGuard>} />
          <Route path="/members" element={<RoleGuard moduleKey="members"><MembersPage /></RoleGuard>} />
          <Route path="/rentals" element={<RoleGuard moduleKey="rentals"><RentalsPage /></RoleGuard>} />
          <Route path="/returns" element={<RoleGuard moduleKey="returns"><ReturnsPage /></RoleGuard>} />
          <Route path="/retail" element={<RoleGuard moduleKey="retail"><RetailPage /></RoleGuard>} />
          <Route path="/billing" element={<RoleGuard moduleKey="billing"><BillingPage /></RoleGuard>} />
          <Route path="/reports" element={<RoleGuard moduleKey="reports"><ReportsPage /></RoleGuard>} />
          <Route path="/communications" element={<RoleGuard moduleKey="communications"><CommunicationsPage /></RoleGuard>} />
          <Route path="/assistant" element={<RoleGuard moduleKey="assistant"><AssistantPage /></RoleGuard>} />
          <Route path="/settings" element={<RoleGuard moduleKey="settings"><SettingsPage /></RoleGuard>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AppShell>
    </BrowserRouter>
  );
}

export default App;
