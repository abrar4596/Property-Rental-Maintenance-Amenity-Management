import { Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { ROLES } from '@property-ops/shared';
import { AppShell } from './components/AppShell.js';
import { ProtectedRoute } from './routes/ProtectedRoute.js';
import { AuthProvider, useAuth } from './features/auth/AuthContext.js';
import { LandingPage } from './features/landing/LandingPage.js';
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

function RootRoute() {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-600">
        Loading session...
      </div>
    );
  }

  if (!user && location.pathname === '/') {
    return <LandingPage />;
  }

  return <Outlet />;
}

export function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/accept-invite" element={<AcceptInvitePage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />

        <Route path="/" element={<RootRoute />}>
          <Route element={<ProtectedRoute />}>
            <Route element={<AppShell />}>
              <Route index element={<DashboardPage />} />
              <Route path="dashboard" element={<DashboardPage />} />
              <Route path="maintenance" element={<MaintenancePage />} />
              <Route path="maintenance/:id" element={<TicketDetailPage />} />
              <Route element={<ProtectedRoute allowedRoles={[ROLES.TENANT, ROLES.MANAGER]} />}>
                <Route path="amenities" element={<AmenitiesPage />} />
              </Route>

              <Route element={<ProtectedRoute allowedRoles={[ROLES.MANAGER]} />}>
                <Route path="properties" element={<PropertiesPage />} />
                <Route path="properties/:id" element={<PropertyDetailPage />} />
              </Route>
            </Route>
          </Route>
        </Route>
      </Routes>
    </AuthProvider>
  );
}
