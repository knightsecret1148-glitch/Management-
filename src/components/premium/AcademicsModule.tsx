import React, { useState } from 'react';
import { Award, BookOpen, Calendar, Plus, Trash2 } from 'lucide-react';
import { useHRStore } from '../../context/HRStoreContext';
import { useAuth } from '../../hooks/useAuth';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { useToast } from '../common/Toast';

const DAYS = ['', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export const AcademicsModule: React.FC = () => {
  const { user } = useAuth();
  const {
    employees,
    departments,
    timetable,
    appraisals,
    assignSubstitute,
    addTimetableSlot,
    removeTimetableSlot,
    submitAppraisal,
  } = useHRStore();
  const { showToast } = useToast();

  const [tab, setTab] = useState<'timetable' | 'appraisal'>('timetable');
  const [confirmRemoveSlot, setConfirmRemoveSlot] = useState<{ id: string; label: string } | null>(null);
  const [slotForm, setSlotForm] = useState({
    employeeId: employees.find((e) => e.category === 'teaching')?.id ?? '',
    lectureNo: '1',
    dayOfWeek: 1,
    startTime: '09:00',
    endTime: '10:00',
    subjectName: '',
    className: 'FY B.Sc.',
    roomNo: 'CR-101',
  });

  const currentEmp =
    employees.find(
      (e) =>
        e.id === user?.employeeId ||
        (user?.email && e.email.trim().toLowerCase() === user.email.trim().toLowerCase())
    ) ?? employees[0];
  const [pbasForm, setPbasForm] = useState({
    teachingHoursScore: 85,
    researchPublicationsScore: 30,
    institutionalDutiesScore: 40,
    selfAppraisalSummary: '',
  });

  if (!user) return null;
  const isHodOrAdmin = ['super_admin', 'hr_admin', 'hod'].includes(user.role);
  const teachingStaff = employees.filter((e) => e.category === 'teaching');

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-1 p-1 bg-zinc-100 dark:bg-zinc-800 rounded-xl w-fit">
        <button
          onClick={() => setTab('timetable')}
          className={`px-3.5 py-2 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 ${
            tab === 'timetable' ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-stone-100 shadow-xs' : 'text-zinc-600 dark:text-zinc-400'
          }`}
        >
          <Calendar className="w-3.5 h-3.5" /> Workload &amp; Timetable
        </button>
        <button
          onClick={() => setTab('appraisal')}
          className={`px-3.5 py-2 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 ${
            tab === 'appraisal' ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-stone-100 shadow-xs' : 'text-zinc-600 dark:text-zinc-400'
          }`}
        >
          <Award className="w-3.5 h-3.5" /> API / PBAS Appraisal
        </button>
      </div>

      {tab === 'timetable' && (
        <div className="space-y-6">
          {/* Weekly Lecture Load Summary */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {teachingStaff.slice(0, 4).map((t) => {
              const slots = timetable.filter((s) => s.employeeId === t.id);
              const dept = departments.find((d) => d.id === t.departmentId);
              return (
                <div key={t.id} className="rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-4">
                  <div className="text-xs font-semibold truncate">{t.fullName}</div>
                  <div className="text-[11px] text-zinc-500">{dept?.code}</div>
                  <div className="mt-2 text-xl font-bold font-mono-nums text-zinc-900 dark:text-stone-100">
                    {slots.length} <span className="text-xs font-normal text-zinc-500">lectures / wk</span>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-8 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-5 overflow-x-auto">
              <h3 className="text-sm font-semibold mb-4 flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-zinc-900 dark:text-stone-100" />
                Department Timetable &amp; Substitute Assignment
              </h3>
              <table className="w-full text-left text-xs">
                <thead className="border-b border-zinc-200 dark:border-zinc-800 text-zinc-500">
                  <tr>
                    <th className="py-2 pr-3">Lecture &amp; Day</th>
                    <th className="py-2 px-3">Subject / Class</th>
                    <th className="py-2 px-3">Assigned Faculty</th>
                    <th className="py-2 px-3">Substitute (When on Leave)</th>
                    {isHodOrAdmin && <th className="py-2 pl-2 text-right">Action</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                  {timetable.map((slot) => {
                    const fac = employees.find((e) => e.id === slot.employeeId);
                    return (
                      <tr key={slot.id}>
                        <td className="py-3 pr-3 font-mono-nums">
                          <div className="flex items-center gap-1.5">
                            <span className="font-semibold text-zinc-900 dark:text-stone-100">
                              {slot.lectureNo ? `Lec ${slot.lectureNo}` : 'Lec -'}
                            </span>
                            <span className="text-zinc-400">·</span>
                            <span className="font-medium">{DAYS[slot.dayOfWeek]}</span>
                          </div>
                          <div className="text-[11px] text-zinc-500">{slot.startTime} - {slot.endTime} · {slot.roomNo}</div>
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-semibold">{slot.subjectName}</div>
                          <div className="text-[11px] text-zinc-500">{slot.className}</div>
                        </td>
                        <td className="py-3 px-3">{fac?.fullName}</td>
                        <td className="py-3 px-3">
                          {isHodOrAdmin ? (
                            <select
                              value={slot.substituteEmployeeId ?? ''}
                              onChange={(e) => {
                                assignSubstitute(slot.id, e.target.value, user.fullName, user.role);
                                showToast('Substitute faculty assigned.', 'success');
                              }}
                              className="rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-2 py-1 text-xs"
                            >
                              <option value="">None (Regular)</option>
                              {teachingStaff
                                .filter((t) => t.id !== slot.employeeId)
                                .map((t) => (
                                  <option key={t.id} value={t.id}>{t.fullName}</option>
                                ))}
                            </select>
                          ) : (
                            <span>
                              {employees.find((e) => e.id === slot.substituteEmployeeId)?.fullName ?? 'Regular'}
                            </span>
                          )}
                        </td>
                        {isHodOrAdmin && (
                          <td className="py-3 pl-2 text-right">
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmRemoveSlot({
                                  id: slot.id,
                                  label: `${slot.lectureNo ? `Lec ${slot.lectureNo} · ` : ''}${slot.subjectName} (${slot.className})`,
                                })
                              }
                              className="px-2 py-1 rounded-lg border border-rose-200 dark:border-rose-900/60 text-rose-600 dark:text-rose-400 text-[11px] font-medium hover:bg-rose-50 dark:hover:bg-rose-950/40 inline-flex items-center gap-1"
                            >
                              <Trash2 className="w-3 h-3" /> Remove
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {isHodOrAdmin && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const fac = employees.find((emp) => emp.id === slotForm.employeeId);
                  if (!fac || !slotForm.subjectName) return;
                  addTimetableSlot(
                    {
                      id: `tt-${Date.now()}`,
                      employeeId: fac.id,
                      departmentId: fac.departmentId,
                      lectureNo: slotForm.lectureNo.trim() || '1',
                      dayOfWeek: Number(slotForm.dayOfWeek),
                      startTime: slotForm.startTime,
                      endTime: slotForm.endTime,
                      subjectName: slotForm.subjectName,
                      className: slotForm.className,
                      roomNo: slotForm.roomNo,
                    },
                    user.fullName,
                    user.role
                  );
                  setSlotForm({ ...slotForm, subjectName: '' });
                  showToast('Lecture slot added to timetable.', 'success');
                }}
                className="lg:col-span-4 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-5 space-y-3 h-fit text-xs"
              >
                <h3 className="text-sm font-semibold">Add Timetable Lecture</h3>
                <select
                  value={slotForm.employeeId}
                  onChange={(e) => setSlotForm({ ...slotForm, employeeId: e.target.value })}
                  className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2"
                >
                  {teachingStaff.map((t) => (
                    <option key={t.id} value={t.id}>{t.fullName}</option>
                  ))}
                </select>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={slotForm.dayOfWeek}
                    onChange={(e) => setSlotForm({ ...slotForm, dayOfWeek: Number(e.target.value) })}
                    className="rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2"
                  >
                    {DAYS.slice(1).map((d, i) => (
                      <option key={d} value={i + 1}>{d}</option>
                    ))}
                  </select>
                  <input
                    required
                    placeholder="Lecture No (e.g. 1)"
                    value={slotForm.lectureNo}
                    onChange={(e) => setSlotForm({ ...slotForm, lectureNo: e.target.value })}
                    className="rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 font-mono-nums"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input type="time" value={slotForm.startTime} onChange={(e) => setSlotForm({ ...slotForm, startTime: e.target.value })} className="rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2" />
                  <input type="time" value={slotForm.endTime} onChange={(e) => setSlotForm({ ...slotForm, endTime: e.target.value })} className="rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2" />
                </div>
                <input required placeholder="Subject Name" value={slotForm.subjectName} onChange={(e) => setSlotForm({ ...slotForm, subjectName: e.target.value })} className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2" />
                <div className="grid grid-cols-2 gap-2">
                  <input placeholder="Class (e.g. SY B.Com)" value={slotForm.className} onChange={(e) => setSlotForm({ ...slotForm, className: e.target.value })} className="rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2" />
                  <input placeholder="Room No" value={slotForm.roomNo} onChange={(e) => setSlotForm({ ...slotForm, roomNo: e.target.value })} className="rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2" />
                </div>
                <button type="submit" className="w-full py-2.5 rounded-xl bg-[#0A0A0C] hover:bg-zinc-800 text-[#F4F2F0] dark:bg-[#F4F2F0] dark:hover:bg-white dark:text-[#0A0A0C] font-medium inline-flex items-center justify-center gap-1.5 transition-colors">
                  <Plus className="w-4 h-4" /> Add Lecture
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {tab === 'appraisal' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-5 space-y-4">
            <h3 className="text-sm font-semibold">UGC API / PBAS Annual Performance Reports</h3>
            <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
              {appraisals.map((app) => {
                const emp = employees.find((e) => e.id === app.employeeId);
                const totalApi =
                  app.teachingHoursScore + app.researchPublicationsScore + app.institutionalDutiesScore;
                return (
                  <div key={app.id} className="py-4 space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <div>
                        <span className="font-semibold text-sm">{emp?.fullName}</span>
                        <span className="text-zinc-500 ml-2">AY {app.academicYear}</span>
                      </div>
                      <span className="font-mono-nums font-bold text-zinc-900 dark:text-stone-100">
                        API Score: {totalApi} · {app.status.replace('_', ' ')}
                      </span>
                    </div>
                    <p className="text-zinc-600 dark:text-zinc-300">{app.selfAppraisalSummary}</p>
                    <div className="text-[11px] text-zinc-500 font-mono-nums">
                      Category I (Teaching): {app.teachingHoursScore} · Category II (Co-curricular): {app.institutionalDutiesScore} · Category III (Research): {app.researchPublicationsScore}
                    </div>
                    {isHodOrAdmin && app.status === 'self_submitted' && (
                      <button
                        onClick={() => {
                          submitAppraisal(
                            {
                              ...app,
                              hodScore: totalApi,
                              hodReviewNotes: 'Verified against department IQAC file.',
                              finalRating: totalApi >= 160 ? 'Outstanding (A+)' : 'Very Good (A)',
                              status: 'principal_approved',
                            },
                            user.fullName,
                            user.role
                          );
                          showToast('PBAS appraisal reviewed & approved.', 'success');
                        }}
                        className="px-3 py-1.5 rounded-lg bg-[#0A0A0C] hover:bg-zinc-800 text-[#F4F2F0] dark:bg-[#F4F2F0] dark:hover:bg-white dark:text-[#0A0A0C] text-xs font-medium transition-colors"
                      >
                        Approve HOD &amp; Final PBAS
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              submitAppraisal(
                {
                  id: `app-${Date.now()}`,
                  employeeId: currentEmp?.id ?? user.id,
                  academicYear: '2026-27',
                  ...pbasForm,
                  status: 'self_submitted',
                },
                user.fullName,
                user.role
              );
              setPbasForm({ ...pbasForm, selfAppraisalSummary: '' });
              showToast('Self-Appraisal PBAS submitted for HOD review.', 'success');
            }}
            className="lg:col-span-5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-5 space-y-3 h-fit text-xs"
          >
            <h3 className="text-sm font-semibold">Submit Self-Appraisal (PBAS 2026-27)</h3>
            <label className="block">
              <span className="text-zinc-600 dark:text-zinc-400">Category I: Teaching &amp; Evaluation Score (Max 100)</span>
              <input type="number" max={100} value={pbasForm.teachingHoursScore} onChange={(e) => setPbasForm({ ...pbasForm, teachingHoursScore: Number(e.target.value) })} className="mt-1 w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 font-mono-nums" />
            </label>
            <label className="block">
              <span className="text-zinc-600 dark:text-zinc-400">Category II: Institutional &amp; Extension Duties (Max 50)</span>
              <input type="number" max={50} value={pbasForm.institutionalDutiesScore} onChange={(e) => setPbasForm({ ...pbasForm, institutionalDutiesScore: Number(e.target.value) })} className="mt-1 w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 font-mono-nums" />
            </label>
            <label className="block">
              <span className="text-zinc-600 dark:text-zinc-400">Category III: Research &amp; UGC-CARE Publications</span>
              <input type="number" max={100} value={pbasForm.researchPublicationsScore} onChange={(e) => setPbasForm({ ...pbasForm, researchPublicationsScore: Number(e.target.value) })} className="mt-1 w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 font-mono-nums" />
            </label>
            <textarea
              required
              rows={3}
              placeholder="Summarize lectures delivered, university exam duties, and publications..."
              value={pbasForm.selfAppraisalSummary}
              onChange={(e) => setPbasForm({ ...pbasForm, selfAppraisalSummary: e.target.value })}
              className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2"
            />
            <button type="submit" className="w-full py-2.5 rounded-xl bg-[#0A0A0C] hover:bg-zinc-800 text-[#F4F2F0] dark:bg-[#F4F2F0] dark:hover:bg-white dark:text-[#0A0A0C] font-medium transition-colors">
              Submit PBAS Self-Appraisal
            </button>
          </form>
        </div>
      )}

      <ConfirmDialog
        open={confirmRemoveSlot !== null}
        title="Remove Timetable Slot?"
        description={`Remove "${confirmRemoveSlot?.label ?? ''}" from the department timetable?`}
        confirmLabel="Remove Lecture"
        danger
        onCancel={() => setConfirmRemoveSlot(null)}
        onConfirm={() => {
          if (!confirmRemoveSlot) return;
          removeTimetableSlot(confirmRemoveSlot.id, user.fullName, user.role);
          showToast(`Removed ${confirmRemoveSlot.label}.`, 'success');
          setConfirmRemoveSlot(null);
        }}
      />
    </div>
  );
};
