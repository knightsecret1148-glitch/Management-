import React from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Cake,
  CalendarClock,
  Camera,
  CreditCard,
  Megaphone,
  Users,
} from 'lucide-react';
import { useHRStore } from '../../context/HRStoreContext';
import { useAuth } from '../../hooks/useAuth';
import { t } from '../../lib/i18n';
import { formatINR } from '../../lib/payrollEngine';
import { NavSection } from '../layout/AppShell';

interface DashboardModuleProps {
  onNavigate: (section: NavSection) => void;
}

export const DashboardModule: React.FC<DashboardModuleProps> = ({ onNavigate }) => {
  const { user } = useAuth();
  const { employees, attendance, leaveRequests, payrollRuns, notices } = useHRStore();

  if (!user) return null;
  const lang = user.preferredLanguage;
  const currentEmp =
    employees.find(
      (e) =>
        e.id === user.employeeId ||
        (user.email && e.email.trim().toLowerCase() === user.email.trim().toLowerCase())
    ) ?? employees[0];
  const myDepartmentId = user.departmentId ?? currentEmp?.departmentId;
  const todayStr = new Date().toISOString().slice(0, 10);
  const todayMonthDay = todayStr.slice(5); // MM-DD

  const isAdminOrHr = user.role === 'super_admin' || user.role === 'hr_admin';
  const isHod = user.role === 'hod';

  const scopedEmployees = isHod
    ? employees.filter((e) => !myDepartmentId || e.departmentId === myDepartmentId)
    : employees;
  const scopedAttendance = isHod
    ? attendance.filter((a) => scopedEmployees.some((e) => e.id === a.employeeId))
    : attendance;
  const scopedLeaves = isHod
    ? leaveRequests.filter((l) => scopedEmployees.some((e) => e.id === l.employeeId))
    : leaveRequests;

  const myTodayPunch = currentEmp
    ? attendance.find((a) => a.employeeId === currentEmp.id && a.attendanceDate === todayStr)
    : undefined;
  const presentTodayCount = scopedAttendance.filter((a) => a.attendanceDate === todayStr).length;
  const pendingLeavesCount = scopedLeaves.filter((l) => l.status.startsWith('pending')).length;
  const latestRun = payrollRuns[0];
  const suspiciousCount = scopedAttendance.filter((a) => a.isSuspicious).length;

  // Birthdays & Work Anniversaries matching today's MM-DD
  const celebrations = employees.filter(
    (e) => (e.dob ?? '').slice(5) === todayMonthDay || (e.joiningDate ?? '').slice(5) === todayMonthDay
  );

  return (
    <div className="space-y-6">
      {/* Primary Hero Check-In Banner */}
      <div className="rounded-xl bg-[#0A0A0C] text-[#F4F2F0] border border-zinc-800/80 p-6 flex flex-col md:flex-row md:items-center justify-between gap-5">
        <div>
          <div className="text-xs text-zinc-400">
            {t(lang, 'goodMorning')}, {user.fullName}
          </div>
          <h1 className="text-xl sm:text-2xl font-bold mt-1 text-balance">
            {t(lang, 'collegeSubtitle')}
          </h1>
          <p className="text-xs text-zinc-300 mt-1.5">
            {myTodayPunch?.checkInAt
              ? `${t(lang, 'checkedInAt')} ${new Date(myTodayPunch.checkInAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })} (${myTodayPunch.status.toUpperCase()})`
              : 'No campus check-in logged yet for today.'}
          </p>
        </div>

        <button
          onClick={() => onNavigate('attendance')}
          className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#F4F2F0] hover:bg-white text-[#0A0A0C] text-sm font-semibold inline-flex items-center justify-center gap-2 shrink-0 transition-colors"
        >
          <Camera className="w-4 h-4" />
          {myTodayPunch?.checkInAt && !myTodayPunch?.checkOutAt
            ? t(lang, 'checkOut')
            : t(lang, 'checkIn')}
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-4">
          <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
            <span>{t(lang, 'presentToday')}</span>
            <Users className="w-4 h-4 text-zinc-900 dark:text-stone-100" />
          </div>
          <div className="mt-2 text-2xl font-bold font-mono-nums">
            {presentTodayCount} <span className="text-xs font-normal text-zinc-500">/ {scopedEmployees.length}</span>
          </div>
        </div>

        <div className="rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-4">
          <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
            <span>{t(lang, 'pendingApprovals')}</span>
            <CalendarClock className="w-4 h-4 text-amber-600" />
          </div>
          <div className="mt-2 text-2xl font-bold font-mono-nums">{pendingLeavesCount}</div>
        </div>

        <div className="rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-4">
          <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
            <span>{t(lang, 'monthlyPayroll')}</span>
            <CreditCard className="w-4 h-4 text-zinc-900 dark:text-stone-100" />
          </div>
          <div className="mt-2 text-xl sm:text-2xl font-bold font-mono-nums">
            {formatINR(latestRun?.totalNet ?? 0)}
          </div>
        </div>

        <div className="rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-4">
          <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
            <span>Anomaly Flags</span>
            <AlertTriangle className="w-4 h-4 text-rose-600" />
          </div>
          <div className="mt-2 text-2xl font-bold font-mono-nums text-rose-600">{suspiciousCount}</div>
        </div>
      </div>

      {/* Two-Column Action & Notice Feed */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold flex items-center gap-2">
              <Megaphone className="w-4 h-4 text-zinc-900 dark:text-stone-100" />
              Recent Notices &amp; Circulars
            </h3>
            <button
              onClick={() => onNavigate('operations')}
              className="text-xs font-medium text-zinc-900 dark:text-stone-100 hover:underline inline-flex items-center gap-1"
            >
              View all <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {notices.slice(0, 3).map((n) => (
              <div key={n.id} className="py-3 text-xs space-y-1">
                <div className="font-semibold text-zinc-900 dark:text-stone-100">{n.title}</div>
                <p className="text-zinc-600 dark:text-zinc-400 line-clamp-2">{n.body}</p>
                <div className="text-[11px] text-zinc-500">{n.publishedBy} · {n.createdAt}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 space-y-4">
          {/* Birthdays & Work Anniversaries */}
          <div className="rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-5 space-y-3">
            <h3 className="text-sm font-semibold flex items-center gap-2">
              <Cake className="w-4 h-4 text-zinc-900 dark:text-stone-100" />
              Birthdays &amp; Work Anniversaries
            </h3>
            {celebrations.length === 0 ? (
              <p className="text-xs text-zinc-500">No staff milestones today.</p>
            ) : (
              celebrations.map((emp) => {
                const isBday = emp.dob.slice(5) === todayMonthDay;
                const years = new Date().getFullYear() - Number(emp.joiningDate.slice(0, 4));
                return (
                  <div key={emp.id} className="text-xs flex items-center justify-between py-1.5 border-b last:border-0 border-zinc-100 dark:border-zinc-800">
                    <span className="font-medium">{emp.fullName}</span>
                    <span className="text-zinc-900 dark:text-stone-100 font-semibold">
                      {isBday ? 'Birthday Today' : `${years} Yr Work Anniversary`}
                    </span>
                  </div>
                );
              })
            )}
          </div>

          {/* Quick Links */}
          <div className="rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-5 space-y-2.5">
            <h3 className="text-sm font-semibold">Quick Actions</h3>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <button onClick={() => onNavigate('leave')} className="p-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 hover:border-zinc-900 dark:hover:border-stone-300 text-left font-medium transition-colors">
                Apply Leave / Duty
              </button>
              <button onClick={() => onNavigate('payroll')} className="p-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 hover:border-zinc-900 dark:hover:border-stone-300 text-left font-medium transition-colors">
                Download Payslip
              </button>
              {(isAdminOrHr || isHod) && (
                <>
                  <button onClick={() => onNavigate('employees')} className="p-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 hover:border-zinc-900 dark:hover:border-stone-300 text-left font-medium transition-colors">
                    Staff Directory
                  </button>
                  <button onClick={() => onNavigate('ai')} className="p-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 hover:border-zinc-900 dark:hover:border-stone-300 text-left font-medium transition-colors">
                    Ask AI Insights
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
