import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider } from './context/AuthContext.jsx'
import ProtectedRoute from './components/ProtectedRoute'
import PaymentsPage from './pages/PaymentsPage'
import EmployeesPage from './pages/EmployeesPage'
import TemplatesPage from './pages/TemplatesPage'
import CasesPage from './pages/CasesPage'
import ClientsPage from './pages/ClientsPage'
import ClientDetailPage from './pages/ClientDetailPage'
import DashboardPage from './pages/DashboardPage'
import DocumentPage from './pages/DocumentPage'
import AcceptInvitationPage from './pages/AcceptInvitationPage'
import LoginPage from './pages/LoginPage'
import RegisterPage from './pages/RegisterPage'
import ProfilePage from './pages/ProfilePage'
import DrivePage from './pages/DrivePage'
import AudioPage from './pages/AudioPage'
import TrashPage from './pages/TrashPage'
import BackgroundDraftNotification from './components/BackgroundDraftNotification'
import './App.css'

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <BackgroundDraftNotification />
        <Routes>
          <Route path="/accept-invitation" element={<AcceptInvitationPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/payments" element={<ProtectedRoute><PaymentsPage /></ProtectedRoute>} />
          <Route path="/employees" element={<ProtectedRoute><EmployeesPage /></ProtectedRoute>} />
          <Route path="/cases" element={<ProtectedRoute><CasesPage /></ProtectedRoute>} />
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
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  )
}

export default App
