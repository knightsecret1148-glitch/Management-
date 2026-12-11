import React, { useState } from 'react';
import { Briefcase, Check, LifeBuoy, Megaphone, Plus, Trash2, UserCheck } from 'lucide-react';
import { useHRStore } from '../../context/HRStoreContext';
import { useAuth } from '../../hooks/useAuth';
import { noticeSchema, ticketSchema } from '../../lib/validation';
import { Applicant, HelpdeskTicket } from '../../types/hr';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { useToast } from '../common/Toast';

export const OperationsModule: React.FC = () => {
  const { user } = useAuth();
  const {
    employees,
    departments,
    notices,
    tickets,
    vacancies,
    applicants,
    guestVisits,
    publishNotice,
    removeNotice,
    markNoticeRead,
    createTicket,
    updateTicketStatus,
    removeTicket,
    addVacancy,
    removeVacancy,
    addApplicant,
    updateApplicantStage,
    removeApplicant,
    logGuestVisit,
    checkOutGuest,
    removeGuestVisit,
  } = useHRStore();
  const { showToast } = useToast();

  const [tab, setTab] = useState<'notices' | 'helpdesk' | 'ats' | 'guests'>('notices');
  const [confirmRemove, setConfirmRemove] = useState<{
    type: 'notice' | 'ticket' | 'vacancy' | 'applicant' | 'guest';
    id: string;
    label: string;
  } | null>(null);
  const currentEmp =
    employees.find(
      (e) =>
        e.id === user?.employeeId ||
        (user?.email && e.email.trim().toLowerCase() === user.email.trim().toLowerCase())
    ) ?? employees[0];
  const currentActorId = currentEmp?.id ?? user?.id ?? 'system';
  const myDepartmentId = user?.departmentId ?? currentEmp?.departmentId;
  const isAdminOrHr = user?.role === 'super_admin' || user?.role === 'hr_admin';
  const isHodOrAdmin = isAdminOrHr || user?.role === 'hod';

  const [noticeForm, setNoticeForm] = useState({
    title: '',
    body: '',
    priority: 'normal' as 'normal' | 'important' | 'urgent',
    targetDepartmentId: '',
  });
  const [ticketForm, setTicketForm] = useState({
    category: 'Payroll' as HelpdeskTicket['category'],
    subject: '',
    description: '',
    priority: 'medium' as 'low' | 'medium' | 'high',
  });
  const [vacForm, setVacForm] = useState({
    title: '',
    departmentId: departments[1]?.id ?? '',
    positionsCount: 1,
    qualificationRequired: 'Postgraduate with NET/SET or Ph.D.',
    payScale: 'Academic Level 10',
  });
  const [aplForm, setAplForm] = useState({
    vacancyId: vacancies[0]?.id ?? '',
    fullName: '',
    email: '',
    phone: '',
    qualification: 'M.Sc., SET',
    experienceYears: 2,
  });
  const [guestForm, setGuestForm] = useState({
    visitorName: '',
    phone: '',
    purpose: 'Visiting Faculty Lecture',
    departmentId: departments[1]?.id ?? '',
    isVisitingFaculty: true,
    lectureTopic: '',
    honorariumAmount: 1500,
  });

  if (!user) return null;

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-1 p-1 bg-zinc-100 dark:bg-zinc-800 rounded-xl overflow-x-auto w-fit max-w-full">
        {[
          { id: 'notices', label: 'Notices & Circulars', icon: Megaphone },
          { id: 'helpdesk', label: 'Helpdesk Tickets', icon: LifeBuoy },
          ...(isHodOrAdmin ? [{ id: 'ats', label: 'Recruitment ATS', icon: Briefcase }] : []),
          { id: 'guests', label: 'Guest & Visiting Log', icon: UserCheck },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              onClick={() => setTab(item.id as typeof tab)}
              className={`px-3.5 py-2 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap ${
                tab === item.id ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-stone-100 shadow-xs' : 'text-zinc-600 dark:text-zinc-400'
              }`}
            >
              <Icon className="w-3.5 h-3.5" /> {item.label}
            </button>
          );
        })}
      </div>

      {/* NOTICES & CIRCULARS */}
      {tab === 'notices' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 space-y-3">
            {notices
              .filter((n) => !n.targetDepartmentId || n.targetDepartmentId === myDepartmentId || isAdminOrHr)
              .map((n) => {
                const isRead = n.readBy.includes(currentActorId);
                const deptName = departments.find((d) => d.id === n.targetDepartmentId)?.name ?? 'All College Staff';
                return (
                  <div key={n.id} className="rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-5 space-y-2">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="text-[11px] text-zinc-500">
                          {deptName} · {n.createdAt} ·{' '}
                          <span
                            className={`uppercase font-semibold ${
                              n.priority === 'urgent'
                                ? 'text-rose-600 dark:text-rose-400'
                                : n.priority === 'important'
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-zinc-900 dark:text-stone-100'
                            }`}
                          >
                            {n.priority}
                          </span>
                        </div>
                        <h4 className="text-sm font-semibold mt-0.5">{n.title}</h4>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          onClick={() => markNoticeRead(n.id, currentActorId)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-medium inline-flex items-center gap-1 ${
                            isRead
                              ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400'
                              : 'border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800'
                          }`}
                        >
                          <Check className="w-3 h-3" /> {isRead ? `Read (${n.readBy.length})` : 'Acknowledge'}
                        </button>
                        {isHodOrAdmin && (
                          <button
                            type="button"
                            onClick={() => setConfirmRemove({ type: 'notice', id: n.id, label: n.title })}
                            className="px-2 py-1 rounded-lg border border-rose-200 dark:border-rose-900/60 text-rose-600 dark:text-rose-400 text-[11px] font-medium hover:bg-rose-50 dark:hover:bg-rose-950/40 inline-flex items-center gap-1"
                            title="Remove notice"
                          >
                            <Trash2 className="w-3 h-3" /> Remove
                          </button>
                        )}
                      </div>
                    </div>
                    <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">{n.body}</p>
                    <div className="text-[11px] text-zinc-500">Issued by {n.publishedBy}</div>
                  </div>
                );
              })}
            {notices.filter((n) => !n.targetDepartmentId || n.targetDepartmentId === myDepartmentId || isAdminOrHr).length === 0 && (
              <div className="rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-8 text-center text-xs text-zinc-500">
                No active notices or circulars.
              </div>
            )}
          </div>

          {isHodOrAdmin && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const parsed = noticeSchema.safeParse(noticeForm);
                if (!parsed.success) {
                  showToast(parsed.error.issues[0]?.message ?? 'Invalid notice', 'error');
                  return;
                }
                publishNotice(
                  {
                    id: `not-${Date.now()}`,
                    title: noticeForm.title,
                    body: noticeForm.body,
                    priority: noticeForm.priority,
                    targetDepartmentId: noticeForm.targetDepartmentId || undefined,
                    publishedBy: user.fullName,
                    readBy: [currentActorId],
                    createdAt: new Date().toISOString().slice(0, 10),
                  },
                  user.fullName,
                  user.role
                );
                setNoticeForm({ title: '', body: '', priority: 'normal', targetDepartmentId: '' });
                showToast('Circular published with read receipt tracking.', 'success');
              }}
              className="lg:col-span-5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-5 space-y-3 h-fit text-xs"
            >
              <h3 className="text-sm font-semibold">Publish Notice / Circular</h3>
              <input required placeholder="Circular Title" value={noticeForm.title} onChange={(e) => setNoticeForm({ ...noticeForm, title: e.target.value })} className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2" />
              <textarea required rows={4} placeholder="Notice details..." value={noticeForm.body} onChange={(e) => setNoticeForm({ ...noticeForm, body: e.target.value })} className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2" />
              <div className="grid grid-cols-2 gap-2">
                <select value={noticeForm.priority} onChange={(e) => setNoticeForm({ ...noticeForm, priority: e.target.value as typeof noticeForm.priority })} className="rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2">
                  <option value="normal">Normal</option>
                  <option value="important">Important</option>
                  <option value="urgent">Urgent</option>
                </select>
                <select value={noticeForm.targetDepartmentId} onChange={(e) => setNoticeForm({ ...noticeForm, targetDepartmentId: e.target.value })} className="rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2">
                  <option value="">All Departments</option>
                  {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                </select>
              </div>
              <button type="submit" className="w-full py-2.5 rounded-xl bg-[#0A0A0C] hover:bg-zinc-800 text-[#F4F2F0] dark:bg-[#F4F2F0] dark:hover:bg-white dark:text-[#0A0A0C] font-medium transition-colors">Publish Circular</button>
            </form>
          )}
        </div>
      )}

      {/* HELPDESK & GRIEVANCE TICKETS */}
      {tab === 'helpdesk' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 divide-y divide-zinc-100 dark:divide-zinc-800">
            {tickets
              .filter((t) => isAdminOrHr || t.employeeId === currentActorId)
              .map((tkt) => {
                const emp = employees.find((e) => e.id === tkt.employeeId);
                return (
                  <div key={tkt.id} className="p-5 space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-sm">{tkt.subject}</span>
                      <span
                        className={`uppercase font-semibold ${
                          tkt.status === 'resolved'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-zinc-900 dark:text-stone-100'
                        }`}
                      >
                        {tkt.status.replace('_', ' ')}
                      </span>
                    </div>
                    <div className="text-zinc-500">{emp?.fullName} · {tkt.category} · Priority: {tkt.priority}</div>
                    <p className="text-zinc-600 dark:text-zinc-300">{tkt.description}</p>
                    {(isAdminOrHr || tkt.employeeId === currentActorId) && (
                      <div className="pt-1 flex flex-wrap gap-2">
                        {isAdminOrHr && tkt.status !== 'resolved' && (
                          <button
                            onClick={() => {
                              updateTicketStatus(tkt.id, 'resolved', 'Resolved by HR Office', user.fullName, user.role);
                              showToast('Ticket marked resolved.', 'success');
                            }}
                            className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-medium transition-colors"
                          >
                            Mark Resolved
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setConfirmRemove({ type: 'ticket', id: tkt.id, label: tkt.subject })}
                          className="px-2.5 py-1 rounded-lg border border-rose-200 dark:border-rose-900/60 text-rose-600 dark:text-rose-400 text-[11px] font-medium hover:bg-rose-50 dark:hover:bg-rose-950/40 inline-flex items-center gap-1"
                        >
                          <Trash2 className="w-3 h-3" /> Remove
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            {tickets.filter((t) => isAdminOrHr || t.employeeId === currentActorId).length === 0 && (
              <div className="p-8 text-center text-xs text-zinc-500">No helpdesk tickets found.</div>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              const parsed = ticketSchema.safeParse(ticketForm);
              if (!parsed.success) {
                showToast(parsed.error.issues[0]?.message ?? 'Invalid ticket', 'error');
                return;
              }
              createTicket(
                {
                  id: `tkt-${Date.now()}`,
                  employeeId: currentActorId,
                  ...ticketForm,
                  status: 'open',
                  createdAt: new Date().toISOString().slice(0, 10),
                },
                user.fullName,
                user.role
              );
              setTicketForm({ ...ticketForm, subject: '', description: '' });
              showToast('Helpdesk ticket raised.', 'success');
            }}
            className="lg:col-span-5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-5 space-y-3 h-fit text-xs"
          >
            <h3 className="text-sm font-semibold">Raise HR Helpdesk / Grievance Ticket</h3>
            <select value={ticketForm.category} onChange={(e) => setTicketForm({ ...ticketForm, category: e.target.value as HelpdeskTicket['category'] })} className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2">
              <option value="Payroll">Payroll</option>
              <option value="Attendance">Attendance</option>
              <option value="Leave">Leave</option>
              <option value="IT & Portal">IT &amp; Portal</option>
              <option value="Grievance">Grievance</option>
              <option value="Documents">Documents</option>
            </select>
            <input required placeholder="Subject" value={ticketForm.subject} onChange={(e) => setTicketForm({ ...ticketForm, subject: e.target.value })} className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2" />
            <textarea required rows={3} placeholder="Describe your query or grievance..." value={ticketForm.description} onChange={(e) => setTicketForm({ ...ticketForm, description: e.target.value })} className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2" />
            <button type="submit" className="w-full py-2.5 rounded-xl bg-[#0A0A0C] hover:bg-zinc-800 text-[#F4F2F0] dark:bg-[#F4F2F0] dark:hover:bg-white dark:text-[#0A0A0C] font-medium transition-colors">Submit Ticket</button>
          </form>
        </div>
      )}

      {/* RECRUITMENT MINI-ATS */}
      {tab === 'ats' && isHodOrAdmin && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 space-y-4">
            <div className="rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-5 space-y-3">
              <h3 className="text-sm font-semibold">Open College Vacancies</h3>
              {vacancies.length === 0 ? (
                <div className="text-xs text-zinc-500 py-4 text-center">No open vacancies posted.</div>
              ) : (
                vacancies.map((v) => (
                  <div key={v.id} className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-3.5 text-xs flex items-start justify-between gap-3">
                    <div>
                      <div className="font-semibold">{v.title}</div>
                      <div className="text-zinc-500">{v.qualificationRequired} · {v.payScale}</div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <div className="text-right font-mono-nums">
                        <div>{v.positionsCount} post(s)</div>
                        <div className="text-emerald-600 dark:text-emerald-400 uppercase">{v.status}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setConfirmRemove({ type: 'vacancy', id: v.id, label: v.title })}
                        className="px-2 py-1 rounded-lg border border-rose-200 dark:border-rose-900/60 text-rose-600 dark:text-rose-400 text-[11px] font-medium hover:bg-rose-50 dark:hover:bg-rose-950/40 inline-flex items-center gap-1"
                      >
                        <Trash2 className="w-3 h-3" /> Remove
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-5 space-y-3">
              <h3 className="text-sm font-semibold">Applicant Pipeline</h3>
              {applicants.length === 0 ? (
                <div className="text-xs text-zinc-500 py-4 text-center">No applicants in pipeline.</div>
              ) : (
                applicants.map((a) => (
                  <div key={a.id} className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-3.5 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <div className="font-semibold">{a.fullName}</div>
                      <div className="text-zinc-500">{a.qualification} · {a.experienceYears} yrs exp · {a.phone}</div>
                    </div>
                    <div className="flex items-center gap-2">
                      <select
                        value={a.stage}
                        onChange={(e) => {
                          updateApplicantStage(a.id, e.target.value as Applicant['stage'], user.fullName, user.role);
                          showToast('Applicant stage updated.', 'success');
                        }}
                        className="rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-2.5 py-1.5"
                      >
                        <option value="applied">Applied</option>
                        <option value="shortlisted">Shortlisted</option>
                        <option value="interview_scheduled">Interview Scheduled</option>
                        <option value="selected">Selected</option>
                        <option value="rejected">Rejected</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => setConfirmRemove({ type: 'applicant', id: a.id, label: a.fullName })}
                        className="px-2 py-1.5 rounded-lg border border-rose-200 dark:border-rose-900/60 text-rose-600 dark:text-rose-400 text-[11px] font-medium hover:bg-rose-50 dark:hover:bg-rose-950/40 inline-flex items-center gap-1"
                      >
                        <Trash2 className="w-3 h-3" /> Remove
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="lg:col-span-5 space-y-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!vacForm.title) return;
                addVacancy(
                  {
                    id: `vac-${Date.now()}`,
                    ...vacForm,
                    category: 'teaching',
                    closingDate: '2026-12-31',
                    status: 'open',
                  },
                  user.fullName,
                  user.role
                );
                setVacForm({ ...vacForm, title: '' });
                showToast('Vacancy posted.', 'success');
              }}
              className="rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-5 space-y-3 text-xs"
            >
              <h3 className="text-sm font-semibold">Post New Vacancy</h3>
              <input required placeholder="Position Title (e.g. Asst Prof Botany)" value={vacForm.title} onChange={(e) => setVacForm({ ...vacForm, title: e.target.value })} className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2" />
              <select value={vacForm.departmentId} onChange={(e) => setVacForm({ ...vacForm, departmentId: e.target.value })} className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2">
                {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
              <button type="submit" className="w-full py-2 rounded-xl bg-[#0A0A0C] hover:bg-zinc-800 text-[#F4F2F0] dark:bg-[#F4F2F0] dark:hover:bg-white dark:text-[#0A0A0C] font-medium inline-flex items-center justify-center gap-1 transition-colors">
                <Plus className="w-4 h-4" /> Post Vacancy
              </button>
            </form>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!aplForm.fullName) return;
                addApplicant(
                  {
                    id: `apl-${Date.now()}`,
                    ...aplForm,
                    stage: 'applied',
                  },
                  user.fullName,
                  user.role
                );
                setAplForm({ ...aplForm, fullName: '', email: '', phone: '' });
                showToast('Candidate added to ATS.', 'success');
              }}
              className="rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-5 space-y-3 text-xs"
            >
              <h3 className="text-sm font-semibold">Add Applicant</h3>
              <select value={aplForm.vacancyId} onChange={(e) => setAplForm({ ...aplForm, vacancyId: e.target.value })} className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2">
                {vacancies.map((v) => <option key={v.id} value={v.id}>{v.title}</option>)}
              </select>
              <input required placeholder="Candidate Full Name" value={aplForm.fullName} onChange={(e) => setAplForm({ ...aplForm, fullName: e.target.value })} className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2" />
              <input required type="email" placeholder="Email" value={aplForm.email} onChange={(e) => setAplForm({ ...aplForm, email: e.target.value })} className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2" />
              <input required placeholder="Phone" value={aplForm.phone} onChange={(e) => setAplForm({ ...aplForm, phone: e.target.value })} className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2" />
              <button type="submit" className="w-full py-2 rounded-xl bg-[#0A0A0C] hover:bg-zinc-800 text-[#F4F2F0] dark:bg-[#F4F2F0] dark:hover:bg-white dark:text-[#0A0A0C] font-medium transition-colors">Add Candidate</button>
            </form>
          </div>
        </div>
      )}

      {/* BIOMETRIC-FREE VISITOR & VISITING FACULTY LOG */}
      {tab === 'guests' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-5 space-y-3">
            <h3 className="text-sm font-semibold">Visiting Faculty &amp; Campus Guest Log</h3>
            <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
              {guestVisits.map((gv) => (
                <div key={gv.id} className="py-3 flex items-center justify-between text-xs">
                  <div>
                    <div className="font-semibold">{gv.visitorName}</div>
                    <div className="text-zinc-500">
                      {gv.purpose} {gv.isVisitingFaculty ? `· Honorarium Rs ${gv.honorariumAmount}` : ''}
                    </div>
                    <div className="text-[11px] font-mono-nums text-zinc-400">
                      In: {new Date(gv.checkInAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                      {gv.checkOutAt ? ` · Out: ${new Date(gv.checkOutAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {!gv.checkOutAt && (
                      <button
                        onClick={() => checkOutGuest(gv.id)}
                        className="px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 font-medium"
                      >
                        Check Out
                      </button>
                    )}
                    {isHodOrAdmin && (
                      <button
                        type="button"
                        onClick={() => setConfirmRemove({ type: 'guest', id: gv.id, label: gv.visitorName })}
                        className="px-2 py-1.5 rounded-lg border border-rose-200 dark:border-rose-900/60 text-rose-600 dark:text-rose-400 text-[11px] font-medium hover:bg-rose-50 dark:hover:bg-rose-950/40 inline-flex items-center gap-1"
                      >
                        <Trash2 className="w-3 h-3" /> Remove
                      </button>
                    )}
                  </div>
                </div>
              ))}
              {guestVisits.length === 0 && (
                <div className="py-6 text-center text-xs text-zinc-500">No guest or visiting faculty entries recorded.</div>
              )}
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!guestForm.visitorName) return;
              logGuestVisit(
                {
                  id: `gv-${Date.now()}`,
                  ...guestForm,
                  hostEmployeeId: currentActorId,
                  checkInAt: new Date().toISOString(),
                },
                user.fullName,
                user.role
              );
              setGuestForm({ ...guestForm, visitorName: '', phone: '', lectureTopic: '' });
              showToast('Guest / Visiting faculty checked in.', 'success');
            }}
            className="lg:col-span-5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-5 space-y-3 h-fit text-xs"
          >
            <h3 className="text-sm font-semibold">Log Visiting Faculty / Guest</h3>
            <input required placeholder="Visitor / Guest Faculty Name" value={guestForm.visitorName} onChange={(e) => setGuestForm({ ...guestForm, visitorName: e.target.value })} className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2" />
            <input required placeholder="Phone Number" value={guestForm.phone} onChange={(e) => setGuestForm({ ...guestForm, phone: e.target.value })} className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2" />
            <input placeholder="Lecture Topic / Purpose" value={guestForm.lectureTopic} onChange={(e) => setGuestForm({ ...guestForm, lectureTopic: e.target.value })} className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2" />
            <input type="number" placeholder="Honorarium (INR)" value={guestForm.honorariumAmount} onChange={(e) => setGuestForm({ ...guestForm, honorariumAmount: Number(e.target.value) })} className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 font-mono-nums" />
            <button type="submit" className="w-full py-2.5 rounded-xl bg-[#0A0A0C] hover:bg-zinc-800 text-[#F4F2F0] dark:bg-[#F4F2F0] dark:hover:bg-white dark:text-[#0A0A0C] font-medium transition-colors">Record Guest Entry</button>
          </form>
        </div>
      )}

      <ConfirmDialog
        open={confirmRemove !== null}
        title={`Remove ${confirmRemove?.label ?? 'Record'}?`}
        description={
          confirmRemove?.type === 'vacancy'
            ? `This will remove the vacancy "${confirmRemove.label}" and any associated applicant entries from the recruitment pipeline.`
            : `This will permanently remove "${confirmRemove?.label ?? ''}" and record the action in the audit trail.`
        }
        confirmLabel="Remove"
        danger
        onCancel={() => setConfirmRemove(null)}
        onConfirm={() => {
          if (!confirmRemove) return;
          if (confirmRemove.type === 'notice') {
            removeNotice(confirmRemove.id, user.fullName, user.role);
          } else if (confirmRemove.type === 'ticket') {
            removeTicket(confirmRemove.id, user.fullName, user.role);
          } else if (confirmRemove.type === 'vacancy') {
            removeVacancy(confirmRemove.id, user.fullName, user.role);
          } else if (confirmRemove.type === 'applicant') {
            removeApplicant(confirmRemove.id, user.fullName, user.role);
          } else if (confirmRemove.type === 'guest') {
            removeGuestVisit(confirmRemove.id, user.fullName, user.role);
          }
          showToast(`Removed "${confirmRemove.label}".`, 'success');
          setConfirmRemove(null);
        }}
      />
    </div>
  );
};
