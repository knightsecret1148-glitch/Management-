import React, { useState } from 'react';
import { Bell, CalendarRange, Clock, Database, Download, History, MapPin, Plus, ShieldCheck, Trash2 } from 'lucide-react';
import { useHRStore } from '../../context/HRStoreContext';
import { useAuth } from '../../hooks/useAuth';
import { campusSchema } from '../../lib/validation';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { useToast } from '../common/Toast';

export const SettingsAuditModule: React.FC = () => {
  const { user } = useAuth();
  const {
    settings,
    campuses,
    shifts,
    leaveTypes,
    auditLogs,
    updateSettings,
    addCampusLocation,
    removeCampusLocation,
    addShift,
    updateShift,
    removeShift,
    updateLeaveType,
    exportFullBackupJson,
  } = useHRStore();
  const { showToast } = useToast();
  const [confirmRemove, setConfirmRemove] = useState<
    | { type: 'campus'; id: string; name: string }
    | { type: 'shift'; id: string; name: string }
    | null
  >(null);

  const [tab, setTab] = useState<'geofence' | 'payroll_rules' | 'leave_policies' | 'audit' | 'backup'>('geofence');
  const [settingsDraft, setSettingsDraft] = useState(settings);
  const [campusForm, setCampusForm] = useState({
    name: '',
    address: '',
    latitude: '',
    longitude: '',
    radiusMeters: 150,
    allowOutsideRequest: true,
  });
  const [locatingCampusGps, setLocatingCampusGps] = useState(false);
  const [shiftForm, setShiftForm] = useState({
    name: '',
    startTime: '08:30',
    endTime: '16:30',
    graceMinutes: 15,
    halfDayMinutes: 240,
    isDefault: false,
  });

  if (!user) return null;

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl overflow-x-auto w-fit max-w-full">
        {[
          { id: 'geofence', label: 'Campus Geo-Fences & Shifts', icon: MapPin },
          { id: 'payroll_rules', label: 'Statutory & Alert Rules', icon: Bell },
          { id: 'leave_policies', label: 'Leave Quotas & Rules', icon: CalendarRange },
          { id: 'audit', label: 'Admin Audit Trail', icon: History },
          { id: 'backup', label: 'Scheduled Backup & SQL', icon: Database },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              onClick={() => setTab(item.id as typeof tab)}
              className={`px-3.5 py-2 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap ${
                tab === item.id ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs' : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Icon className="w-3.5 h-3.5" /> {item.label}
            </button>
          );
        })}
      </div>

      {/* CAMPUS GEO-FENCES & SHIFTS */}
      {tab === 'geofence' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 space-y-4">
            <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
              <h3 className="text-sm font-semibold">Configured Campus Geo-Fences</h3>
              {campuses.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-4 text-xs text-slate-500">
                  No campus geo-fences configured yet. Add your campus location using the form on the right.
                </div>
              ) : (
                campuses.map((c) => (
                  <div key={c.id} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 text-xs flex items-start justify-between gap-3">
                    <div>
                      <div className="font-semibold">{c.name}</div>
                      <div className="text-slate-500 mt-0.5">{c.address}</div>
                      <div className="font-mono-nums text-[#0E9F8E] mt-1">
                        {c.latitude.toFixed(4)}, {c.longitude.toFixed(4)} · Radius: {c.radiusMeters}m · Outside Queue: {c.allowOutsideRequest ? 'Enabled' : 'Blocked'}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setConfirmRemove({ type: 'campus', id: c.id, name: c.name })}
                      className="px-2.5 py-1.5 rounded-lg border border-rose-200 dark:border-rose-900/60 text-rose-600 dark:text-rose-400 text-[11px] font-medium hover:bg-rose-50 dark:hover:bg-rose-950/40 inline-flex items-center gap-1 shrink-0"
                    >
                      <Trash2 className="w-3 h-3" /> Remove
                    </button>
                  </div>
                ))
              )}
            </div>

            <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
              <h3 className="text-sm font-semibold flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-[#0E9F8E]" />
                Configured College Shifts
              </h3>
              {shifts.map((s) => (
                <div key={s.id} className="flex items-center justify-between text-xs py-2 border-b last:border-0 border-slate-100 dark:border-slate-800 gap-2">
                  <div>
                    <span className="font-medium">{s.name}</span>
                    {s.isDefault && (
                      <span className="ml-2 text-[10px] font-semibold text-[#0E9F8E] uppercase">Default</span>
                    )}
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-mono-nums text-slate-500">
                      {s.startTime} - {s.endTime} (Grace {s.graceMinutes}m)
                    </span>
                    {!s.isDefault && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            updateShift({ ...s, isDefault: true }, user.fullName, user.role);
                            showToast(`${s.name} set as default shift.`, 'success');
                          }}
                          className="text-[11px] text-[#0E9F8E] hover:underline"
                        >
                          Set Default
                        </button>
                        {shifts.length > 1 && (
                          <button
                            type="button"
                            onClick={() => setConfirmRemove({ type: 'shift', id: s.id, name: s.name })}
                            className="px-2 py-1 rounded-lg border border-rose-200 dark:border-rose-900/60 text-rose-600 dark:text-rose-400 text-[11px] font-medium hover:bg-rose-50 dark:hover:bg-rose-950/40 inline-flex items-center gap-1"
                          >
                            <Trash2 className="w-3 h-3" /> Remove
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-5 space-y-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (campusForm.latitude.trim() === '' || campusForm.longitude.trim() === '') {
                  showToast('Enter campus latitude and longitude, or click Use Current GPS.', 'error');
                  return;
                }
                const payload = {
                  name: campusForm.name,
                  address: campusForm.address,
                  latitude: Number(campusForm.latitude),
                  longitude: Number(campusForm.longitude),
                  radiusMeters: campusForm.radiusMeters,
                  allowOutsideRequest: campusForm.allowOutsideRequest,
                };
                const parsed = campusSchema.safeParse(payload);
                if (!parsed.success) {
                  showToast(parsed.error.issues[0]?.message ?? 'Invalid campus data', 'error');
                  return;
                }
                addCampusLocation(
                  { id: `camp-${Date.now()}`, ...parsed.data, isActive: true },
                  user.fullName,
                  user.role
                );
                setCampusForm({ ...campusForm, name: '', address: '', latitude: '', longitude: '' });
                showToast('New campus geo-fence saved.', 'success');
              }}
              className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3 h-fit text-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold">Add Campus Geo-Fence</h3>
                <button
                  type="button"
                  disabled={locatingCampusGps}
                  onClick={() => {
                    if (!('geolocation' in navigator)) {
                      showToast('Geolocation is not supported by this browser.', 'error');
                      return;
                    }
                    setLocatingCampusGps(true);
                    navigator.geolocation.getCurrentPosition(
                      (pos) => {
                        setCampusForm((prev) => ({
                          ...prev,
                          latitude: pos.coords.latitude.toFixed(6),
                          longitude: pos.coords.longitude.toFixed(6),
                        }));
                        setLocatingCampusGps(false);
                        showToast('Captured current campus GPS coordinates.', 'success');
                      },
                      (err) => {
                        setLocatingCampusGps(false);
                        showToast(err.message || 'Unable to fetch GPS location.', 'error');
                      },
                      { enableHighAccuracy: true, timeout: 10000 }
                    );
                  }}
                  className="px-2.5 py-1 rounded-lg bg-[#0E9F8E]/10 text-[#0E9F8E] hover:bg-[#0E9F8E]/20 text-[11px] font-medium disabled:opacity-60"
                >
                  {locatingCampusGps ? 'Locating...' : 'Use Current GPS'}
                </button>
              </div>
              <input required placeholder="Campus / Block Name" value={campusForm.name} onChange={(e) => setCampusForm({ ...campusForm, name: e.target.value })} className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2" />
              <input required placeholder="Address" value={campusForm.address} onChange={(e) => setCampusForm({ ...campusForm, address: e.target.value })} className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2" />
              <div className="grid grid-cols-2 gap-2">
                <input required type="number" step="0.000001" placeholder="Latitude" value={campusForm.latitude} onChange={(e) => setCampusForm({ ...campusForm, latitude: e.target.value })} className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono-nums" />
                <input required type="number" step="0.000001" placeholder="Longitude" value={campusForm.longitude} onChange={(e) => setCampusForm({ ...campusForm, longitude: e.target.value })} className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono-nums" />
              </div>
              <input type="number" placeholder="Radius (meters)" value={campusForm.radiusMeters} onChange={(e) => setCampusForm({ ...campusForm, radiusMeters: Number(e.target.value) })} className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono-nums" />
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={campusForm.allowOutsideRequest} onChange={(e) => setCampusForm({ ...campusForm, allowOutsideRequest: e.target.checked })} />
                Allow Outside-Campus Approval Queue
              </label>
              <button type="submit" className="w-full py-2.5 rounded-xl bg-[#0E9F8E] text-white font-medium inline-flex items-center justify-center gap-1.5">
                <Plus className="w-4 h-4" /> Save Geo-Fence
              </button>
            </form>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!shiftForm.name.trim()) return;
                addShift(
                  {
                    id: `shift-${Date.now()}`,
                    name: shiftForm.name.trim(),
                    startTime: shiftForm.startTime,
                    endTime: shiftForm.endTime,
                    graceMinutes: shiftForm.graceMinutes,
                    halfDayMinutes: shiftForm.halfDayMinutes,
                    weeklyOffDays: [0],
                    isDefault: shiftForm.isDefault,
                  },
                  user.fullName,
                  user.role
                );
                setShiftForm({ ...shiftForm, name: '', isDefault: false });
                showToast('New college shift added.', 'success');
              }}
              className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3 h-fit text-xs"
            >
              <h3 className="text-sm font-semibold">Add Custom Shift</h3>
              <input required placeholder="Shift Name (e.g. Afternoon Shift)" value={shiftForm.name} onChange={(e) => setShiftForm({ ...shiftForm, name: e.target.value })} className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2" />
              <div className="grid grid-cols-2 gap-2">
                <label>
                  <span className="text-slate-500">Start Time</span>
                  <input type="time" value={shiftForm.startTime} onChange={(e) => setShiftForm({ ...shiftForm, startTime: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono-nums" />
                </label>
                <label>
                  <span className="text-slate-500">End Time</span>
                  <input type="time" value={shiftForm.endTime} onChange={(e) => setShiftForm({ ...shiftForm, endTime: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono-nums" />
                </label>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <label>
                  <span className="text-slate-500">Grace (min)</span>
                  <input type="number" value={shiftForm.graceMinutes} onChange={(e) => setShiftForm({ ...shiftForm, graceMinutes: Number(e.target.value) })} className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono-nums" />
                </label>
                <label>
                  <span className="text-slate-500">Half-Day Threshold (min)</span>
                  <input type="number" value={shiftForm.halfDayMinutes} onChange={(e) => setShiftForm({ ...shiftForm, halfDayMinutes: Number(e.target.value) })} className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono-nums" />
                </label>
              </div>
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={shiftForm.isDefault} onChange={(e) => setShiftForm({ ...shiftForm, isDefault: e.target.checked })} />
                Set as Default College Shift
              </label>
              <button type="submit" className="w-full py-2.5 rounded-xl bg-[#0F2A4A] text-white font-medium inline-flex items-center justify-center gap-1.5">
                <Plus className="w-4 h-4" /> Save Shift
              </button>
            </form>
          </div>
        </div>
      )}

      {/* STATUTORY RATES & NOTIFICATIONS */}
      {tab === 'payroll_rules' && (
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 max-w-3xl space-y-4 text-xs">
          <h3 className="text-base font-semibold">Institution, Statutory Payroll &amp; Alert Configuration</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="sm:col-span-2">
              <span className="text-slate-500">College Name</span>
              <input type="text" value={settingsDraft.collegeName} onChange={(e) => setSettingsDraft({ ...settingsDraft, collegeName: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2" />
            </label>
            <label>
              <span className="text-slate-500">College Address</span>
              <input type="text" value={settingsDraft.collegeAddress} onChange={(e) => setSettingsDraft({ ...settingsDraft, collegeAddress: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2" />
            </label>
            <label>
              <span className="text-slate-500">University Affiliation</span>
              <input type="text" value={settingsDraft.affiliationUniversity} onChange={(e) => setSettingsDraft({ ...settingsDraft, affiliationUniversity: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2" />
            </label>
            <label>
              <span className="text-slate-500">PF Employee Rate (%)</span>
              <input type="number" step="0.1" value={settingsDraft.pfEmployeeRate} onChange={(e) => setSettingsDraft({ ...settingsDraft, pfEmployeeRate: Number(e.target.value) })} className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono-nums" />
            </label>
            <label>
              <span className="text-slate-500">PF Employer Rate (%)</span>
              <input type="number" step="0.1" value={settingsDraft.pfEmployerRate} onChange={(e) => setSettingsDraft({ ...settingsDraft, pfEmployerRate: Number(e.target.value) })} className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono-nums" />
            </label>
            <label>
              <span className="text-slate-500">PF Wage Ceiling (INR)</span>
              <input type="number" value={settingsDraft.pfWageCeiling} onChange={(e) => setSettingsDraft({ ...settingsDraft, pfWageCeiling: Number(e.target.value) })} className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono-nums" />
            </label>
            <label>
              <span className="text-slate-500">ESI Wage Ceiling (INR)</span>
              <input type="number" value={settingsDraft.esiWageCeiling} onChange={(e) => setSettingsDraft({ ...settingsDraft, esiWageCeiling: Number(e.target.value) })} className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono-nums" />
            </label>
            <label>
              <span className="text-slate-500">ESI Employee Rate (%)</span>
              <input type="number" step="0.05" value={settingsDraft.esiEmployeeRate} onChange={(e) => setSettingsDraft({ ...settingsDraft, esiEmployeeRate: Number(e.target.value) })} className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono-nums" />
            </label>
            <label>
              <span className="text-slate-500">ESI Employer Rate (%)</span>
              <input type="number" step="0.05" value={settingsDraft.esiEmployerRate} onChange={(e) => setSettingsDraft({ ...settingsDraft, esiEmployerRate: Number(e.target.value) })} className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono-nums" />
            </label>
            <label>
              <span className="text-slate-500">Max GPS Accuracy Allowed (m)</span>
              <input type="number" value={settingsDraft.maxGpsAccuracyM} onChange={(e) => setSettingsDraft({ ...settingsDraft, maxGpsAccuracyM: Number(e.target.value) })} className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono-nums" />
            </label>
            <label>
              <span className="text-slate-500">Default Late Grace (minutes)</span>
              <input type="number" value={settingsDraft.lateGraceMinutes} onChange={(e) => setSettingsDraft({ ...settingsDraft, lateGraceMinutes: Number(e.target.value) })} className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono-nums" />
            </label>
          </div>
          <div className="flex flex-wrap gap-5 pt-2">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={settingsDraft.emailAlertsEnabled} onChange={(e) => setSettingsDraft({ ...settingsDraft, emailAlertsEnabled: e.target.checked })} />
              Email Alerts (Approvals, Payslip Ready, Late Mark)
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={settingsDraft.pushAlertsEnabled} onChange={(e) => setSettingsDraft({ ...settingsDraft, pushAlertsEnabled: e.target.checked })} />
              PWA Push Notifications
            </label>
          </div>
          <button
            onClick={() => {
              updateSettings(settingsDraft, user.fullName, user.role);
              showToast('Statutory & alert settings saved.', 'success');
            }}
            className="px-5 py-2.5 rounded-xl bg-[#0F2A4A] text-white font-medium"
          >
            Save Configuration
          </button>
        </div>
      )}

      {/* LEAVE QUOTAS & CARRY FORWARD */}
      {tab === 'leave_policies' && (
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 overflow-x-auto space-y-4">
          <div>
            <h3 className="text-sm font-semibold">Institutional Leave Quotas &amp; Carry-Forward Policy</h3>
            <p className="text-xs text-slate-500 mt-0.5">Configure annual teaching/non-teaching quotas and carry-forward limits for each leave type.</p>
          </div>
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
              <tr>
                <th className="py-2 pr-3">Leave Type</th>
                <th className="py-2 px-2">Teaching Quota</th>
                <th className="py-2 px-2">Non-Teaching Quota</th>
                <th className="py-2 px-2">Carry Forward</th>
                <th className="py-2 px-2">Max Carry-Fwd</th>
                <th className="py-2 pl-2">Half Day</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {leaveTypes.map((lt) => (
                <tr key={lt.id}>
                  <td className="py-2.5 pr-3 font-medium">
                    {lt.code} — {lt.name}
                  </td>
                  <td className="py-2.5 px-2">
                    <input
                      type="number"
                      value={lt.annualQuotaTeaching}
                      onChange={(e) =>
                        updateLeaveType(
                          { ...lt, annualQuotaTeaching: Number(e.target.value) || 0 },
                          user.fullName,
                          user.role
                        )
                      }
                      className="w-20 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 font-mono-nums"
                    />
                  </td>
                  <td className="py-2.5 px-2">
                    <input
                      type="number"
                      value={lt.annualQuotaNonTeaching}
                      onChange={(e) =>
                        updateLeaveType(
                          { ...lt, annualQuotaNonTeaching: Number(e.target.value) || 0 },
                          user.fullName,
                          user.role
                        )
                      }
                      className="w-20 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 font-mono-nums"
                    />
                  </td>
                  <td className="py-2.5 px-2">
                    <input
                      type="checkbox"
                      checked={lt.carryForwardAllowed}
                      onChange={(e) =>
                        updateLeaveType(
                          { ...lt, carryForwardAllowed: e.target.checked },
                          user.fullName,
                          user.role
                        )
                      }
                    />
                  </td>
                  <td className="py-2.5 px-2">
                    <input
                      type="number"
                      disabled={!lt.carryForwardAllowed}
                      value={lt.maxCarryForward}
                      onChange={(e) =>
                        updateLeaveType(
                          { ...lt, maxCarryForward: Number(e.target.value) || 0 },
                          user.fullName,
                          user.role
                        )
                      }
                      className="w-20 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 font-mono-nums disabled:opacity-40"
                    />
                  </td>
                  <td className="py-2.5 pl-2">
                    <input
                      type="checkbox"
                      checked={lt.allowHalfDay}
                      onChange={(e) =>
                        updateLeaveType(
                          { ...lt, allowHalfDay: e.target.checked },
                          user.fullName,
                          user.role
                        )
                      }
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* AUDIT LOG */}
      {tab === 'audit' && (
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 overflow-x-auto">
          <h3 className="text-sm font-semibold mb-4">Complete Admin &amp; Workflow Audit Log</h3>
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
              <tr>
                <th className="py-2 pr-3">Timestamp</th>
                <th className="py-2 px-3">Actor</th>
                <th className="py-2 px-3">Action</th>
                <th className="py-2 pl-3">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {auditLogs.map((log) => (
                <tr key={log.id}>
                  <td className="py-2.5 pr-3 font-mono-nums text-slate-500">{new Date(log.createdAt).toLocaleString('en-IN')}</td>
                  <td className="py-2.5 px-3 font-medium">{log.actorName} ({log.actorRole})</td>
                  <td className="py-2.5 px-3 font-mono-nums text-[#0E9F8E]">{log.action}</td>
                  <td className="py-2.5 pl-3 text-slate-600 dark:text-slate-300">{log.details}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* SCHEDULED BACKUP & DEPLOYMENT */}
      {tab === 'backup' && (
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 max-w-2xl space-y-4">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <ShieldCheck className="w-4 h-4 text-[#0E9F8E]" />
            Automated Database Backup &amp; Supabase Readiness
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            Cron schedule configured at <code className="font-mono-nums">{settings.backupCronSchedule}</code> (Sunday 02:00 IST) via the <code className="font-mono-nums">scheduled-backup</code> Supabase Edge Function. Trigger an instant snapshot export below.
          </p>
          <button
            onClick={() => {
              exportFullBackupJson();
              showToast('Downloaded full HR JSON database snapshot.', 'success');
            }}
            className="px-4 py-2.5 rounded-xl bg-[#0E9F8E] text-white text-xs font-medium inline-flex items-center gap-2"
          >
            <Download className="w-4 h-4" /> Export Full HR Backup (JSON)
          </button>
        </div>
      )}

      <ConfirmDialog
        open={confirmRemove !== null}
        title={confirmRemove?.type === 'campus' ? `Remove ${confirmRemove.name}?` : `Remove Shift ${confirmRemove?.name ?? ''}?`}
        description={
          confirmRemove?.type === 'campus'
            ? `Staff will no longer be able to check in using the "${confirmRemove.name}" geofence radius.`
            : `Any staff assigned to "${confirmRemove?.name ?? ''}" will be reassigned to the default college shift.`
        }
        confirmLabel={confirmRemove?.type === 'campus' ? 'Remove Geo-Fence' : 'Remove Shift'}
        danger
        onCancel={() => setConfirmRemove(null)}
        onConfirm={() => {
          if (!confirmRemove) return;
          if (confirmRemove.type === 'campus') {
            removeCampusLocation(confirmRemove.id, user.fullName, user.role);
            showToast(`Removed campus geo-fence ${confirmRemove.name}.`, 'success');
          } else {
            removeShift(confirmRemove.id, user.fullName, user.role);
            showToast(`Removed shift ${confirmRemove.name}.`, 'success');
          }
          setConfirmRemove(null);
        }}
      />
    </div>
  );
};
