import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Clock,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  FileSpreadsheet,
  MapPin,
  ShieldAlert,
  Users,
  WifiOff,
  X,
  XCircle,
} from 'lucide-react';
import { useHRStore } from '../../context/HRStoreContext';
import { useAuth } from '../../hooks/useAuth';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { exportAttendanceExcel, exportAttendancePDF } from '../../lib/exportUtils';
import { enqueueAttendancePunch, getOfflineQueue, removeQueuedPunch } from '../../lib/offlineQueue';
import { evaluateGeoFence, getDeviceMetadata, runAntiSpoofChecks } from '../../lib/geo';
import { AttendanceRecord, AttendanceStatus } from '../../types/hr';
import { useToast } from '../common/Toast';
import { AttendanceCalendar } from './AttendanceCalendar';
import { CameraSelfieModal } from './CameraSelfieModal';

export const AttendanceModule: React.FC = () => {
  const { user } = useAuth();
  const {
    employees,
    departments,
    campuses,
    shifts,
    attendance,
    holidays,
    settings,
    realtimeConnected,
    recordAttendance,
    correctAttendance,
    reviewOutsideRequest,
  } = useHRStore();
  const { showToast } = useToast();
  const isOnline = useOnlineStatus();

  const [punchModalAction, setPunchModalAction] = useState<'check_in' | 'check_out' | null>(null);
  const [filterDate, setFilterDate] = useState(new Date().toISOString().slice(0, 10));
  const [filterDept, setFilterDept] = useState('all');
  const [filterStatus, setFilterStatus] = useState('all');
  const [calendarEmployeeId, setCalendarEmployeeId] = useState(user?.employeeId ?? employees[0]?.id ?? '');
  const [editingRecord, setEditingRecord] = useState<AttendanceRecord | null>(null);
  const [inspectRecord, setInspectRecord] = useState<AttendanceRecord | null>(null);
  const [correctionStatus, setCorrectionStatus] = useState<AttendanceStatus>('present');
  const [correctionReason, setCorrectionReason] = useState('');

  const currentEmp =
    employees.find(
      (e) =>
        e.id === user?.employeeId ||
        (user?.email && e.email.trim().toLowerCase() === user.email.trim().toLowerCase())
    ) ?? employees[0];
  const myDepartmentId = user?.departmentId ?? currentEmp?.departmentId;
  const myDepartment = departments.find((d) => d.id === myDepartmentId);
  const todayStr = new Date().toISOString().slice(0, 10);
  const myTodayRecord = attendance.find(
    (a) => a.employeeId === currentEmp?.id && a.attendanceDate === todayStr
  );

  // Retry queued offline attendance punches automatically when online
  useEffect(() => {
    if (!isOnline || !user) return;
    const queued = getOfflineQueue();
    if (queued.length === 0) return;

    queued.forEach(async (item) => {
      const emp = employees.find((e) => e.id === item.employeeId);
      if (!emp) return;
      const shift = shifts.find((s) => s.id === emp.shiftId) ?? shifts[0];
      const geoEval = evaluateGeoFence(item.latitude, item.longitude, campuses);
      const spoofCheck = runAntiSpoofChecks({
        lat: item.latitude,
        lng: item.longitude,
        accuracy: item.accuracy,
        maxAccuracyAllowed: settings.maxGpsAccuracyM,
        recentEmployeeAttendance: attendance.filter((a) => a.employeeId === emp.id).slice(0, 3),
        faceMatchScore: item.faceMatchScore,
      });

      const punchDate = new Date(item.queuedAtIso);
      const [shH, shM] = shift.startTime.split(':').map(Number);
      const curMinutes = punchDate.getHours() * 60 + punchDate.getMinutes();
      const lateThreshold = shH * 60 + shM + shift.graceMinutes;
      const lateMinutes = item.action === 'check_in' ? Math.max(0, curMinutes - lateThreshold) : 0;

      const rec: AttendanceRecord = {
        id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        employeeId: item.employeeId,
        attendanceDate: item.queuedAtIso.slice(0, 10),
        shiftId: shift.id,
        campusId: geoEval.nearestCampus?.id ?? campuses[0]?.id,
        checkInAt: item.action === 'check_in' ? item.queuedAtIso : undefined,
        checkOutAt: item.action === 'check_out' ? item.queuedAtIso : undefined,
        checkInLat: item.latitude,
        checkInLng: item.longitude,
        checkInAccuracy: item.accuracy,
        distanceFromCampusM: geoEval.distanceMeters,
        withinGeofence: geoEval.withinFence,
        outsideRequestStatus: geoEval.withinFence ? undefined : 'pending_admin',
        outsideReason: item.outsideReason,
        checkInSelfieUrl: item.selfieDataUrl,
        faceMatchScore: item.faceMatchScore,
        isSuspicious: spoofCheck.flags.length > 0,
        antiSpoofFlags: spoofCheck.flags,
        deviceInfo: getDeviceMetadata(),
        status: lateMinutes > 0 ? 'late' : 'present',
        lateMinutes,
        overtimeMinutes: 0,
        workingMinutes: 0,
        syncedFromOffline: true,
      };
      await recordAttendance(rec, user.fullName, user.role);
      removeQueuedPunch(item.id);
    });
    showToast(`Synced ${queued.length} offline attendance punch(es) to server.`, 'success');
  }, [isOnline, user, employees, campuses, shifts, settings.maxGpsAccuracyM, attendance, recordAttendance, showToast]);

  if (!user) return null;
  if (!currentEmp) {
    return (
      <div className="rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-8 text-center text-sm text-zinc-500">
        No active staff profile found. Add a staff member in Staff Directory to record attendance.
      </div>
    );
  }

  const isAdminOrHr = user.role === 'super_admin' || user.role === 'hr_admin';
  const isHod = user.role === 'hod';

  const handlePunchSubmit = async (payload: Parameters<React.ComponentProps<typeof CameraSelfieModal>['onSubmit']>[0]) => {
    const action = punchModalAction!;
    setPunchModalAction(null);

    if (!isOnline) {
      enqueueAttendancePunch({
        id: `off-${Date.now()}`,
        action,
        employeeId: currentEmp.id,
        latitude: payload.latitude,
        longitude: payload.longitude,
        accuracy: payload.accuracy,
        selfieDataUrl: payload.selfie.dataUrl,
        faceMatchScore: payload.selfie.faceMatchScore,
        outsideReason: payload.outsideReason,
        queuedAtIso: new Date().toISOString(),
      });
      showToast('Offline: Check-in saved to retry queue and will sync when connected.', 'info');
      return;
    }

    const shift = shifts.find((s) => s.id === currentEmp.shiftId) ?? shifts[0];
    const now = new Date(payload.serverIso);
    const [shH, shM] = shift.startTime.split(':').map(Number);
    const curMinutes = now.getHours() * 60 + now.getMinutes();
    const lateThreshold = shH * 60 + shM + shift.graceMinutes;
    const lateMins = action === 'check_in' ? Math.max(0, curMinutes - lateThreshold) : myTodayRecord?.lateMinutes ?? 0;

    if (action === 'check_in') {
      const rec: AttendanceRecord = {
        id: `att-${Date.now()}`,
        employeeId: currentEmp.id,
        attendanceDate: todayStr,
        shiftId: shift.id,
        campusId: payload.geoEval.nearestCampus?.id,
        checkInAt: payload.serverIso,
        checkInLat: payload.latitude,
        checkInLng: payload.longitude,
        checkInAccuracy: payload.accuracy,
        distanceFromCampusM: payload.geoEval.distanceMeters,
        withinGeofence: payload.geoEval.withinFence,
        outsideRequestStatus: payload.geoEval.withinFence ? undefined : 'pending_admin',
        outsideReason: payload.outsideReason,
        checkInSelfieUrl: payload.selfie.dataUrl,
        faceMatchScore: payload.selfie.faceMatchScore,
        isSuspicious: payload.flags.length > 0,
        antiSpoofFlags: payload.flags,
        deviceInfo: getDeviceMetadata(),
        ipAddress: payload.ipAddress,
        status: lateMins > 0 ? 'late' : 'present',
        lateMinutes: lateMins,
        overtimeMinutes: 0,
        workingMinutes: 0,
      };
      await recordAttendance(rec, user.fullName, user.role);
      showToast(
        payload.geoEval.withinFence
          ? `Checked in successfully (${lateMins > 0 ? `${lateMins}m late` : 'On time'}).`
          : 'Outside-campus check-in submitted to approval queue.',
        payload.geoEval.withinFence ? 'success' : 'info'
      );
    } else if (myTodayRecord) {
      const checkInMs = myTodayRecord.checkInAt ? new Date(myTodayRecord.checkInAt).getTime() : now.getTime();
      const workMins = Math.max(1, Math.round((now.getTime() - checkInMs) / 60000));
      const updated: AttendanceRecord = {
        ...myTodayRecord,
        checkOutAt: payload.serverIso,
        checkOutLat: payload.latitude,
        checkOutLng: payload.longitude,
        checkOutSelfieUrl: payload.selfie.dataUrl,
        workingMinutes: workMins,
        status: workMins < shift.halfDayMinutes ? 'half_day' : myTodayRecord.status,
      };
      await recordAttendance(updated, user.fullName, user.role);
      showToast(`Checked out successfully (${Math.floor(workMins / 60)}h ${workMins % 60}m logged).`, 'success');
    }
  };

  // Role-filtered records for Live Board
  const scopedRecords = attendance.filter((rec) => {
    const emp = employees.find((e) => e.id === rec.employeeId);
    if (!emp) return false;
    if (!isAdminOrHr && !isHod && rec.employeeId !== currentEmp.id) return false;
    if (isHod && myDepartmentId && emp.departmentId !== myDepartmentId) return false;
    if (filterDate && rec.attendanceDate !== filterDate) return false;
    if (filterDept !== 'all' && emp.departmentId !== filterDept) return false;
    if (filterStatus !== 'all' && rec.status !== filterStatus) return false;
    return true;
  });

  const outsideQueue = attendance.filter((a) => a.outsideRequestStatus === 'pending_admin');
  const myShift = shifts.find((s) => s.id === currentEmp.shiftId) ?? shifts[0];
  const inCampusToday = attendance.filter(
    (a) =>
      a.attendanceDate === todayStr &&
      Boolean(a.checkInAt) &&
      !a.checkOutAt &&
      (isAdminOrHr || !isHod || employees.some((e) => e.id === a.employeeId && e.departmentId === myDepartmentId))
  );
  const hodDeptStaff = isHod
    ? employees.filter((e) => !myDepartmentId || e.departmentId === myDepartmentId)
    : [];

  return (
    <div className="space-y-6">
      {/* Staff Self Check-In / Check-Out Card */}
      <div className="rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-5 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
              <span>{myShift.name}</span>
              <span>·</span>
              <span>Grace: {myShift.graceMinutes} mins</span>
              {realtimeConnected && (
                <>
                  <span>·</span>
                  <span className="text-emerald-700 dark:text-emerald-400 font-medium">Realtime Board Active</span>
                </>
              )}
            </div>
            <h2 className="text-lg font-semibold text-zinc-900 dark:text-stone-100">
              Today&apos;s GPS + Selfie Attendance
            </h2>
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              {myTodayRecord?.checkInAt
                ? `Checked in at ${new Date(myTodayRecord.checkInAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })} (${
                    myTodayRecord.withinGeofence ? 'Inside Campus' : 'Outside Request'
                  })${
                    myTodayRecord.checkOutAt
                      ? ` · Checked out at ${new Date(myTodayRecord.checkOutAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}`
                      : ''
                  }`
                : 'Capture a front-camera selfie inside the 150m campus geo-fence to log your shift.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {!isOnline && (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-600">
                <WifiOff className="w-4 h-4" /> Offline Queue Ready
              </span>
            )}
            <button
              type="button"
              disabled={Boolean(myTodayRecord?.checkInAt)}
              onClick={() => setPunchModalAction('check_in')}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#0A0A0C] hover:bg-zinc-800 disabled:opacity-40 text-[#F4F2F0] dark:bg-[#F4F2F0] dark:hover:bg-white dark:text-[#0A0A0C] text-sm font-medium inline-flex items-center gap-2 transition-colors"
            >
              <Camera className="w-4 h-4" />
              Check In
            </button>
            <button
              type="button"
              disabled={!myTodayRecord?.checkInAt || Boolean(myTodayRecord?.checkOutAt)}
              onClick={() => setPunchModalAction('check_out')}
              className="min-h-[44px] px-5 py-2.5 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 disabled:opacity-40 text-zinc-900 dark:text-stone-100 text-sm font-medium inline-flex items-center gap-2 transition-colors"
            >
              <Clock className="w-4 h-4" />
              Check Out
            </button>
          </div>
        </div>
      </div>

      {/* Live "Who Is In Campus" Summary Bar (Admin / HR / HOD) */}
      {(isAdminOrHr || isHod) && (
        <div className="rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-stone-100 flex items-center justify-center shrink-0">
              <Users className="w-4 h-4" />
            </div>
            <div>
              <div className="text-xs font-semibold text-zinc-900 dark:text-stone-100">
                Currently In Campus Today:{' '}
                <span className="font-mono-nums">{inCampusToday.length}</span> staff
              </div>
              <div className="text-[11px] text-zinc-500">
                Checked in without check-out · Click any record below to inspect Selfie &amp; GPS Pin
              </div>
            </div>
          </div>
          {inCampusToday.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {inCampusToday.slice(0, 6).map((rec) => {
                const emp = employees.find((e) => e.id === rec.employeeId);
                return (
                  <button
                    key={rec.id}
                    type="button"
                    onClick={() => setInspectRecord(rec)}
                    className="px-2.5 py-1 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-[11px] font-medium text-zinc-700 dark:text-zinc-200 hover:border-zinc-900 dark:hover:border-stone-300 border border-transparent transition-colors"
                  >
                    {emp?.fullName.split(' ')[0]} · {rec.checkInAt ? new Date(rec.checkInAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : ''}
                  </button>
                );
              })}
              {inCampusToday.length > 6 && (
                <span className="px-2 py-1 text-[11px] text-zinc-500">+{inCampusToday.length - 6} more</span>
              )}
            </div>
          )}
        </div>
      )}

      {/* Outside-Campus Approval Queue (Admin / HR Only) */}
      {isAdminOrHr && outsideQueue.length > 0 && (
        <div className="rounded-xl bg-white dark:bg-zinc-900 border border-amber-200 dark:border-amber-800 p-5">
          <h3 className="text-sm font-semibold text-zinc-900 dark:text-stone-100 mb-3 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600" />
            Outside-Campus Attendance Queue ({outsideQueue.length})
          </h3>
          <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {outsideQueue.map((item) => {
              const emp = employees.find((e) => e.id === item.employeeId);
              return (
                <div key={item.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="text-xs space-y-1">
                    <div className="font-semibold text-zinc-900 dark:text-stone-100">
                      {emp?.fullName} ({emp?.employeeCode}) · {item.distanceFromCampusM}m outside campus
                    </div>
                    <div className="text-zinc-600 dark:text-zinc-400">Reason: {item.outsideReason}</div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={() => reviewOutsideRequest(item.id, true, user.fullName, user.role)}
                      className="px-3 py-1.5 rounded-lg bg-[#0A0A0C] hover:bg-zinc-800 text-[#F4F2F0] dark:bg-[#F4F2F0] dark:hover:bg-white dark:text-[#0A0A0C] text-xs font-medium inline-flex items-center gap-1 transition-colors"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                    </button>
                    <button
                      onClick={() => reviewOutsideRequest(item.id, false, user.fullName, user.role)}
                      className="px-3 py-1.5 rounded-lg border border-rose-200 dark:border-rose-800 text-rose-600 text-xs font-medium inline-flex items-center gap-1"
                    >
                      <XCircle className="w-3.5 h-3.5" /> Reject
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* HOD Department Staff Roster (Live Status for Selected Date) */}
      {isHod && (
        <div className="rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-stone-100">
                {myDepartment?.name ?? 'Department'} — Staff Attendance Roster ({filterDate || todayStr})
              </h3>
              <p className="text-[11px] text-zinc-500">
                Showing all {hodDeptStaff.length} staff member(s) in your department, including those not checked in yet
              </p>
            </div>
            <span className="text-xs font-mono-nums font-semibold text-zinc-900 dark:text-stone-100">
              {hodDeptStaff.filter((e) => attendance.some((a) => a.employeeId === e.id && a.attendanceDate === (filterDate || todayStr))).length} / {hodDeptStaff.length} Marked
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {hodDeptStaff.map((emp) => {
              const rec = attendance.find(
                (a) => a.employeeId === emp.id && a.attendanceDate === (filterDate || todayStr)
              );
              const badgeClass = rec
                ? rec.status === 'present'
                  ? 'text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40'
                  : rec.status === 'late'
                  ? 'text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40'
                  : 'text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40'
                : 'text-zinc-500 bg-zinc-100 dark:bg-zinc-800';
              return (
                <div
                  key={emp.id}
                  onClick={() => rec && setInspectRecord(rec)}
                  className={`rounded-xl border border-zinc-200 dark:border-zinc-800 p-3 flex items-center justify-between gap-2 text-xs ${
                    rec ? 'cursor-pointer hover:border-zinc-900 dark:hover:border-stone-300' : ''
                  }`}
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-zinc-900 dark:text-stone-100 truncate">{emp.fullName}</div>
                    <div className="text-[11px] text-zinc-500 font-mono-nums">
                      {emp.employeeCode} ·{' '}
                      {rec?.checkInAt
                        ? `In ${new Date(rec.checkInAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}`
                        : 'No punch yet'}
                    </div>
                  </div>
                  <span className={`px-2 py-0.5 rounded-lg text-[10px] font-semibold uppercase shrink-0 ${badgeClass}`}>
                    {rec ? rec.status.replace('_', ' ') : 'Pending'}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Live Campus Attendance Board */}
      <div className="rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-5">
          <div>
            <h3 className="text-base font-semibold text-zinc-900 dark:text-stone-100">
              {isAdminOrHr
                ? 'Live Campus Attendance Board'
                : isHod
                ? `${myDepartment?.name ?? 'Department'} Attendance Register`
                : 'My Attendance Log'}
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Selfie verification · Geo-fence telemetry · Anti-spoofing audit
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="date"
              value={filterDate}
              onChange={(e) => setFilterDate(e.target.value)}
              className="rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-1.5 text-xs"
            />
            {isAdminOrHr && (
              <select
                value={filterDept}
                onChange={(e) => setFilterDept(e.target.value)}
                className="rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-1.5 text-xs"
              >
                <option value="all">All Departments</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </select>
            )}
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-1.5 text-xs"
            >
              <option value="all">All Statuses</option>
              <option value="present">Present</option>
              <option value="late">Late</option>
              <option value="half_day">Half Day</option>
              <option value="absent">Absent</option>
            </select>
            <button
              onClick={() => exportAttendanceExcel(scopedRecords, employees, departments)}
              className="px-3 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-zinc-50 dark:hover:bg-zinc-800"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-zinc-900 dark:text-stone-100" />
              Excel
            </button>
            <button
              onClick={() => exportAttendancePDF(scopedRecords, employees, settings.collegeName)}
              className="px-3 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-zinc-50 dark:hover:bg-zinc-800"
            >
              <Download className="w-3.5 h-3.5 text-zinc-900 dark:text-stone-100" />
              PDF
            </button>
          </div>
        </div>

        {scopedRecords.length === 0 ? (
          <div className="py-12 text-center text-sm text-zinc-500 dark:text-zinc-400">
            No attendance entries match the selected date or filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-zinc-200 dark:border-zinc-800 text-zinc-500 dark:text-zinc-400">
                <tr>
                  <th className="py-2.5 pr-3 font-medium">Staff &amp; Selfie</th>
                  <th className="py-2.5 px-3 font-medium">Check-In / Out</th>
                  <th className="py-2.5 px-3 font-medium">Geo-Fence Pin</th>
                  <th className="py-2.5 px-3 font-medium">Face Match</th>
                  <th className="py-2.5 px-3 font-medium">Status</th>
                  <th className="py-2.5 pl-3 text-right font-medium">{isAdminOrHr ? 'Inspect / Edit' : 'Inspect'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {scopedRecords.map((rec) => {
                  const emp = employees.find((e) => e.id === rec.employeeId);
                  const dept = departments.find((d) => d.id === emp?.departmentId);
                  return (
                    <tr key={rec.id} className="hover:bg-zinc-50/70 dark:hover:bg-zinc-800/40">
                      <td className="py-3 pr-3">
                        <button
                          type="button"
                          onClick={() => setInspectRecord(rec)}
                          className="flex items-center gap-3 text-left group"
                          title="Inspect Selfie & GPS Telemetry"
                        >
                          {rec.checkInSelfieUrl ? (
                            <img
                              src={rec.checkInSelfieUrl}
                              alt={`${emp?.fullName} selfie`}
                              className="w-10 h-10 rounded-lg object-cover border border-zinc-200 dark:border-zinc-700 shrink-0 group-hover:ring-2 group-hover:ring-zinc-900 dark:group-hover:ring-stone-200"
                            />
                          ) : (
                            <div className="w-10 h-10 rounded-lg bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center text-xs font-semibold text-zinc-900 dark:text-stone-100 shrink-0">
                              {emp?.fullName.slice(0, 2).toUpperCase()}
                            </div>
                          )}
                          <div>
                            <div className="font-semibold text-zinc-900 dark:text-stone-100 group-hover:underline">{emp?.fullName}</div>
                            <div className="text-[11px] text-zinc-500">
                              {emp?.employeeCode} · {dept?.code}
                            </div>
                          </div>
                        </button>
                      </td>
                      <td className="py-3 px-3 font-mono-nums">
                        <div>{rec.checkInAt ? new Date(rec.checkInAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : '-'}</div>
                        <div className="text-[11px] text-zinc-500">
                          {rec.checkOutAt ? `Out: ${new Date(rec.checkOutAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}` : 'On Campus'}
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <button
                          type="button"
                          onClick={() => setInspectRecord(rec)}
                          className="text-left hover:underline"
                        >
                          <div className="flex items-center gap-1 text-zinc-700 dark:text-zinc-300">
                            <MapPin className="w-3.5 h-3.5 text-zinc-900 dark:text-stone-100 shrink-0" />
                            <span className="font-mono-nums">{rec.distanceFromCampusM ?? 0}m</span>
                            <span>· {rec.withinGeofence ? 'Inside' : 'Outside'}</span>
                          </div>
                          {rec.checkInLat && (
                            <div className="text-[11px] font-mono-nums text-zinc-500">
                              {rec.checkInLat.toFixed(4)}, {rec.checkInLng?.toFixed(4)}
                              {rec.checkInAccuracy ? ` · ±${Math.round(rec.checkInAccuracy)}m` : ''}
                            </div>
                          )}
                        </button>
                      </td>
                      <td className="py-3 px-3 font-mono-nums">
                        <span
                          className={
                            rec.isSuspicious && !rec.antiSpoofFlags.every((f) => f === 'LOW_GPS_ACCURACY')
                              ? 'text-rose-600 font-semibold'
                              : 'text-emerald-700 dark:text-emerald-400'
                          }
                        >
                          {rec.faceMatchScore ? `${rec.faceMatchScore}%` : '-'}
                        </span>
                        {rec.isSuspicious && (
                          <div
                            className={`flex items-center gap-1 text-[10px] font-medium mt-0.5 ${
                              rec.antiSpoofFlags.every((f) => f === 'LOW_GPS_ACCURACY')
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-rose-600'
                            }`}
                          >
                            <ShieldAlert className="w-3 h-3" />
                            {rec.antiSpoofFlags.every((f) => f === 'LOW_GPS_ACCURACY')
                              ? 'Low GPS'
                              : rec.antiSpoofFlags.includes('LOW_GPS_ACCURACY')
                              ? 'Low GPS + Flagged'
                              : 'Suspicious'}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className={`font-medium capitalize ${
                            rec.status === 'present'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : rec.status === 'late'
                              ? 'text-amber-700 dark:text-amber-400'
                              : 'text-rose-700 dark:text-rose-400'
                          }`}
                        >
                          {rec.status.replace('_', ' ')}
                        </span>
                        {rec.lateMinutes > 0 && (
                          <div className="text-[11px] text-zinc-500 font-mono-nums">{rec.lateMinutes}m late</div>
                        )}
                        {rec.correctionReason && (
                          <div className="text-[10px] text-zinc-500 truncate max-w-[140px]">Edited: {rec.correctionReason}</div>
                        )}
                      </td>
                      <td className="py-3 pl-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            onClick={() => setInspectRecord(rec)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                            title="Inspect Selfie & GPS"
                          >
                            <Eye className="w-3 h-3" /> Inspect
                          </button>
                          {isAdminOrHr && (
                            <button
                              onClick={() => {
                                setEditingRecord(rec);
                                setCorrectionStatus(rec.status);
                                setCorrectionReason('');
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                            >
                              <Edit3 className="w-3 h-3" /> Edit
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Employee Monthly Calendar View */}
      <div className="space-y-3">
        {(isAdminOrHr || isHod) && (
          <div className="flex items-center gap-3">
            <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400">Calendar for Staff:</label>
            <select
              value={calendarEmployeeId}
              onChange={(e) => setCalendarEmployeeId(e.target.value)}
              className="rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-1.5 text-xs"
            >
              {employees
                .filter((e) => isAdminOrHr || !myDepartmentId || e.departmentId === myDepartmentId)
                .map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.fullName} ({e.employeeCode})
                  </option>
                ))}
            </select>
          </div>
        )}
        <AttendanceCalendar
          employeeId={isAdminOrHr || isHod ? calendarEmployeeId : currentEmp.id}
          records={attendance}
          holidays={holidays}
        />
      </div>

      {/* Camera + GPS Capture Modal */}
      <CameraSelfieModal
        open={punchModalAction !== null}
        action={punchModalAction ?? 'check_in'}
        employee={currentEmp}
        campuses={campuses}
        settings={settings}
        recentAttendance={attendance.filter((a) => a.employeeId === currentEmp.id).slice(0, 3)}
        onClose={() => setPunchModalAction(null)}
        onSubmit={handlePunchSubmit}
      />

      {/* Selfie + GPS Telemetry Inspection Modal */}
      {inspectRecord && (() => {
        const emp = employees.find((e) => e.id === inspectRecord.employeeId);
        const campus = campuses.find((c) => c.id === inspectRecord.campusId);
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/70 p-4">
            <div className="w-full max-w-2xl rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-6 max-h-[90vh] overflow-y-auto space-y-5">
              <div className="flex items-start justify-between">
                <div>
                  <h3 className="text-base font-semibold">
                    {emp?.fullName} ({emp?.employeeCode})
                  </h3>
                  <p className="text-xs text-zinc-500">
                    {inspectRecord.attendanceDate} · {campus?.name ?? 'Campus Geo-Fence'} ·{' '}
                    {inspectRecord.withinGeofence ? 'Inside Campus' : `Outside (${inspectRecord.distanceFromCampusM ?? 0}m)`}
                  </p>
                </div>
                <button
                  onClick={() => setInspectRecord(null)}
                  className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-zinc-500">
                    Check-In Selfie
                  </div>
                  {inspectRecord.checkInSelfieUrl ? (
                    <img
                      src={inspectRecord.checkInSelfieUrl}
                      alt="Check-in selfie"
                      className="w-full h-56 object-cover rounded-xl border border-zinc-200 dark:border-zinc-700"
                    />
                  ) : (
                    <div className="w-full h-56 rounded-xl bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center text-xs text-zinc-500">
                      No check-in selfie image stored
                    </div>
                  )}
                </div>
                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-zinc-500">
                    Check-Out Selfie
                  </div>
                  {inspectRecord.checkOutSelfieUrl ? (
                    <img
                      src={inspectRecord.checkOutSelfieUrl}
                      alt="Check-out selfie"
                      className="w-full h-56 object-cover rounded-xl border border-zinc-200 dark:border-zinc-700"
                    />
                  ) : (
                    <div className="w-full h-56 rounded-xl bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center text-xs text-zinc-500">
                      {inspectRecord.checkOutAt ? 'No check-out selfie stored' : 'Not checked out yet'}
                    </div>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs rounded-xl bg-zinc-50 dark:bg-zinc-800/50 p-4">
                <div>
                  <span className="text-zinc-500">GPS Coordinates:</span>{' '}
                  <span className="font-mono-nums">
                    {inspectRecord.checkInLat?.toFixed(5) ?? '-'}, {inspectRecord.checkInLng?.toFixed(5) ?? '-'}
                  </span>
                  {inspectRecord.checkInLat && inspectRecord.checkInLng && (
                    <a
                      href={`https://www.google.com/maps?q=${inspectRecord.checkInLat},${inspectRecord.checkInLng}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="ml-2 inline-flex items-center gap-0.5 text-zinc-900 dark:text-stone-100 font-medium hover:underline"
                    >
                      Map <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
                <div>
                  <span className="text-zinc-500">GPS Accuracy:</span>{' '}
                  <span className="font-mono-nums">
                    {inspectRecord.checkInAccuracy ? `±${Math.round(inspectRecord.checkInAccuracy)}m` : 'NA'}
                  </span>
                </div>
                <div>
                  <span className="text-zinc-500">Face Match Score:</span>{' '}
                  <span className="font-mono-nums font-semibold">{inspectRecord.faceMatchScore ?? '-'}%</span>
                </div>
                <div>
                  <span className="text-zinc-500">Device &amp; IP:</span>{' '}
                  <span className="font-mono-nums">
                    {inspectRecord.deviceInfo?.platform || 'Web'} ({inspectRecord.deviceInfo?.screen || '-'}) · {inspectRecord.ipAddress || 'Local'}
                  </span>
                </div>
                {inspectRecord.antiSpoofFlags.length > 0 && (
                  <div className="sm:col-span-2 text-amber-700 dark:text-amber-400">
                    <span className="font-semibold">Audit Flags:</span>{' '}
                    <span className="font-mono-nums">{inspectRecord.antiSpoofFlags.join(', ')}</span>
                  </div>
                )}
                {inspectRecord.outsideReason && (
                  <div className="sm:col-span-2">
                    <span className="text-zinc-500">Outside-Campus Reason:</span> {inspectRecord.outsideReason}
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Manual Attendance Correction Modal (with Mandatory Audit Reason) */}
      {editingRecord && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 p-4">
          <div className="w-full max-w-md rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-6 space-y-4">
            <h3 className="text-base font-semibold">Manual Attendance Correction</h3>
            <div>
              <label className="block text-xs font-medium mb-1">Updated Status</label>
              <select
                value={correctionStatus}
                onChange={(e) => setCorrectionStatus(e.target.value as AttendanceStatus)}
                className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm"
              >
                <option value="present">Present</option>
                <option value="late">Late</option>
                <option value="half_day">Half Day</option>
                <option value="on_leave">On Leave</option>
                <option value="absent">Absent</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Audit Reason (Required)</label>
              <input
                type="text"
                value={correctionReason}
                onChange={(e) => setCorrectionReason(e.target.value)}
                placeholder="e.g. Approved late arrival due to SPPU viva duty"
                className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setEditingRecord(null)}
                className="px-4 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  if (correctionReason.trim().length < 4) {
                    showToast('Please enter a valid audit reason.', 'error');
                    return;
                  }
                  correctAttendance({
                    attendanceId: editingRecord.id,
                    newStatus: correctionStatus,
                    reason: correctionReason.trim(),
                    actorName: user.fullName,
                    actorRole: user.role,
                  });
                  setEditingRecord(null);
                  showToast('Attendance updated & logged in audit trail.', 'success');
                }}
                className="px-4 py-2 rounded-xl bg-[#0A0A0C] hover:bg-zinc-800 text-[#F4F2F0] dark:bg-[#F4F2F0] dark:hover:bg-white dark:text-[#0A0A0C] text-xs font-medium transition-colors"
              >
                Save Correction
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
