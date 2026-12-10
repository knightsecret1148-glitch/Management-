import React, { useState } from 'react';
import {
  BarChart3,
  Bell,
  BookOpen,
  Briefcase,
  CalendarClock,
  Camera,
  CreditCard,
  Globe,
  LayoutDashboard,
  LogOut,
  Moon,
  Settings,
  Sparkles,
  Sun,
  Users,
} from 'lucide-react';
import { useHRStore } from '../../context/HRStoreContext';
import { COLLEGE_LOGO_URL } from '../../data/seedData';
import { useAuth } from '../../hooks/useAuth';
import { t } from '../../lib/i18n';
import { LanguageCode, UserRole } from '../../types/hr';
import { PWAInstallButton } from '../common/PWAInstallButton';

export type NavSection =
  | 'dashboard'
  | 'attendance'
  | 'employees'
  | 'leave'
  | 'payroll'
  | 'analytics'
  | 'ai'
  | 'academics'
  | 'operations'
  | 'settings';

interface NavItem {
  id: NavSection;
  labelKey: string;
  icon: React.FC<{ className?: string }>;
  roles: UserRole[];
  mobilePrimary?: boolean;
}

export const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', labelKey: 'dashboard', icon: LayoutDashboard, roles: ['super_admin', 'hr_admin', 'hod', 'teaching_staff', 'non_teaching_staff'], mobilePrimary: true },
  { id: 'attendance', labelKey: 'attendance', icon: Camera, roles: ['super_admin', 'hr_admin', 'hod', 'teaching_staff', 'non_teaching_staff'], mobilePrimary: true },
  { id: 'leave', labelKey: 'leave', icon: CalendarClock, roles: ['super_admin', 'hr_admin', 'hod', 'teaching_staff', 'non_teaching_staff'], mobilePrimary: true },
  { id: 'payroll', labelKey: 'payroll', icon: CreditCard, roles: ['super_admin', 'hr_admin', 'hod', 'teaching_staff', 'non_teaching_staff'], mobilePrimary: true },
  { id: 'employees', labelKey: 'employees', icon: Users, roles: ['super_admin', 'hr_admin', 'hod'] },
  { id: 'academics', labelKey: 'academics', icon: BookOpen, roles: ['super_admin', 'hr_admin', 'hod', 'teaching_staff'] },
  { id: 'operations', labelKey: 'operations', icon: Briefcase, roles: ['super_admin', 'hr_admin', 'hod', 'teaching_staff', 'non_teaching_staff'] },
  { id: 'analytics', labelKey: 'analytics', icon: BarChart3, roles: ['super_admin', 'hr_admin', 'hod'] },
  { id: 'ai', labelKey: 'aiAssistant', icon: Sparkles, roles: ['super_admin', 'hr_admin', 'hod'] },
  { id: 'settings', labelKey: 'settings', icon: Settings, roles: ['super_admin', 'hr_admin'], mobilePrimary: true },
];

interface AppShellProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  children: React.ReactNode;
}

const ROLE_LABELS: Record<UserRole, string> = {
  super_admin: 'Principal',
  hr_admin: 'HR Admin',
  hod: 'HOD',
  teaching_staff: 'Faculty',
  non_teaching_staff: 'Staff',
};

export const AppShell: React.FC<AppShellProps> = ({
  activeSection,
  onSelectSection,
  darkMode,
  onToggleDarkMode,
  children,
}) => {
  const { user, setLanguage, logout } = useAuth();
  const { leaveRequests, attendance, notices, employees } = useHRStore();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  if (!user) return null;
  const lang = user.preferredLanguage;
  const visibleItems = NAV_ITEMS.filter((item) => item.roles.includes(user.role));
  const mobileBottomItems = visibleItems.slice(0, 5);

  const isAdminOrHr = user.role === 'super_admin' || user.role === 'hr_admin';
  const isHod = user.role === 'hod';
  const myEmp = employees.find(
    (e) =>
      e.id === user.employeeId ||
      (user.email && e.email.trim().toLowerCase() === user.email.trim().toLowerCase())
  );

  const notifications: Array<{ id: string; title: string; detail: string; target: NavSection; urgent?: boolean }> = [];
  if (isAdminOrHr) {
    const pendingLeaves = leaveRequests.filter((l) => l.status === 'pending_admin' || l.status === 'pending_hod');
    if (pendingLeaves.length > 0) {
      notifications.push({
        id: 'notif-leaves-admin',
        title: `${pendingLeaves.length} Leave Request(s) Pending Approval`,
        detail: 'Review faculty & staff leave applications',
        target: 'leave',
      });
    }
    const outsideQueue = attendance.filter((a) => a.outsideRequestStatus === 'pending_admin');
    if (outsideQueue.length > 0) {
      notifications.push({
        id: 'notif-outside',
        title: `${outsideQueue.length} Outside-Campus Punch(es)`,
        detail: 'Requires geofence override decision',
        target: 'attendance',
        urgent: true,
      });
    }
  } else if (isHod && myEmp) {
    const deptPending = leaveRequests.filter((l) => {
      const emp = employees.find((e) => e.id === l.employeeId);
      return l.status === 'pending_hod' && emp?.departmentId === myEmp.departmentId && l.employeeId !== myEmp.id;
    });
    if (deptPending.length > 0) {
      notifications.push({
        id: 'notif-leaves-hod',
        title: `${deptPending.length} Dept Leave(s) Need HOD Review`,
        detail: 'Approve or forward to Principal',
        target: 'leave',
      });
    }
  } else if (myEmp) {
    const myPending = leaveRequests.filter((l) => l.employeeId === myEmp.id && l.status.startsWith('pending'));
    if (myPending.length > 0) {
      notifications.push({
        id: 'notif-my-leave',
        title: `${myPending.length} Leave Application(s) In Pipeline`,
        detail: `Latest status: ${myPending[0].status.replace('_', ' ')}`,
        target: 'leave',
      });
    }
  }

  const unreadNotices = notices.filter((n) => !myEmp || !n.readBy.includes(myEmp.id));
  unreadNotices.slice(0, 3).forEach((n) => {
    notifications.push({
      id: `notif-notice-${n.id}`,
      title: n.title,
      detail: `${n.priority.toUpperCase()} circular · ${n.publishedBy}`,
      target: 'operations',
      urgent: n.priority === 'urgent',
    });
  });

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-[#0F2A4A] text-white border-r border-slate-800">
        <div className="h-16 px-5 flex items-center gap-3 border-b border-white/10">
          <img
            src={COLLEGE_LOGO_URL}
            alt="College Crest"
            className="w-9 h-9 rounded-lg object-cover bg-white p-0.5 shrink-0"
            referrerPolicy="no-referrer"
          />
          <span className="font-bold text-base tracking-tight whitespace-nowrap truncate">
            {t(lang, 'appName')}
          </span>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {visibleItems.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onSelectSection(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#0E9F8E] text-white'
                    : 'text-slate-200 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{t(lang, item.labelKey)}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/10">

          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-xs font-semibold truncate">{user.fullName}</div>
              <div className="text-[11px] text-teal-200 truncate">{ROLE_LABELS[user.role]}</div>
            </div>
            <button
              onClick={logout}
              title={t(lang, 'logout')}
              className="p-2 rounded-lg hover:bg-white/10 text-slate-200 shrink-0"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0 pb-16 lg:pb-0">
        {/* Top Bar (compact h-12 on mobile to respect 15% sticky height cap) */}
        <header className="sticky top-0 z-30 h-12 lg:h-16 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 px-4 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="lg:hidden font-bold text-sm text-[#0F2A4A] dark:text-white whitespace-nowrap truncate"
            >
              CollegeHR Pro
            </button>
            <div className="hidden lg:block text-sm font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
              {t(lang, NAV_ITEMS.find((i) => i.id === activeSection)?.labelKey ?? 'dashboard')}
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <PWAInstallButton />

            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((v) => !v)}
                aria-label={t(lang, 'notifications')}
                className="relative min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <Bell className="w-4 h-4" />
                {notifications.length > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center font-mono-nums">
                    {notifications.length}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl z-50 overflow-hidden">
                  <div className="px-4 py-2.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                    <span className="text-xs font-semibold">{t(lang, 'notifications')}</span>
                    <span className="text-[11px] text-slate-500 font-mono-nums">{notifications.length}</span>
                  </div>
                  {notifications.length === 0 ? (
                    <div className="p-4 text-xs text-slate-500 text-center">
                      {t(lang, 'noNotifications')}
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-72 overflow-y-auto">
                      {notifications.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => {
                            onSelectSection(n.target);
                            setNotifOpen(false);
                          }}
                          className="w-full text-left px-4 py-3 hover:bg-slate-50 dark:hover:bg-slate-800/60 space-y-0.5"
                        >
                          <div className={`text-xs font-semibold ${n.urgent ? 'text-rose-600 dark:text-rose-400' : 'text-slate-900 dark:text-slate-100'}`}>
                            {n.title}
                          </div>
                          <div className="text-[11px] text-slate-500">{n.detail}</div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="flex items-center gap-1 border border-slate-200 dark:border-slate-700 rounded-xl px-2 py-1">
              <Globe className="w-3.5 h-3.5 text-slate-500" />
              <select
                aria-label="Language"
                value={lang}
                onChange={(e) => setLanguage(e.target.value as LanguageCode)}
                className="bg-transparent text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none"
              >
                <option value="en" className="text-slate-900">EN</option>
                <option value="hi" className="text-slate-900">हिन्दी</option>
                <option value="mr" className="text-slate-900">मराठी</option>
              </select>
            </div>

            <button
              type="button"
              onClick={onToggleDarkMode}
              aria-label="Toggle Light/Dark Mode"
              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </header>

        {/* Mobile Secondary Drawer for Extra Modules */}
        {mobileMenuOpen && (
          <div className="lg:hidden bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 py-3 grid grid-cols-2 gap-2">
            {visibleItems.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    onSelectSection(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`flex items-center gap-2 px-3 py-2.5 rounded-xl text-xs font-medium ${
                    activeSection === item.id
                      ? 'bg-[#0F2A4A] text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{t(lang, item.labelKey)}</span>
                </button>
              );
            })}
            <button
              onClick={logout}
              className="col-span-2 flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl text-xs font-medium text-rose-600 bg-rose-50 dark:bg-rose-950/30"
            >
              <LogOut className="w-4 h-4" />
              {t(lang, 'logout')}
            </button>
          </div>
        )}

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Mobile Fixed Bottom Tab Bar (56px height) */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-14 pb-safe bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 grid grid-cols-5 items-center">
        {mobileBottomItems.map((item) => {
          const Icon = item.icon;
          const active = activeSection === item.id;
          return (
            <button
              key={item.id}
              onClick={() => onSelectSection(item.id)}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 ${
                active ? 'text-[#0E9F8E] font-semibold' : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[10px] tracking-tight truncate max-w-[64px]">
                {t(lang, item.labelKey)}
              </span>
            </button>
          );
        })}
      </nav>
    </div>
  );
};
