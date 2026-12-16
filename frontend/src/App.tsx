import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider, useAuth } from './features/auth/AuthContext';
import { ThemeProvider } from './features/theme/ThemeContext';
import { ToastProvider } from './components/ui/Toast';
import { ProtectedRoute } from './components/ui/ProtectedRoute';
import { DashboardLayout } from './layouts/DashboardLayout';
import { LoginPage, ROLE_HOME } from './pages/public/LoginPage';
import { UnauthorizedPage } from './pages/public/UnauthorizedPage';
import { NotFoundPage } from './pages/public/NotFoundPage';
import { AdminDashboardPage } from './pages/admin/AdminDashboardPage';
import { UsersManagementPage } from './pages/admin/UsersManagementPage';
import { DepartmentsManagementPage } from './pages/admin/DepartmentsManagementPage';
import { SubjectsManagementPage } from './pages/admin/SubjectsManagementPage';
import { FacultyAssignmentsPage } from './pages/admin/FacultyAssignmentsPage';
import { AuditLogsPage } from './pages/admin/AuditLogsPage';
import { SettingsPage } from './pages/admin/SettingsPage';
import { FacultyDashboardPage } from './pages/faculty/FacultyDashboardPage';
import { QuestionBankPage } from './pages/faculty/QuestionBankPage';
import { QuestionFormPage } from './pages/faculty/QuestionFormPage';
import { ImportQuestionsPage } from './pages/faculty/ImportQuestionsPage';
import { ExamManagementPage } from './pages/faculty/ExamManagementPage';
import { CreateExamPage } from './pages/faculty/CreateExamPage';
import { ExamMonitoringPage } from './pages/faculty/ExamMonitoringPage';
import { EvaluationDashboardPage } from './pages/faculty/EvaluationDashboardPage';
import { StudentResultsPage } from './pages/faculty/StudentResultsPage';
import { ReportsAnalyticsPage } from './pages/faculty/ReportsAnalyticsPage';
import { StudentDashboardPage } from './pages/student/StudentDashboardPage';
import { UpcomingExamsPage } from './pages/student/UpcomingExamsPage';
import { ExamInstructionsPage } from './pages/student/ExamInstructionsPage';
import { ExamInterfacePage } from './pages/student/ExamInterfacePage';
import { SubmissionConfirmationPage } from './pages/student/SubmissionConfirmationPage';
import { ExamHistoryPage } from './pages/student/ExamHistoryPage';
import { PublishedResultsPage } from './pages/student/PublishedResultsPage';
import { PerformanceAnalyticsPage } from './pages/student/PerformanceAnalyticsPage';
import { ProfilePage } from './pages/student/ProfilePage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

const HomeRedirect: React.FC = () => {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (!user) return <Navigate to="/login" replace />;
  return <Navigate to={ROLE_HOME[user.role]} replace />;
};

export const App: React.FC = () => {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <ToastProvider>
          <AuthProvider>
            <BrowserRouter>
              <Routes>
                <Route path="/" element={<HomeRedirect />} />
                <Route path="/login" element={<LoginPage />} />
                <Route path="/unauthorized" element={<UnauthorizedPage />} />

                {/* Administrator Portal */}
                <Route element={<ProtectedRoute allowedRoles={['ADMINISTRATOR']} />}>
                  <Route path="/admin" element={<DashboardLayout />}>
                    <Route index element={<AdminDashboardPage />} />
                    <Route path="users" element={<UsersManagementPage />} />
                    <Route path="departments" element={<DepartmentsManagementPage />} />
                    <Route path="subjects" element={<SubjectsManagementPage />} />
                    <Route path="faculty-assignments" element={<FacultyAssignmentsPage />} />
                    <Route path="audit-logs" element={<AuditLogsPage />} />
                    <Route path="settings" element={<SettingsPage />} />
                  </Route>
                </Route>

                {/* Faculty Portal */}
                <Route element={<ProtectedRoute allowedRoles={['FACULTY']} />}>
                  <Route path="/faculty" element={<DashboardLayout />}>
                    <Route index element={<FacultyDashboardPage />} />
                    <Route path="questions" element={<QuestionBankPage />} />
                    <Route path="questions/new" element={<QuestionFormPage />} />
                    <Route path="questions/:id/edit" element={<QuestionFormPage />} />
                    <Route path="questions/import" element={<ImportQuestionsPage />} />
                    <Route path="exams" element={<ExamManagementPage />} />
                    <Route path="exams/new" element={<CreateExamPage />} />
                    <Route path="exams/:id/monitor" element={<ExamMonitoringPage />} />
                    <Route path="evaluations" element={<EvaluationDashboardPage />} />
                    <Route path="evaluations/:sessionId" element={<EvaluationDashboardPage />} />
                    <Route path="results" element={<StudentResultsPage />} />
                    <Route path="reports" element={<ReportsAnalyticsPage />} />
                  </Route>
                </Route>

                {/* Student Portal */}
                <Route element={<ProtectedRoute allowedRoles={['STUDENT']} />}>
                  <Route path="/student" element={<DashboardLayout />}>
                    <Route index element={<StudentDashboardPage />} />
                    <Route path="exams" element={<UpcomingExamsPage />} />
                    <Route path="exams/:id/instructions" element={<ExamInstructionsPage />} />
                    <Route path="sessions/:sessionId/submitted" element={<SubmissionConfirmationPage />} />
                    <Route path="history" element={<ExamHistoryPage />} />
                    <Route path="results" element={<PublishedResultsPage />} />
                    <Route path="analytics" element={<PerformanceAnalyticsPage />} />
                    <Route path="profile" element={<ProfilePage />} />
                  </Route>
                  {/* Distraction-free exam interface outside DashboardLayout */}
                  <Route path="/student/sessions/:sessionId" element={<ExamInterfacePage />} />
                </Route>

                <Route path="*" element={<NotFoundPage />} />
              </Routes>
            </BrowserRouter>
          </AuthProvider>
        </ToastProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
};

export default App;
