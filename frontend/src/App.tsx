import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AppShell } from '@/components/layout/AppShell';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import { ThemeProvider } from '@/context/ThemeContext';
import { ToastProvider } from '@/context/ToastContext';
import { ActivateAccountPage, ForgotPasswordPage, ResetPasswordPage } from '@/pages/AuthFlows';
import { LandingPage } from '@/pages/LandingPage';
import type { Role } from '@/types';

const LoginPage = React.lazy(() => import('@/pages/LoginPage').then(({ LoginPage }) => ({ default: LoginPage })));
const AiAssistantPage = React.lazy(() => import('@/pages/AiAssistantPage').then(({ AiAssistantPage }) => ({ default: AiAssistantPage })));
const AnnouncementsPage = React.lazy(() => import('@/pages/AnnouncementsPage').then(({ AnnouncementsPage }) => ({ default: AnnouncementsPage })));
const ComplaintDetailPage = React.lazy(() => import('@/pages/ComplaintDetailPage').then(({ ComplaintDetailPage }) => ({ default: ComplaintDetailPage })));
const ComplaintsPage = React.lazy(() => import('@/pages/ComplaintsPage').then(({ ComplaintsPage }) => ({ default: ComplaintsPage })));
const DashboardPage = React.lazy(() => import('@/pages/DashboardPage').then(({ DashboardPage }) => ({ default: DashboardPage })));
const ProfilePage = React.lazy(() => import('@/pages/ProfilePage').then(({ ProfilePage }) => ({ default: ProfilePage })));
const AcademicsPage = React.lazy(() => import('@/pages/AcademicsPage').then(({ AcademicsPage }) => ({ default: AcademicsPage })));
const AdminPage = React.lazy(() => import('@/pages/AdminPage').then(({ AdminPage }) => ({ default: AdminPage })));
const EventsPage = React.lazy(() => import('@/pages/EventsPage').then(({ EventsPage }) => ({ default: EventsPage })));
const MessagesPage = React.lazy(() => import('@/pages/MessagesPage').then(({ MessagesPage }) => ({ default: MessagesPage })));
const AnalyticsPage = React.lazy(async () => {
  const { AnalyticsPage } = await import('@/pages/AnalyticsPage');
  return { default: AnalyticsPage };
});

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 20_000,
    },
  },
});

const ProtectedRoute: React.FC<{ children: React.ReactNode; roles?: Role[] }> = ({ children, roles }) => {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background text-xs text-muted-foreground">
        Loading CampusConnect...
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (roles && !roles.includes(user.role)) {
    return <Navigate to="/dashboard" replace />;
  }

  return <>{children}</>;
};

const PublicOnlyRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, isLoading } = useAuth();
  if (isLoading) return null;
  if (user) return <Navigate to="/dashboard" replace />;
  return <React.Suspense fallback={<p role="status" className="p-6 text-sm text-muted-foreground">Loading sign-in…</p>}>
    {children}
  </React.Suspense>;
};

export function App() {
  return (
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <ToastProvider>
          <AuthProvider>
            <BrowserRouter>
              <Routes>
                <Route path="/" element={<LandingPage />} />
                <Route path="/login" element={<PublicOnlyRoute><LoginPage /></PublicOnlyRoute>} />
                <Route path="/activate-account" element={<ActivateAccountPage />} />
                <Route path="/forgot-password" element={<ForgotPasswordPage />} />
                <Route path="/reset-password" element={<ResetPasswordPage />} />

                <Route
                  element={
                    <ProtectedRoute>
                      <AppShell />
                    </ProtectedRoute>
                  }
                >
                  <Route path="/dashboard" element={<DashboardPage />} />
                  <Route path="/academics" element={<AcademicsPage />} />
                  <Route path="/announcements" element={<AnnouncementsPage />} />
                  <Route path="/events" element={<EventsPage />} />
                  <Route path="/complaints" element={<ComplaintsPage />} />
                  <Route path="/complaints/:id" element={<ComplaintDetailPage />} />
                  <Route path="/messages" element={<MessagesPage />} />
                  <Route path="/ai-assistant" element={<AiAssistantPage />} />
                  <Route path="/profile" element={<ProfilePage />} />
                  <Route
                    path="/analytics"
                    element={
                      <ProtectedRoute roles={['FACULTY', 'ADMIN']}>
                        <AnalyticsPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/admin"
                    element={
                      <ProtectedRoute roles={['ADMIN']}>
                        <AdminPage />
                      </ProtectedRoute>
                    }
                  />
                </Route>

                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </BrowserRouter>
          </AuthProvider>
        </ToastProvider>
      </QueryClientProvider>
    </ThemeProvider>
  );
}

export default App;
