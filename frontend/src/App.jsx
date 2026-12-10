import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import LoadingSpinner from './components/common/LoadingSpinner.jsx'
import ProtectedRoute from './components/common/ProtectedRoute.jsx'
import MainLayout from './components/layout/MainLayout.jsx'
import { ROLES } from './constants/taskConstants.js'
import { AuthProvider } from './context/AuthContext.jsx'
import { ToastProvider } from './context/ToastContext.jsx'
import { useAuth } from './context/useAuth.js'
import AllTasksPage from './pages/AllTasksPage.jsx'
import ArchivedProjectsPage from './pages/ArchivedProjectsPage.jsx'
import DashboardPage from './pages/DashboardPage.jsx'
import LoginPage from './pages/LoginPage.jsx'
import MyTasksPage from './pages/MyTasksPage.jsx'
import NotFoundPage from './pages/NotFoundPage.jsx'
import OverdueAlertsPage from './pages/OverdueAlertsPage.jsx'
import ProjectDetailsPage from './pages/ProjectDetailsPage.jsx'
import ProjectsPage from './pages/ProjectsPage.jsx'
import TaskDetailsPage from './pages/TaskDetailsPage.jsx'

function RootRedirect() {
  const { isAuthenticated, isInitializing } = useAuth()

  if (isInitializing) {
    return <LoadingSpinner fullScreen label="Loading TaskFlow..." />
  }

  return <Navigate to={isAuthenticated ? '/dashboard' : '/login'} replace />
}

export default function App() {
  return (
    <AuthProvider>
      <ToastProvider>
        <BrowserRouter>
        <Routes>
          <Route path="/" element={<RootRedirect />} />
          <Route path="/login" element={<LoginPage />} />

          {/* Authenticated application routes */}
          <Route element={<ProtectedRoute />}>
            <Route element={<MainLayout />}>
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="/projects" element={<ProjectsPage />} />
              <Route
                path="/projects/:projectId"
                element={<ProjectDetailsPage />}
              />
              <Route path="/tasks" element={<AllTasksPage />} />
              <Route path="/tasks/:taskId" element={<TaskDetailsPage />} />
              <Route path="/my-tasks" element={<MyTasksPage />} />
              <Route path="/alerts" element={<OverdueAlertsPage />} />

              {/* Manager-only route */}
              <Route
                path="/archived-projects"
                element={
                  <ProtectedRoute allowedRoles={[ROLES.MANAGER]}>
                    <ArchivedProjectsPage />
                  </ProtectedRoute>
                }
              />
            </Route>
          </Route>

          {/* Unknown routes */}
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </BrowserRouter>
      </ToastProvider>
    </AuthProvider>
  )
}
