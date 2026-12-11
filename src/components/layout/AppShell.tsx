import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Bell,
  BellRing,
  BookOpen,
  Briefcase,
  CalendarClock,
  Camera,
  CheckCheck,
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
import {
  BrowserNotifPermission,
  getBrowserNotificationPermission,
  loadDismissedNotifIds,
  requestBrowserNotificationPermission,
  saveDismissedNotifIds,
  triggerBrowserNotification,
} from '../../lib/notifications';
import { formatINR } from '../../lib/payrollEngine';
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
  const {
    settings,
    leaveRequests,
    attendance,
    notices,
    employees,
    payslips,
    payrollRuns,
    tickets,
    markNoticeRead,
  } = useHRStore();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifPermission, setNotifPermission] = useState<BrowserNotifPermission>(() =>
    getBrowserNotificationPermission()
  );

  const userNotifKey = user?.id ?? 'guest';
  const [dismissedIds, setDismissedIds] = useState<string[]>(() =>
    loadDismissedNotifIds(userNotifKey)
  );
  const prevNotifIdsRef = useRef<Set<string> | null>(null);

  useEffect(() => {
    setDismissedIds(loadDismissedNotifIds(userNotifKey));
    prevNotifIdsRef.current = null;
  }, [userNotifKey]);

  const myEmp = useMemo(
    () =>
      user
        ? employees.find(
            (e) =>
              e.id === user.employeeId ||
              (user.email && e.email.trim().toLowerCase() === user.email.trim().toLowerCase())
          )
        : undefined,
    [employees, user]
  );

  const allNotifications = useMemo(() => {
    if (!user) return [];
    const list: Array<{
      id: string;
      title: string;
      detail: string;
      target: NavSection;
      urgent?: boolean;
      noticeId?: string;
    }> = [];

    const isAdminOrHr = user.role === 'super_admin' || user.role === 'hr_admin';
    const isHod = user.role === 'hod';

    if (isAdminOrHr) {
      const pendingLeaves = leaveRequests.filter(
        (l) => l.status === 'pending_admin' || l.status === 'pending_hod'
      );
      if (pendingLeaves.length > 0) {
        list.push({
          id: `notif-leaves-admin-${pendingLeaves.map((l) => l.id).join('_')}`,
          title: `${pendingLeaves.length} Leave Request(s) Pending Approval`,
          detail: 'Review faculty & staff leave applications',
          target: 'leave',
        });
      }

      const outsideQueue = attendance.filter((a) => a.outsideRequestStatus === 'pending_admin');
      if (outsideQueue.length > 0) {
        list.push({
          id: `notif-outside-admin-${outsideQueue.map((a) => a.id).join('_')}`,
          title: `${outsideQueue.length} Outside-Campus Punch(es)`,
          detail: 'Requires geofence override decision',
          target: 'attendance',
          urgent: true,
        });
      }

      const openTickets = tickets.filter((tk) => tk.status === 'open');
      if (openTickets.length > 0) {
        list.push({
          id: `notif-tickets-admin-${openTickets.map((tk) => tk.id).join('_')}`,
          title: `${openTickets.length} Open Helpdesk Ticket(s)`,
          detail: openTickets[0].subject,
          target: 'operations',
        });
      }
    } else if (isHod && myEmp) {
      const deptPending = leaveRequests.filter((l) => {
        const emp = employees.find((e) => e.id === l.employeeId);
        return (
          l.status === 'pending_hod' &&
          emp?.departmentId === myEmp.departmentId &&
          l.employeeId !== myEmp.id
        );
      });
      if (deptPending.length > 0) {
        list.push({
          id: `notif-leaves-hod-${deptPending.map((l) => l.id).join('_')}`,
          title: `${deptPending.length} Dept Leave(s) Need HOD Review`,
          detail: 'Approve or forward to Principal',
          target: 'leave',
        });
      }
    }

    // Personal leave pipeline & decisions for the logged-in staff member
    if (myEmp) {
      const myLeaves = leaveRequests.filter((l) => l.employeeId === myEmp.id);
      myLeaves.slice(0, 5).forEach((l) => {
        if (l.status === 'approved') {
          list.push({
            id: `notif-leave-approved-${l.id}`,
            title: `Leave Approved (${l.leaveCode})`,
            detail: `${l.totalDays} day(s) from ${l.startDate} approved by ${l.adminReviewedBy ?? 'Admin'}`,
            target: 'leave',
          });
        } else if (l.status === 'rejected') {
          list.push({
            id: `notif-leave-rejected-${l.id}`,
            title: `Leave Declined (${l.leaveCode})`,
            detail: l.adminRemarks || `${l.totalDays} day(s) from ${l.startDate} was not approved`,
            target: 'leave',
            urgent: true,
          });
        } else if (l.status === 'pending_admin') {
          list.push({
            id: `notif-leave-fwd-${l.id}`,
            title: `Leave Forwarded to Principal (${l.leaveCode})`,
            detail: `HOD reviewed · awaiting final approval`,
            target: 'leave',
          });
        } else if (l.status === 'pending_hod') {
          list.push({
            id: `notif-leave-pend-${l.id}`,
            title: `Leave Application Submitted (${l.leaveCode})`,
            detail: `${l.totalDays} day(s) from ${l.startDate} awaiting HOD review`,
            target: 'leave',
          });
        }
      });

      // Personal outside-campus attendance decisions
      attendance
        .filter(
          (a) =>
            a.employeeId === myEmp.id &&
            (a.outsideRequestStatus === 'approved' || a.outsideRequestStatus === 'rejected')
        )
        .slice(0, 3)
        .forEach((a) => {
          const approved = a.outsideRequestStatus === 'approved';
          list.push({
            id: `notif-outside-${a.id}-${a.outsideRequestStatus}`,
            title: approved ? 'Outside-Campus Punch Approved' : 'Outside-Campus Punch Rejected',
            detail: `${a.attendanceDate} · ${a.outsideReason ?? 'Geo-fence override review'}`,
            target: 'attendance',
            urgent: !approved,
          });
        });

      // Payslip ready alerts for finalized/paid payroll runs
      const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      payslips
        .filter((ps) => ps.employeeId === myEmp.id)
        .forEach((ps) => {
          const run = payrollRuns.find((r) => r.id === ps.payrollRunId);
          if (run && (run.status === 'locked' || run.status === 'paid')) {
            list.push({
              id: `notif-payslip-${ps.id}-${run.status}`,
              title: `Payslip Ready (${MONTH_NAMES[ps.month - 1]} ${ps.year})`,
              detail: `Net Pay ${formatINR(ps.netPay)} · ${run.status === 'paid' ? 'Salary Disbursed' : 'Finalized'}`,
              target: 'payroll',
            });
          }
        });

      // Personal helpdesk ticket updates
      tickets
        .filter((tk) => tk.employeeId === myEmp.id && tk.status !== 'open')
        .slice(0, 3)
        .forEach((tk) => {
          list.push({
            id: `notif-ticket-${tk.id}-${tk.status}`,
            title: `Ticket ${tk.status === 'resolved' ? 'Resolved' : 'Updated'}: ${tk.subject}`,
            detail: tk.resolutionNotes || `Status changed to ${tk.status.replace('_', ' ')}`,
            target: 'operations',
          });
        });
    }

    // Unread notices & circulars (respecting optional targetDepartmentId)
    const unreadNotices = notices.filter(
      (n) =>
        (!n.targetDepartmentId || !myEmp || n.targetDepartmentId === myEmp.departmentId || isAdminOrHr) &&
        (!myEmp || !n.readBy.includes(myEmp.id))
    );
    unreadNotices.slice(0, 5).forEach((n) => {
      list.push({
        id: `notif-notice-${n.id}`,
        title: n.title,
        detail: `${n.priority.toUpperCase()} circular · ${n.publishedBy}`,
        target: 'operations',
        urgent: n.priority === 'urgent',
        noticeId: n.id,
      });
    });

    return list;
  }, [user, myEmp, leaveRequests, attendance, tickets, employees, payslips, payrollRuns, notices]);

  const notifications = useMemo(
    () => allNotifications.filter((n) => !dismissedIds.includes(n.id)),
    [allNotifications, dismissedIds]
  );

  // Fire browser/PWA push notifications when new alerts arrive during an active session
  useEffect(() => {
    const currentIds = new Set(notifications.map((n) => n.id));
    if (prevNotifIdsRef.current === null) {
      prevNotifIdsRef.current = currentIds;
      return;
    }

    if (settings.pushAlertsEnabled && notifPermission === 'granted') {
      notifications.forEach((n) => {
        if (!prevNotifIdsRef.current?.has(n.id)) {
          triggerBrowserNotification({ title: n.title, body: n.detail, tag: n.id });
        }
      });
    }
    prevNotifIdsRef.current = currentIds;
  }, [notifications, settings.pushAlertsEnabled, notifPermission]);

  if (!user) return null;
  const lang = user.preferredLanguage;
  const visibleItems = NAV_ITEMS.filter((item) => item.roles.includes(user.role));
  const mobileBottomItems = visibleItems.slice(0, 5);

  const dismissNotification = (n: (typeof notifications)[number]) => {
    if (n.noticeId && myEmp) {
      markNoticeRead(n.noticeId, myEmp.id);
    }
    setDismissedIds((prev) => {
      if (prev.includes(n.id)) return prev;
      const next = [...prev, n.id];
      saveDismissedNotifIds(userNotifKey, next);
      return next;
    });
  };

  const dismissAllNotifications = () => {
    notifications.forEach((n) => {
      if (n.noticeId && myEmp) markNoticeRead(n.noticeId, myEmp.id);
    });
    const next = Array.from(new Set([...dismissedIds, ...notifications.map((n) => n.id)]));
    setDismissedIds(next);
    saveDismissedNotifIds(userNotifKey, next);
  };

  const handleEnableBrowserPush = async () => {
    const perm = await requestBrowserNotificationPermission();
    setNotifPermission(perm);
    if (perm === 'granted') {
      triggerBrowserNotification({
        title: 'edukHR Push Alerts Enabled',
        body: 'You will now receive browser notifications for approvals, circulars, and payslips.',
        tag: 'edukhr-push-enabled',
      });
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F5F3] dark:bg-[#09090B] text-zinc-900 dark:text-stone-100 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-[#0A0A0C] text-[#F4F2F0] border-r border-zinc-800">
        <div className="h-16 px-5 flex items-center gap-3 border-b border-white/10">
          <img
            src={COLLEGE_LOGO_URL}
            alt="edukHR Logo"
            className="w-9 h-9 rounded-lg object-cover shrink-0"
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
                    ? 'bg-[#F4F2F0] text-[#0A0A0C] font-semibold'
                    : 'text-zinc-300 hover:bg-zinc-900 hover:text-white'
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
              <div className="text-[11px] text-zinc-400 truncate">{ROLE_LABELS[user.role]}</div>
            </div>
            <button
              onClick={logout}
              title={t(lang, 'logout')}
              className="p-2 rounded-lg hover:bg-zinc-900 text-zinc-300 shrink-0"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0 pb-16 lg:pb-0">
        {/* Top Bar (compact h-12 on mobile to respect 15% sticky height cap) */}
        <header className="sticky top-0 z-30 h-12 lg:h-16 bg-white/95 dark:bg-zinc-950/95 backdrop-blur-md border-b border-zinc-200 dark:border-zinc-800 px-4 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="lg:hidden font-bold text-sm text-[#0A0A0C] dark:text-white whitespace-nowrap truncate"
            >
              edukHR
            </button>
            <div className="hidden lg:block text-sm font-semibold text-zinc-900 dark:text-stone-100 whitespace-nowrap">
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
                className="relative min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <Bell className="w-4 h-4" />
                {notifications.length > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center font-mono-nums">
                    {notifications.length}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-xl z-50 overflow-hidden">
                  <div className="px-4 py-2.5 border-b border-zinc-100 dark:border-zinc-800 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold">{t(lang, 'notifications')}</span>
                      <span className="text-[11px] text-zinc-500 font-mono-nums">{notifications.length}</span>
                    </div>
                    {notifications.length > 0 && (
                      <button
                        type="button"
                        onClick={dismissAllNotifications}
                        className="text-[11px] font-medium text-zinc-900 dark:text-stone-100 hover:underline inline-flex items-center gap-1"
                      >
                        <CheckCheck className="w-3 h-3" /> Mark all read
                      </button>
                    )}
                  </div>
                  {notifications.length === 0 ? (
                    <div className="p-4 text-xs text-zinc-500 text-center">
                      {t(lang, 'noNotifications')}
                    </div>
                  ) : (
                    <div className="divide-y divide-zinc-100 dark:divide-zinc-800 max-h-72 overflow-y-auto">
                      {notifications.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => {
                            dismissNotification(n);
                            onSelectSection(n.target);
                            setNotifOpen(false);
                          }}
                          className="w-full text-left px-4 py-3 hover:bg-zinc-50 dark:hover:bg-zinc-800/60 space-y-0.5"
                        >
                          <div className={`text-xs font-semibold ${n.urgent ? 'text-rose-600 dark:text-rose-400' : 'text-zinc-900 dark:text-stone-100'}`}>
                            {n.title}
                          </div>
                          <div className="text-[11px] text-zinc-500">{n.detail}</div>
                        </button>
                      ))}
                    </div>
                  )}
                  {settings.pushAlertsEnabled && notifPermission === 'default' && (
                    <div className="px-4 py-2.5 border-t border-zinc-100 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/50">
                      <button
                        type="button"
                        onClick={handleEnableBrowserPush}
                        className="w-full py-1.5 px-3 rounded-lg bg-[#0A0A0C] hover:bg-zinc-800 text-[#F4F2F0] dark:bg-[#F4F2F0] dark:hover:bg-white dark:text-[#0A0A0C] text-[11px] font-medium inline-flex items-center justify-center gap-1.5"
                      >
                        <BellRing className="w-3.5 h-3.5" /> Enable Device Push Alerts
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="flex items-center gap-1 border border-zinc-200 dark:border-zinc-700 rounded-xl px-2 py-1">
              <Globe className="w-3.5 h-3.5 text-zinc-500" />
              <select
                aria-label="Language"
                value={lang}
                onChange={(e) => setLanguage(e.target.value as LanguageCode)}
                className="bg-transparent text-xs font-medium text-zinc-700 dark:text-zinc-200 focus:outline-none"
              >
                <option value="en" className="text-zinc-900">EN</option>
                <option value="hi" className="text-zinc-900">हिन्दी</option>
                <option value="mr" className="text-zinc-900">मराठी</option>
              </select>
            </div>

            <button
              type="button"
              onClick={onToggleDarkMode}
              aria-label="Toggle Light/Dark Mode"
              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </header>

        {/* Mobile Secondary Drawer for Extra Modules */}
        {mobileMenuOpen && (
          <div className="lg:hidden bg-white dark:bg-zinc-900 border-b border-zinc-200 dark:border-zinc-800 px-4 py-3 grid grid-cols-2 gap-2">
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
                      ? 'bg-[#0A0A0C] text-[#F4F2F0] dark:bg-[#F4F2F0] dark:text-[#0A0A0C]'
                      : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200'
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
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-14 pb-safe bg-white/95 dark:bg-zinc-950/95 backdrop-blur-md border-t border-zinc-200 dark:border-zinc-800 grid grid-cols-5 items-center">
        {mobileBottomItems.map((item) => {
          const Icon = item.icon;
          const active = activeSection === item.id;
          return (
            <button
              key={item.id}
              onClick={() => onSelectSection(item.id)}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 ${
                active ? 'text-[#0A0A0C] dark:text-[#F4F2F0] font-semibold' : 'text-zinc-500 dark:text-zinc-400'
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
