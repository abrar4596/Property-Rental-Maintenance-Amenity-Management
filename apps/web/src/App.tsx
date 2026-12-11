import { Route, Routes } from 'react-router-dom';
import { ROLES } from '@property-ops/shared';
import { AppShell } from './components/AppShell.js';
import { ProtectedRoute } from './routes/ProtectedRoute.js';
import { AuthProvider } from './features/auth/AuthContext.js';
import { LoginPage } from './features/auth/LoginPage.js';
import { AcceptInvitePage } from './features/auth/AcceptInvitePage.js';
import { ForgotPasswordPage } from './features/auth/ForgotPasswordPage.js';
import { ResetPasswordPage } from './features/auth/ResetPasswordPage.js';
import { PropertiesPage } from './features/properties/PropertiesPage.js';
import { PropertyDetailPage } from './features/properties/PropertyDetailPage.js';
import { MaintenancePage } from './features/maintenance/MaintenancePage.js';
import { TicketDetailPage } from './features/maintenance/TicketDetailPage.js';
import { AmenitiesPage } from './features/amenities/AmenitiesPage.js';
import { DashboardPage } from './features/dashboard/DashboardPage.js';

export function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/accept-invite" element={<AcceptInvitePage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />

        <Route element={<ProtectedRoute />}>
          <Route element={<AppShell />}>
            <Route path="/" element={<DashboardPage />} />
            <Route path="/maintenance" element={<MaintenancePage />} />
            <Route path="/maintenance/:id" element={<TicketDetailPage />} />
            <Route element={<ProtectedRoute allowedRoles={[ROLES.TENANT, ROLES.MANAGER]} />}>
              <Route path="/amenities" element={<AmenitiesPage />} />
            </Route>

            <Route element={<ProtectedRoute allowedRoles={[ROLES.MANAGER]} />}>
              <Route path="/properties" element={<PropertiesPage />} />
              <Route path="/properties/:id" element={<PropertyDetailPage />} />
            </Route>
          </Route>
        </Route>
      </Routes>
    </AuthProvider>
  );
}
