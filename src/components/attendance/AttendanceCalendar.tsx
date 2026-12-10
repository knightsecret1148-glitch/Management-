import React, { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { AttendanceRecord, Holiday } from '../../types/hr';

interface AttendanceCalendarProps {
  employeeId: string;
  records: AttendanceRecord[];
  holidays: Holiday[];
}

const STATUS_STYLE: Record<string, string> = {
  present: 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
  late: 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800',
  half_day: 'bg-sky-50 dark:bg-sky-950/40 text-sky-800 dark:text-sky-300 border-sky-200 dark:border-sky-800',
  absent: 'bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-300 border-rose-200 dark:border-rose-800',
  on_leave: 'bg-indigo-50 dark:bg-indigo-950/40 text-indigo-800 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800',
  holiday: 'bg-teal-50 dark:bg-teal-950/40 text-teal-800 dark:text-teal-300 border-teal-200 dark:border-teal-800',
  weekly_off: 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700',
};

export const AttendanceCalendar: React.FC<AttendanceCalendarProps> = ({
  employeeId,
  records,
  holidays,
}) => {
  const now = new Date();
  const [month, setMonth] = useState(now.getMonth());
  const [year, setYear] = useState(now.getFullYear());

  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const firstWeekday = new Date(year, month, 1).getDay();
  const monthLabel = new Date(year, month, 1).toLocaleString('en-IN', { month: 'long', year: 'numeric' });

  const prevMonth = () => {
    if (month === 0) {
      setMonth(11);
      setYear((y) => y - 1);
    } else setMonth((m) => m - 1);
  };
  const nextMonth = () => {
    if (month === 11) {
      setMonth(0);
      setYear((y) => y + 1);
    } else setMonth((m) => m + 1);
  };

  return (
    <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          Monthly Attendance Calendar
        </h3>
        <div className="flex items-center gap-2">
          <button
            onClick={prevMonth}
            aria-label="Previous month"
            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="text-xs font-semibold min-w-[120px] text-center">{monthLabel}</span>
          <button
            onClick={nextMonth}
            aria-label="Next month"
            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-medium text-slate-500 mb-2">
        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
          <div key={d}>{d}</div>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-1.5">
        {Array.from({ length: firstWeekday }).map((_, i) => (
          <div key={`empty-${i}`} className="h-12" />
        ))}
        {Array.from({ length: daysInMonth }).map((_, idx) => {
          const day = idx + 1;
          const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
          const rec = records.find((r) => r.employeeId === employeeId && r.attendanceDate === dateStr);
          const hol = holidays.find((h) => h.date === dateStr);
          const isSunday = new Date(year, month, day).getDay() === 0;
          const status = rec?.status ?? (hol ? 'holiday' : isSunday ? 'weekly_off' : '');

          return (
            <div
              key={dateStr}
              title={hol?.name ?? (rec ? `${rec.status.toUpperCase()} (${rec.lateMinutes}m late)` : dateStr)}
              className={`h-12 rounded-lg border p-1.5 flex flex-col justify-between text-left ${
                status
                  ? STATUS_STYLE[status]
                  : 'border-slate-100 dark:border-slate-800 text-slate-700 dark:text-slate-300'
              }`}
            >
              <span className="text-[11px] font-mono-nums font-semibold">{day}</span>
              {status && (
                <span className="text-[9px] font-medium uppercase truncate">
                  {status.replace('_', ' ')}
                </span>
              )}
            </div>
          );
        })}
      </div>

      <div className="mt-4 flex flex-wrap gap-3 text-[11px] text-slate-600 dark:text-slate-400">
        <span>Present: Green</span>
        <span>·</span>
        <span>Late: Amber</span>
        <span>·</span>
        <span>Half Day: Sky</span>
        <span>·</span>
        <span>Holiday: Teal</span>
        <span>·</span>
        <span>Weekly Off: Gray</span>
      </div>
    </div>
  );
};
