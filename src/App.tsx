import React, { useEffect, useState } from 'react';
import { LoginScreen } from './components/auth/LoginScreen';
import { AttendanceModule } from './components/attendance/AttendanceModule';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { LoadingSkeleton } from './components/common/LoadingSkeleton';
import { OfflineIndicator } from './components/common/OfflineIndicator';
import { ToastProvider } from './components/common/Toast';
import { DashboardModule } from './components/dashboard/DashboardModule';
import { EmployeesModule } from './components/employees/EmployeesModule';
import { AppShell, NavSection } from './components/layout/AppShell';
import { LeaveModule } from './components/leave/LeaveModule';
import { PayrollModule } from './components/payroll/PayrollModule';
import { AcademicsModule } from './components/premium/AcademicsModule';
import { AIAssistantModule } from './components/premium/AIAssistantModule';
import { AnalyticsModule } from './components/premium/AnalyticsModule';
import { OperationsModule } from './components/premium/OperationsModule';
import { SettingsAuditModule } from './components/premium/SettingsAuditModule';
import { HRStoreProvider } from './context/HRStoreContext';
import { AuthProvider, useAuth } from './hooks/useAuth';

const AppRouter: React.FC = () => {
  const { user, loading } = useAuth();
  const [activeSection, setActiveSection] = useState<NavSection>('dashboard');
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    return localStorage.getItem('collegehr_theme') === 'dark';
  });

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
      localStorage.setItem('collegehr_theme', 'dark');
    } else {
      root.classList.remove('dark');
      localStorage.setItem('collegehr_theme', 'light');
    }
  }, [darkMode]);

  if (loading) {
    return <LoadingSkeleton variant="page" />;
  }

  if (!user) {
    return <LoginScreen />;
  }

  return (
    <AppShell
      activeSection={activeSection}
      onSelectSection={setActiveSection}
      darkMode={darkMode}
      onToggleDarkMode={() => setDarkMode((d) => !d)}
    >
      {activeSection === 'dashboard' && <DashboardModule onNavigate={setActiveSection} />}
      {activeSection === 'attendance' && <AttendanceModule />}
      {activeSection === 'employees' && <EmployeesModule />}
      {activeSection === 'leave' && <LeaveModule />}
      {activeSection === 'payroll' && <PayrollModule />}
      {activeSection === 'analytics' && <AnalyticsModule />}
      {activeSection === 'ai' && <AIAssistantModule />}
      {activeSection === 'academics' && <AcademicsModule />}
      {activeSection === 'operations' && <OperationsModule />}
      {activeSection === 'settings' && <SettingsAuditModule />}
    </AppShell>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <ToastProvider>
        <AuthProvider>
          <HRStoreProvider>
            <AppRouter />
            <OfflineIndicator />
          </HRStoreProvider>
        </AuthProvider>
      </ToastProvider>
    </ErrorBoundary>
  );
}
