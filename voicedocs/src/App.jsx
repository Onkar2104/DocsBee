import { lazy, Suspense } from 'react'
import { LoaderCircle } from 'lucide-react'
import { createBrowserRouter, createRoutesFromElements, RouterProvider, Outlet, Navigate, Route } from 'react-router-dom'
import { AuthProvider } from './context/AuthContext.jsx'
import ProtectedRoute from './components/ProtectedRoute'
import BackgroundDraftNotification from './components/BackgroundDraftNotification'
import DriveReauthDialog from './components/DriveReauthDialog'
import './App.css'

const PaymentsPage = lazy(() => import('./pages/PaymentsPage'))
const EmployeesPage = lazy(() => import('./pages/EmployeesPage'))
const TemplatesPage = lazy(() => import('./pages/TemplatesPage'))
const CasesPage = lazy(() => import('./pages/CasesPage'))
const ClientsPage = lazy(() => import('./pages/ClientsPage'))
const ClientDetailPage = lazy(() => import('./pages/ClientDetailPage'))
const DashboardPage = lazy(() => import('./pages/DashboardPage'))
const DocumentPage = lazy(() => import('./pages/DocumentPage'))
const AcceptInvitationPage = lazy(() => import('./pages/AcceptInvitationPage'))
const ForgotPasswordPage = lazy(() => import('./pages/ForgotPasswordPage'))
const LoginPage = lazy(() => import('./pages/LoginPage'))
const RegisterPage = lazy(() => import('./pages/RegisterPage'))
const SecurityPage = lazy(() => import('./pages/SecurityPage'))
const ProfilePage = lazy(() => import('./pages/ProfilePage'))
const DrivePage = lazy(() => import('./pages/DrivePage'))
const AudioPage = lazy(() => import('./pages/AudioPage'))
const TrashPage = lazy(() => import('./pages/TrashPage'))

function RouteLoading() {
  return (
    <div role="status" aria-live="polite" className="flex min-h-screen items-center justify-center gap-3">
      <LoaderCircle className="h-6 w-6 animate-spin" aria-hidden="true" />
      <span>Loading page…</span>
    </div>
  )
}

function AppLayout() {
  return (
      <AuthProvider>
        <BackgroundDraftNotification />
        <DriveReauthDialog />
        <Suspense fallback={<RouteLoading />}>
          <Outlet />
        </Suspense>
      </AuthProvider>
  )
}

const router = createBrowserRouter(createRoutesFromElements(
  <Route element={<AppLayout />}>
          <Route path="/accept-invitation" element={<AcceptInvitationPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/payments" element={<ProtectedRoute><PaymentsPage /></ProtectedRoute>} />
          <Route path="/employees" element={<ProtectedRoute><EmployeesPage /></ProtectedRoute>} />
          <Route path="/cases" element={<ProtectedRoute><CasesPage /></ProtectedRoute>} />
          <Route path="/cases/new" element={<ProtectedRoute><CasesPage mode="create" /></ProtectedRoute>} />
          <Route path="/cases/:caseId" element={<ProtectedRoute><CasesPage /></ProtectedRoute>} />
          <Route path="/templates" element={<ProtectedRoute><TemplatesPage /></ProtectedRoute>} />
          <Route path="/templates/new" element={<ProtectedRoute><TemplatesPage mode="create" /></ProtectedRoute>} />
          <Route path="/templates/:templateId" element={<ProtectedRoute><TemplatesPage mode="view" /></ProtectedRoute>} />
          <Route path="/templates/:templateId/edit" element={<ProtectedRoute><TemplatesPage mode="edit" /></ProtectedRoute>} />
          <Route path="/clients" element={<ProtectedRoute><ClientsPage /></ProtectedRoute>} />
          <Route path="/clients/:clientId" element={<ProtectedRoute><ClientDetailPage /></ProtectedRoute>} />
          <Route path="/documents" element={<ProtectedRoute><DashboardPage /></ProtectedRoute>} />
          <Route path="/documents/new" element={<ProtectedRoute><DocumentPage key="new-document" /></ProtectedRoute>} />
          <Route path="/documents/:documentId" element={<ProtectedRoute><DocumentPage /></ProtectedRoute>} />
          <Route path="/profile" element={<ProtectedRoute><ProfilePage /></ProtectedRoute>} />
          <Route path="/profile/security" element={<ProtectedRoute><SecurityPage /></ProtectedRoute>} />
          <Route path="/settings" element={<Navigate to="/profile" replace />} />
          <Route path="/drive" element={<ProtectedRoute><DrivePage /></ProtectedRoute>} />
          <Route path="/audio" element={<ProtectedRoute><AudioPage /></ProtectedRoute>} />
          <Route path="/trash" element={<ProtectedRoute><TrashPage /></ProtectedRoute>} />
          <Route
            path="/"
            element={
              <ProtectedRoute>
                <DashboardPage />
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
  </Route>
))

function App() {
  // The backend redirects recovery requests to a dedicated completion path.
  // Do not mount auth or Drive page effects in this callback window.
  const result = new URLSearchParams(window.location.search).get('google_drive')
  if (window.location.pathname === '/drive/reauth-complete' && ['connected', 'error'].includes(result)) {
    return <main role="status" style={{padding:32}}>{result === 'connected' ? 'Google Drive connected. Return to your DocsBee workspace.' : 'Google Drive authorization failed. Return to DocsBee and try again.'}</main>
  }
  return <RouterProvider router={router} />
}

export default App
