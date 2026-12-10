import React from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle, ShieldAlert, TrendingUp } from 'lucide-react';
import { useHRStore } from '../../context/HRStoreContext';
import { formatINR } from '../../lib/payrollEngine';

const WEEKDAYS = [
  { label: 'Mon', day: 1 },
  { label: 'Tue', day: 2 },
  { label: 'Wed', day: 3 },
  { label: 'Thu', day: 4 },
  { label: 'Fri', day: 5 },
  { label: 'Sat', day: 6 },
];

export const AnalyticsModule: React.FC = () => {
  const { employees, departments, attendance, leaveRequests, payrollRuns } = useHRStore();

  // Dynamic weekly attendance compliance from live attendance records
  const attendanceTrend = WEEKDAYS.map(({ label, day }) => {
    const dayRecords = attendance.filter(
      (a) => new Date(`${a.attendanceDate}T00:00:00`).getDay() === day
    );
    if (dayRecords.length === 0) return { day: label, present: 0, late: 0 };
    const onTimeCount = dayRecords.filter(
      (a) => a.status === 'present' || a.status === 'half_day'
    ).length;
    const lateCount = dayRecords.filter((a) => a.status === 'late').length;
    return {
      day: label,
      present: Math.round((onTimeCount / dayRecords.length) * 100),
      late: Math.round((lateCount / dayRecords.length) * 100),
    };
  });

  // Department comparison
  const deptComparison = departments.map((d) => {
    const deptEmps = employees.filter((e) => e.departmentId === d.id);
    const deptLate = attendance.filter(
      (a) => deptEmps.some((e) => e.id === a.employeeId) && a.status === 'late'
    ).length;
    return {
      name: d.code,
      staff: deptEmps.length,
      lateMarks: deptLate,
    };
  });

  // Payroll cost breakdown from latest payroll run
  const latestRun = payrollRuns[0];
  const hasPayrollData = Boolean(latestRun && (latestRun.totalNet > 0 || latestRun.totalDeductions > 0));
  const payrollDistribution = hasPayrollData
    ? [
        { name: 'Net Payout', value: latestRun.totalNet },
        { name: 'Statutory (PF/ESI/PT/TDS)', value: latestRun.totalDeductions },
      ]
    : [];
  const COLORS = ['#0E9F8E', '#0F2A4A'];

  // Smart Anomaly Alerts
  const anomalies = [
    ...attendance
      .filter((a) => a.isSuspicious || !a.withinGeofence)
      .map((a) => {
        const emp = employees.find((e) => e.id === a.employeeId);
        return {
          id: a.id,
          title: a.isSuspicious
            ? `Anti-Spoof Flag: ${emp?.fullName ?? 'Staff'} (${emp?.employeeCode ?? '-'})`
            : `Odd Check-In Location: ${emp?.fullName ?? 'Staff'}`,
          detail: a.isSuspicious
            ? `Flags: ${a.antiSpoofFlags.join(', ')} · Face Match ${a.faceMatchScore ?? 0}%`
            : `${a.distanceFromCampusM ?? 0}m outside campus fence (${a.outsideReason ?? 'Pending review'})`,
          severity: a.isSuspicious ? 'high' : 'medium',
        };
      }),
    ...employees
      .filter((e) => attendance.filter((a) => a.employeeId === e.id && a.status === 'late').length >= 2)
      .map((e) => ({
        id: `late-streak-${e.id}`,
        title: `Repeated Lateness Pattern: ${e.fullName}`,
        detail: `${attendance.filter((a) => a.employeeId === e.id && a.status === 'late').length} late arrivals recorded`,
        severity: 'medium',
      })),
  ];

  // Leave heatmap by type
  const leaveHeatmap = ['CL', 'SL', 'EL', 'DL'].map((code) => ({
    code,
    days: leaveRequests.filter((l) => l.leaveCode === code).reduce((s, l) => s + l.totalDays, 0),
  }));

  const departedCount = employees.filter(
    (e) => e.status === 'resigned' || e.status === 'retired'
  ).length;
  const attritionRate =
    employees.length > 0 ? ((departedCount / employees.length) * 100).toFixed(1) : '0.0';
  const activeHeadcount = employees.filter((e) => e.status === 'active').length;

  return (
    <div className="space-y-6">
      {/* Smart Anomaly Alerts */}
      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-semibold flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-rose-600" />
            Smart Anomaly &amp; Anti-Spoofing Alerts ({anomalies.length})
          </h3>
          <span className="text-xs text-slate-500">Live heuristic monitor</span>
        </div>
        {anomalies.length === 0 ? (
          <div className="text-xs text-slate-500 py-4">No attendance or geo-fence anomalies detected.</div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {anomalies.map((an) => (
              <div
                key={an.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 flex items-start gap-3"
              >
                <AlertTriangle
                  className={`w-4 h-4 shrink-0 mt-0.5 ${
                    an.severity === 'high' ? 'text-rose-600' : 'text-amber-600'
                  }`}
                />
                <div className="text-xs">
                  <div className="font-semibold text-slate-900 dark:text-slate-100">{an.title}</div>
                  <div className="text-slate-500 mt-0.5">{an.detail}</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Recharts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
          <h3 className="text-sm font-semibold mb-4 flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-[#0E9F8E]" />
            Weekly Attendance Compliance (%)
          </h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={attendanceTrend}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="day" tick={{ fontSize: 11 }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Line type="monotone" dataKey="present" stroke="#0E9F8E" strokeWidth={2.5} name="On Time %" />
                <Line type="monotone" dataKey="late" stroke="#D97706" strokeWidth={2} name="Late %" />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
          <h3 className="text-sm font-semibold mb-4">Department Headcount vs Late Marks</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={deptComparison}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="staff" fill="#0F2A4A" radius={[4, 4, 0, 0]} name="Staff" />
                <Bar dataKey="lateMarks" fill="#0E9F8E" radius={[4, 4, 0, 0]} name="Late Marks" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
          <h3 className="text-sm font-semibold mb-4">
            Monthly Payroll Cost Split ({formatINR(latestRun?.totalGross ?? 0)})
          </h3>
          {hasPayrollData ? (
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={payrollDistribution} dataKey="value" nameKey="name" innerRadius={55} outerRadius={85}>
                    {payrollDistribution.map((_, idx) => (
                      <Cell key={idx} fill={COLORS[idx % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(v) => formatINR(Number(v ?? 0))} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-60 flex items-center justify-center text-xs text-slate-500">
              No payroll runs generated yet. Run monthly payroll to view cost breakdown.
            </div>
          )}
        </div>

        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          <h3 className="text-sm font-semibold">Leave Utilization Heatmap &amp; Attrition</h3>
          <div className="grid grid-cols-2 gap-3">
            {leaveHeatmap.map((item) => (
              <div key={item.code} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5">
                <div className="text-xs text-slate-500">{item.code} Leave Days</div>
                <div className="mt-1 text-xl font-bold font-mono-nums text-[#0F2A4A] dark:text-teal-300">
                  {item.days}
                </div>
              </div>
            ))}
          </div>
          <div className="text-xs text-slate-500 pt-2 border-t border-slate-100 dark:border-slate-800">
            Staff Attrition: <strong className="font-mono-nums text-slate-900 dark:text-slate-100">{attritionRate}%</strong> · Active Headcount: <strong className="font-mono-nums text-slate-900 dark:text-slate-100">{activeHeadcount}</strong>
          </div>
        </div>
      </div>
    </div>
  );
};
