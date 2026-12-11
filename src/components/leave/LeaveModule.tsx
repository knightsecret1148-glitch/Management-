import React, { useState } from 'react';
import { Calendar, CheckCircle2, Clock, Plus, XCircle } from 'lucide-react';
import { useHRStore } from '../../context/HRStoreContext';
import { useAuth } from '../../hooks/useAuth';
import { leaveRequestSchema } from '../../lib/validation';
import { LeaveCode } from '../../types/hr';
import { useToast } from '../common/Toast';

export const LeaveModule: React.FC = () => {
  const { user } = useAuth();
  const {
    employees,
    leaveTypes,
    leaveBalances,
    leaveRequests,
    holidays,
    submitLeaveRequest,
    reviewLeaveRequest,
  } = useHRStore();
  const { showToast } = useToast();

  const [tab, setTab] = useState<'requests' | 'apply' | 'holidays'>('requests');
  const [form, setForm] = useState({
    leaveTypeId: leaveTypes[0]?.id ?? 'lt-cl',
    startDate: new Date().toISOString().slice(0, 10),
    endDate: new Date().toISOString().slice(0, 10),
    isHalfDay: false,
    halfDaySession: 'forenoon' as 'forenoon' | 'afternoon',
    reason: '',
    substituteEmployeeId: '',
  });
  const [remarksMap, setRemarksMap] = useState<Record<string, string>>({});

  if (!user) return null;
  const currentEmp =
    employees.find(
      (e) =>
        e.id === user.employeeId ||
        (user.email && e.email.trim().toLowerCase() === user.email.trim().toLowerCase())
    ) ?? employees[0];
  const currentEmpId = currentEmp?.id ?? user.id;
  const myDepartmentId = user.departmentId ?? currentEmp?.departmentId;
  const isAdminOrHr = user.role === 'super_admin' || user.role === 'hr_admin';
  const isHod = user.role === 'hod';

  const myBalances = leaveBalances.filter((b) => b.employeeId === currentEmpId);

  const visibleRequests = leaveRequests.filter((lr) => {
    if (isAdminOrHr) return true;
    const emp = employees.find((e) => e.id === lr.employeeId);
    if (isHod && myDepartmentId && emp?.departmentId === myDepartmentId) return true;
    return lr.employeeId === currentEmpId;
  });

  const handleApply = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = leaveRequestSchema.safeParse(form);
    if (!parsed.success) {
      showToast(parsed.error.issues[0]?.message ?? 'Invalid leave request', 'error');
      return;
    }

    const start = new Date(form.startDate);
    const end = new Date(form.endDate);
    if (end < start) {
      showToast('End date cannot be earlier than start date.', 'error');
      return;
    }

    const daysDiff = form.isHalfDay
      ? 0.5
      : Math.max(1, Math.round((end.getTime() - start.getTime()) / 86400000) + 1);

    const lt = leaveTypes.find((t) => t.id === form.leaveTypeId) ?? leaveTypes[0];
    if (!lt) return;

    submitLeaveRequest(
      {
        id: `lr-${Date.now()}`,
        employeeId: currentEmpId,
        leaveTypeId: lt.id,
        leaveCode: lt.code as LeaveCode,
        startDate: form.startDate,
        endDate: form.isHalfDay ? form.startDate : form.endDate,
        isHalfDay: form.isHalfDay,
        halfDaySession: form.isHalfDay ? form.halfDaySession : undefined,
        totalDays: daysDiff,
        reason: form.reason,
        substituteEmployeeId: form.substituteEmployeeId || undefined,
        status: isHod ? 'pending_admin' : 'pending_hod',
        createdAt: new Date().toISOString().slice(0, 10),
      },
      user.fullName,
      user.role
    );
    setForm({ ...form, reason: '' });
    setTab('requests');
    showToast('Leave request submitted to approval pipeline.', 'success');
  };

  return (
    <div className="space-y-6">
      {/* Leave Balance Ledger */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {myBalances.map((bal) => {
          const lt = leaveTypes.find((t) => t.id === bal.leaveTypeId);
          const available = bal.openingBalance + bal.carriedForward + bal.accrued - bal.used;
          return (
            <div key={bal.id} className="rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-4">
              <div className="text-xs text-zinc-500 dark:text-zinc-400">
                {lt?.code} · {lt?.name}
              </div>
              <div className="mt-2 text-2xl font-bold font-mono-nums text-zinc-900 dark:text-stone-100">
                {available} <span className="text-xs font-normal text-zinc-500">days left</span>
              </div>
              <div className="mt-1 text-[11px] text-zinc-500 font-mono-nums">
                Quota {bal.openingBalance} · CF {bal.carriedForward} · Used {bal.used}
              </div>
            </div>
          );
        })}
      </div>

      {/* Tabs */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-1 p-1 bg-zinc-100 dark:bg-zinc-800 rounded-xl">
          {[
            { id: 'requests', label: 'Leave Requests & Approvals' },
            { id: 'apply', label: 'Apply Leave' },
            { id: 'holidays', label: 'Holiday Calendar' },
          ].map((tItem) => (
            <button
              key={tItem.id}
              onClick={() => setTab(tItem.id as typeof tab)}
              className={`px-3.5 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                tab === tItem.id
                  ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-stone-100 shadow-xs'
                  : 'text-zinc-600 dark:text-zinc-400'
              }`}
            >
              {tItem.label}
            </button>
          ))}
        </div>
      </div>

      {/* REQUESTS & MULTI-TIER WORKFLOW */}
      {tab === 'requests' && (
        <div className="rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 divide-y divide-zinc-100 dark:divide-zinc-800">
          {visibleRequests.length === 0 ? (
            <div className="p-10 text-center text-sm text-zinc-500">No leave requests found.</div>
          ) : (
            visibleRequests.map((lr) => {
              const emp = employees.find((e) => e.id === lr.employeeId);
              const sub = employees.find((e) => e.id === lr.substituteEmployeeId);
              const canHodAct = isHod && lr.status === 'pending_hod' && lr.employeeId !== currentEmpId;
              const canAdminAct = isAdminOrHr && (lr.status === 'pending_admin' || lr.status === 'pending_hod');

              return (
                <div key={lr.id} className="p-5 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <div className="text-sm font-semibold text-zinc-900 dark:text-stone-100">
                        {emp?.fullName} ({emp?.employeeCode}) · {lr.leaveCode} ({lr.totalDays} day{lr.totalDays > 1 ? 's' : ''})
                      </div>
                      <div className="text-xs text-zinc-500 font-mono-nums mt-0.5">
                        {lr.startDate} to {lr.endDate}
                        {lr.isHalfDay ? ` · Half Day (${lr.halfDaySession})` : ''}
                        {sub ? ` · Substitute: ${sub.fullName}` : ''}
                      </div>
                    </div>
                    <span
                      className={`text-xs font-semibold capitalize ${
                        lr.status === 'approved'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : lr.status === 'rejected'
                          ? 'text-rose-600'
                          : 'text-amber-600'
                      }`}
                    >
                      {lr.status.replace('_', ' ')}
                    </span>
                  </div>

                  <p className="text-xs text-zinc-700 dark:text-zinc-300">{lr.reason}</p>

                  {/* 3-Step Approval Timeline */}
                  <div className="flex flex-wrap items-center gap-4 text-[11px] text-zinc-500 pt-1">
                    <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                      <CheckCircle2 className="w-3.5 h-3.5" /> 1. Applied ({lr.createdAt})
                    </span>
                    <span className={`inline-flex items-center gap-1 ${lr.hodReviewedAt ? 'text-emerald-700 dark:text-emerald-400' : ''}`}>
                      <Clock className="w-3.5 h-3.5" /> 2. HOD Review {lr.hodReviewedBy ? `(${lr.hodReviewedBy})` : '(Pending)'}
                    </span>
                    <span className={`inline-flex items-center gap-1 ${lr.status === 'approved' ? 'text-emerald-700 dark:text-emerald-400' : ''}`}>
                      <Clock className="w-3.5 h-3.5" /> 3. Principal / HR Final {lr.adminReviewedBy ? `(${lr.adminReviewedBy})` : ''}
                    </span>
                  </div>

                  {(canHodAct || canAdminAct) && (
                    <div className="flex flex-wrap items-center gap-2 pt-2">
                      <input
                        type="text"
                        placeholder="Optional approval/rejection remarks..."
                        value={remarksMap[lr.id] ?? ''}
                        onChange={(e) => setRemarksMap((p) => ({ ...p, [lr.id]: e.target.value }))}
                        className="flex-1 min-w-[200px] rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-1.5 text-xs"
                      />
                      <button
                        onClick={() => {
                          reviewLeaveRequest({
                            id: lr.id,
                            decision: 'approve',
                            remarks: remarksMap[lr.id] ?? 'Approved',
                            reviewerRole: user.role,
                            reviewerName: user.fullName,
                          });
                          showToast('Leave request approved.', 'success');
                        }}
                        className="px-3.5 py-1.5 rounded-xl bg-[#0A0A0C] hover:bg-zinc-800 text-[#F4F2F0] dark:bg-[#F4F2F0] dark:hover:bg-white dark:text-[#0A0A0C] text-xs font-medium inline-flex items-center gap-1 transition-colors"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {canHodAct ? 'HOD Recommend' : 'Final Approve'}
                      </button>
                      <button
                        onClick={() => {
                          reviewLeaveRequest({
                            id: lr.id,
                            decision: 'reject',
                            remarks: remarksMap[lr.id] ?? 'Declined',
                            reviewerRole: user.role,
                            reviewerName: user.fullName,
                          });
                          showToast('Leave request rejected.', 'info');
                        }}
                        className="px-3.5 py-1.5 rounded-xl border border-rose-200 dark:border-rose-800 text-rose-600 text-xs font-medium inline-flex items-center gap-1"
                      >
                        <XCircle className="w-3.5 h-3.5" /> Reject
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* APPLY LEAVE FORM */}
      {tab === 'apply' && (
        <form
          onSubmit={handleApply}
          className="max-w-xl rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-6 space-y-4"
        >
          <h3 className="text-base font-semibold">Apply for Leave</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="sm:col-span-2">
              <label className="block font-medium mb-1">Leave Type</label>
              <select
                value={form.leaveTypeId}
                onChange={(e) => setForm({ ...form, leaveTypeId: e.target.value })}
                className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2"
              >
                {leaveTypes.map((lt) => (
                  <option key={lt.id} value={lt.id}>
                    {lt.code} — {lt.name} ({lt.isPaid ? 'Paid' : 'Unpaid'})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium mb-1">From Date</label>
              <input
                type="date"
                value={form.startDate}
                onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">To Date</label>
              <input
                type="date"
                disabled={form.isHalfDay}
                value={form.isHalfDay ? form.startDate : form.endDate}
                onChange={(e) => setForm({ ...form, endDate: e.target.value })}
                className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 disabled:opacity-50"
              />
            </div>
            <label className="flex items-center gap-2 sm:col-span-2 cursor-pointer">
              <input
                type="checkbox"
                checked={form.isHalfDay}
                onChange={(e) => setForm({ ...form, isHalfDay: e.target.checked })}
              />
              <span>Half-Day Leave</span>
            </label>
            {form.isHalfDay && (
              <select
                value={form.halfDaySession}
                onChange={(e) => setForm({ ...form, halfDaySession: e.target.value as 'forenoon' | 'afternoon' })}
                className="sm:col-span-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2"
              >
                <option value="forenoon">Forenoon (First Half)</option>
                <option value="afternoon">Afternoon (Second Half)</option>
              </select>
            )}
            <div className="sm:col-span-2">
              <label className="block font-medium mb-1">Substitute Faculty (Optional for Lecture Load)</label>
              <select
                value={form.substituteEmployeeId}
                onChange={(e) => setForm({ ...form, substituteEmployeeId: e.target.value })}
                className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2"
              >
                <option value="">None</option>
                {employees.filter((e) => e.id !== currentEmpId && e.category === 'teaching').map((e) => (
                  <option key={e.id} value={e.id}>{e.fullName}</option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block font-medium mb-1">Reason</label>
              <textarea
                rows={3}
                required
                value={form.reason}
                onChange={(e) => setForm({ ...form, reason: e.target.value })}
                placeholder="State reason or University duty reference..."
                className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2"
              />
            </div>
          </div>
          <button
            type="submit"
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#0A0A0C] hover:bg-zinc-800 text-[#F4F2F0] dark:bg-[#F4F2F0] dark:hover:bg-white dark:text-[#0A0A0C] text-xs font-medium inline-flex items-center gap-1.5 transition-colors"
          >
            <Plus className="w-4 h-4" /> Submit Leave Application
          </button>
        </form>
      )}

      {/* HOLIDAY CALENDAR */}
      {tab === 'holidays' && (
        <div className="rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-5">
          <h3 className="text-sm font-semibold mb-4 flex items-center gap-2">
            <Calendar className="w-4 h-4 text-zinc-900 dark:text-stone-100" />
            2026 Academic &amp; Maharashtra Gazetted Holidays
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {holidays.map((h) => (
              <div key={h.id} className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-3.5 text-xs">
                <div className="font-mono-nums text-zinc-900 dark:text-stone-100 font-semibold">{h.date}</div>
                <div className="font-semibold text-zinc-900 dark:text-stone-100 mt-0.5">{h.name}</div>
                <div className="text-[11px] text-zinc-500 capitalize mt-0.5">{h.type.replace('_', ' ')}</div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
