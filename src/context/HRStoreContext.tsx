import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  INITIAL_ADVANCES,
  INITIAL_APPLICANTS,
  INITIAL_APPRAISALS,
  INITIAL_ATTENDANCE,
  INITIAL_AUDIT_LOGS,
  INITIAL_CAMPUSES,
  INITIAL_DEPARTMENTS,
  INITIAL_DESIGNATIONS,
  INITIAL_EMPLOYEES,
  INITIAL_GUEST_VISITS,
  INITIAL_HOLIDAYS,
  INITIAL_LEAVE_BALANCES,
  INITIAL_LEAVE_REQUESTS,
  INITIAL_LEAVE_TYPES,
  INITIAL_NOTICES,
  INITIAL_PAYROLL_RUNS,
  INITIAL_PAYSLIPS,
  INITIAL_SALARY_STRUCTURES,
  INITIAL_SETTINGS,
  INITIAL_SHIFTS,
  INITIAL_TICKETS,
  INITIAL_TIMETABLE,
  INITIAL_VACANCIES,
} from '../data/seedData';
import { generateEmployeePayslip } from '../lib/payrollEngine';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import {
  AdvanceLoan,
  Applicant,
  Appraisal,
  AttendanceCorrection,
  AttendanceRecord,
  AttendanceStatus,
  AuditLog,
  CampusLocation,
  CollegeSettings,
  Department,
  Designation,
  Employee,
  GuestVisit,
  HelpdeskTicket,
  Holiday,
  LeaveBalance,
  LeaveRequest,
  LeaveType,
  Notice,
  PayrollRun,
  PayrollStatus,
  Payslip,
  SalaryStructure,
  Shift,
  TimetableSlot,
  UserRole,
  Vacancy,
} from '../types/hr';

interface HRStoreContextValue {
  settings: CollegeSettings;
  campuses: CampusLocation[];
  shifts: Shift[];
  departments: Department[];
  designations: Designation[];
  employees: Employee[];
  attendance: AttendanceRecord[];
  corrections: AttendanceCorrection[];
  leaveTypes: LeaveType[];
  leaveBalances: LeaveBalance[];
  leaveRequests: LeaveRequest[];
  holidays: Holiday[];
  salaryStructures: SalaryStructure[];
  payrollRuns: PayrollRun[];
  payslips: Payslip[];
  advances: AdvanceLoan[];
  notices: Notice[];
  tickets: HelpdeskTicket[];
  appraisals: Appraisal[];
  vacancies: Vacancy[];
  applicants: Applicant[];
  timetable: TimetableSlot[];
  guestVisits: GuestVisit[];
  auditLogs: AuditLog[];
  realtimeConnected: boolean;

  recordAttendance: (rec: AttendanceRecord, actorName: string, actorRole: UserRole) => Promise<void>;
  correctAttendance: (params: {
    attendanceId: string;
    newStatus: AttendanceStatus;
    reason: string;
    actorName: string;
    actorRole: UserRole;
  }) => void;
  reviewOutsideRequest: (attendanceId: string, approved: boolean, actorName: string, actorRole: UserRole) => void;
  addEmployee: (emp: Employee, actorName: string, actorRole: UserRole) => void;
  updateEmployee: (emp: Employee, actorName: string, actorRole: UserRole) => void;
  removeEmployee: (employeeId: string, actorName: string, actorRole: UserRole) => void;
  bulkImportEmployees: (emps: Employee[], actorName: string, actorRole: UserRole) => void;
  addEmployeeDoc: (employeeId: string, doc: Employee['documents'][number], actorName: string, actorRole: UserRole) => void;
  removeEmployeeDoc: (employeeId: string, docId: string, actorName: string, actorRole: UserRole) => void;
  addDepartment: (dept: Department, actorName: string, actorRole: UserRole) => void;
  removeDepartment: (deptId: string, actorName: string, actorRole: UserRole) => void;
  addDesignation: (desig: Designation, actorName: string, actorRole: UserRole) => void;
  removeDesignation: (desigId: string, actorName: string, actorRole: UserRole) => void;
  addShift: (shift: Shift, actorName: string, actorRole: UserRole) => void;
  updateShift: (shift: Shift, actorName: string, actorRole: UserRole) => void;
  removeShift: (shiftId: string, actorName: string, actorRole: UserRole) => void;
  updateLeaveType: (lt: LeaveType, actorName: string, actorRole: UserRole) => void;
  submitLeaveRequest: (req: LeaveRequest, actorName: string, actorRole: UserRole) => void;
  reviewLeaveRequest: (params: {
    id: string;
    decision: 'approve' | 'reject';
    remarks: string;
    reviewerRole: UserRole;
    reviewerName: string;
  }) => void;
  saveSalaryStructure: (st: SalaryStructure, actorName: string, actorRole: UserRole) => void;
  runMonthlyPayroll: (month: number, year: number, arrearsMap: Record<string, number>, actorName: string, actorRole: UserRole) => PayrollRun;
  updatePayrollStatus: (runId: string, status: PayrollStatus, actorName: string, actorRole: UserRole) => void;
  addAdvance: (adv: AdvanceLoan, actorName: string, actorRole: UserRole) => void;
  publishNotice: (notice: Notice, actorName: string, actorRole: UserRole) => void;
  removeNotice: (noticeId: string, actorName: string, actorRole: UserRole) => void;
  markNoticeRead: (noticeId: string, employeeId: string) => void;
  createTicket: (ticket: HelpdeskTicket, actorName: string, actorRole: UserRole) => void;
  updateTicketStatus: (ticketId: string, status: HelpdeskTicket['status'], notes: string, actorName: string, actorRole: UserRole) => void;
  removeTicket: (ticketId: string, actorName: string, actorRole: UserRole) => void;
  submitAppraisal: (app: Appraisal, actorName: string, actorRole: UserRole) => void;
  assignSubstitute: (slotId: string, substituteEmployeeId: string, actorName: string, actorRole: UserRole) => void;
  addTimetableSlot: (slot: TimetableSlot, actorName: string, actorRole: UserRole) => void;
  removeTimetableSlot: (slotId: string, actorName: string, actorRole: UserRole) => void;
  addApplicant: (apl: Applicant, actorName: string, actorRole: UserRole) => void;
  updateApplicantStage: (id: string, stage: Applicant['stage'], actorName: string, actorRole: UserRole) => void;
  removeApplicant: (applicantId: string, actorName: string, actorRole: UserRole) => void;
  addVacancy: (vac: Vacancy, actorName: string, actorRole: UserRole) => void;
  removeVacancy: (vacancyId: string, actorName: string, actorRole: UserRole) => void;
  logGuestVisit: (visit: GuestVisit, actorName: string, actorRole: UserRole) => void;
  checkOutGuest: (id: string) => void;
  removeGuestVisit: (visitId: string, actorName: string, actorRole: UserRole) => void;
  addCampusLocation: (campus: CampusLocation, actorName: string, actorRole: UserRole) => void;
  removeCampusLocation: (campusId: string, actorName: string, actorRole: UserRole) => void;
  updateSettings: (next: CollegeSettings, actorName: string, actorRole: UserRole) => void;
  initializeInstitution: (params: {
    collegeName: string;
    collegeAddress: string;
    adminEmployee: Employee;
    campus?: CampusLocation;
  }) => void;
  exportFullBackupJson: () => void;
}

const HRStoreContext = createContext<HRStoreContextValue | null>(null);
const STORE_KEY = 'collegehr_pro_store_v2';

function clearLegacyDemoStorageOnce() {
  try {
    const flagKey = 'collegehr_pro_v2_purged';
    if (localStorage.getItem(flagKey) === '1') return;
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (
        k &&
        (k.startsWith('collegehr_pro_store_v1_') ||
          k === 'collegehr_demo_user_v1' ||
          k === 'collegehr_staff_credentials_v1')
      ) {
        keysToRemove.push(k);
      }
    }
    keysToRemove.forEach((k) => localStorage.removeItem(k));
    localStorage.setItem(flagKey, '1');
  } catch {
    // Ignore storage errors
  }
}

clearLegacyDemoStorageOnce();

export const HRStoreProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const load = <T,>(key: string, fallback: T): T => {
    try {
      const raw = localStorage.getItem(`${STORE_KEY}_${key}`);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw) as T;
      if (parsed === null || parsed === undefined) return fallback;
      if (Array.isArray(fallback) && !Array.isArray(parsed)) return fallback;
      return parsed;
    } catch {
      return fallback;
    }
  };

  const [settings, setSettings] = useState<CollegeSettings>(() => load('settings', INITIAL_SETTINGS));
  const [campuses, setCampuses] = useState<CampusLocation[]>(() => load('campuses', INITIAL_CAMPUSES));
  const [shifts, setShifts] = useState<Shift[]>(() => load('shifts', INITIAL_SHIFTS));
  const [departments, setDepartments] = useState<Department[]>(() => load('departments', INITIAL_DEPARTMENTS));
  const [designations, setDesignations] = useState<Designation[]>(() => load('designations', INITIAL_DESIGNATIONS));
  const [employees, setEmployees] = useState<Employee[]>(() => load('employees', INITIAL_EMPLOYEES));
  const [attendance, setAttendance] = useState<AttendanceRecord[]>(() => load('attendance', INITIAL_ATTENDANCE));
  const [corrections, setCorrections] = useState<AttendanceCorrection[]>(() => load('corrections', []));
  const [leaveTypes, setLeaveTypes] = useState<LeaveType[]>(() => load('leaveTypes', INITIAL_LEAVE_TYPES));
  const [leaveBalances, setLeaveBalances] = useState<LeaveBalance[]>(() => load('leaveBalances', INITIAL_LEAVE_BALANCES));
  const [leaveRequests, setLeaveRequests] = useState<LeaveRequest[]>(() => load('leaveRequests', INITIAL_LEAVE_REQUESTS));
  const [holidays] = useState<Holiday[]>(INITIAL_HOLIDAYS);
  const [salaryStructures, setSalaryStructures] = useState<SalaryStructure[]>(() => load('salaryStructures', INITIAL_SALARY_STRUCTURES));
  const [payrollRuns, setPayrollRuns] = useState<PayrollRun[]>(() => load('payrollRuns', INITIAL_PAYROLL_RUNS));
  const [payslips, setPayslips] = useState<Payslip[]>(() => load('payslips', INITIAL_PAYSLIPS));
  const [advances, setAdvances] = useState<AdvanceLoan[]>(() => load('advances', INITIAL_ADVANCES));
  const [notices, setNotices] = useState<Notice[]>(() => load('notices', INITIAL_NOTICES));
  const [tickets, setTickets] = useState<HelpdeskTicket[]>(() => load('tickets', INITIAL_TICKETS));
  const [appraisals, setAppraisals] = useState<Appraisal[]>(() => load('appraisals', INITIAL_APPRAISALS));
  const [vacancies, setVacancies] = useState<Vacancy[]>(() => load('vacancies', INITIAL_VACANCIES));
  const [applicants, setApplicants] = useState<Applicant[]>(() => load('applicants', INITIAL_APPLICANTS));
  const [timetable, setTimetable] = useState<TimetableSlot[]>(() => load('timetable', INITIAL_TIMETABLE));
  const [guestVisits, setGuestVisits] = useState<GuestVisit[]>(() => load('guestVisits', INITIAL_GUEST_VISITS));
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>(() => load('auditLogs', INITIAL_AUDIT_LOGS));
  const [realtimeConnected, setRealtimeConnected] = useState(false);

  // Persist locally for seamless offline-first PWA cache
  useEffect(() => {
    try {
      localStorage.setItem(`${STORE_KEY}_settings`, JSON.stringify(settings));
      localStorage.setItem(`${STORE_KEY}_campuses`, JSON.stringify(campuses));
      localStorage.setItem(`${STORE_KEY}_shifts`, JSON.stringify(shifts));
      localStorage.setItem(`${STORE_KEY}_departments`, JSON.stringify(departments));
      localStorage.setItem(`${STORE_KEY}_designations`, JSON.stringify(designations));
      localStorage.setItem(`${STORE_KEY}_employees`, JSON.stringify(employees));
      localStorage.setItem(`${STORE_KEY}_attendance`, JSON.stringify(attendance));
      localStorage.setItem(`${STORE_KEY}_corrections`, JSON.stringify(corrections));
      localStorage.setItem(`${STORE_KEY}_leaveTypes`, JSON.stringify(leaveTypes));
      localStorage.setItem(`${STORE_KEY}_leaveBalances`, JSON.stringify(leaveBalances));
      localStorage.setItem(`${STORE_KEY}_leaveRequests`, JSON.stringify(leaveRequests));
      localStorage.setItem(`${STORE_KEY}_salaryStructures`, JSON.stringify(salaryStructures));
      localStorage.setItem(`${STORE_KEY}_payrollRuns`, JSON.stringify(payrollRuns));
      localStorage.setItem(`${STORE_KEY}_payslips`, JSON.stringify(payslips));
      localStorage.setItem(`${STORE_KEY}_advances`, JSON.stringify(advances));
      localStorage.setItem(`${STORE_KEY}_notices`, JSON.stringify(notices));
      localStorage.setItem(`${STORE_KEY}_tickets`, JSON.stringify(tickets));
      localStorage.setItem(`${STORE_KEY}_appraisals`, JSON.stringify(appraisals));
      localStorage.setItem(`${STORE_KEY}_vacancies`, JSON.stringify(vacancies));
      localStorage.setItem(`${STORE_KEY}_applicants`, JSON.stringify(applicants));
      localStorage.setItem(`${STORE_KEY}_timetable`, JSON.stringify(timetable));
      localStorage.setItem(`${STORE_KEY}_guestVisits`, JSON.stringify(guestVisits));
      localStorage.setItem(`${STORE_KEY}_auditLogs`, JSON.stringify(auditLogs));
    } catch {
      // Ignore quota exceeded on large selfies
    }
  }, [
    settings, campuses, shifts, departments, designations, employees, attendance, corrections,
    leaveTypes, leaveBalances, leaveRequests, salaryStructures, payrollRuns, payslips,
    advances, notices, tickets, appraisals, vacancies, applicants, timetable,
    guestVisits, auditLogs,
  ]);

  // Subscribe to Supabase Realtime when Supabase env vars are configured
  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return;
    const channel = supabase
      .channel('collegehr-live-board')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'attendance' }, (payload) => {
        if (payload.new && typeof payload.new === 'object') {
          const row = payload.new as Record<string, unknown>;
          setAttendance((prev) => {
            const mapped: AttendanceRecord = {
              id: String(row.id),
              employeeId: String(row.employee_id),
              attendanceDate: String(row.attendance_date),
              shiftId: String(row.shift_id ?? 'shift-gen'),
              checkInAt: row.check_in_at ? String(row.check_in_at) : undefined,
              checkOutAt: row.check_out_at ? String(row.check_out_at) : undefined,
              checkInLat: Number(row.check_in_lat ?? 0),
              checkInLng: Number(row.check_in_lng ?? 0),
              withinGeofence: Boolean(row.within_geofence),
              faceMatchScore: row.face_match_score ? Number(row.face_match_score) : undefined,
              isSuspicious: Boolean(row.is_suspicious),
              antiSpoofFlags: Array.isArray(row.anti_spoof_flags) ? (row.anti_spoof_flags as string[]) : [],
              deviceInfo: (row.device_info as AttendanceRecord['deviceInfo']) ?? {},
              status: (row.status as AttendanceStatus) ?? 'present',
              lateMinutes: Number(row.late_minutes ?? 0),
              overtimeMinutes: Number(row.overtime_minutes ?? 0),
              workingMinutes: Number(row.working_minutes ?? 0),
            };
            const exists = prev.some((p) => p.id === mapped.id);
            return exists ? prev.map((p) => (p.id === mapped.id ? mapped : p)) : [mapped, ...prev];
          });
        }
      })
      .subscribe((status) => {
        setRealtimeConnected(status === 'SUBSCRIBED');
      });

    return () => {
      supabase?.removeChannel(channel);
    };
  }, []);

  const appendAudit = useCallback(
    (actorName: string, actorRole: UserRole, action: string, entityType: string, entityId: string, details: string) => {
      setAuditLogs((prev) => [
        {
          id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          actorName,
          actorRole,
          action,
          entityType,
          entityId,
          details,
          createdAt: new Date().toISOString(),
        },
        ...prev,
      ]);
    },
    []
  );

  const recordAttendance = async (rec: AttendanceRecord, actorName: string, actorRole: UserRole) => {
    setAttendance((prev) => {
      const idx = prev.findIndex(
        (a) => a.employeeId === rec.employeeId && a.attendanceDate === rec.attendanceDate
      );
      if (idx >= 0) {
        const clone = [...prev];
        clone[idx] = rec;
        return clone;
      }
      return [rec, ...prev];
    });
    appendAudit(
      actorName,
      actorRole,
      rec.checkOutAt ? 'ATTENDANCE_CHECK_OUT' : 'ATTENDANCE_CHECK_IN',
      'attendance',
      rec.id,
      `${rec.checkOutAt ? 'Checked out' : 'Checked in'} (${rec.withinGeofence ? 'Inside Campus' : 'Outside Request'}, Face Match ${rec.faceMatchScore ?? '-'}%)`
    );
  };

  const correctAttendance = (params: {
    attendanceId: string;
    newStatus: AttendanceStatus;
    reason: string;
    actorName: string;
    actorRole: UserRole;
  }) => {
    setAttendance((prev) =>
      prev.map((a) => {
        if (a.id !== params.attendanceId) return a;
        setCorrections((cPrev) => [
          {
            id: `corr-${Date.now()}`,
            attendanceId: a.id,
            employeeId: a.employeeId,
            correctedByName: params.actorName,
            previousStatus: a.status,
            newStatus: params.newStatus,
            reason: params.reason,
            createdAt: new Date().toISOString(),
          },
          ...cPrev,
        ]);
        return { ...a, status: params.newStatus, correctionReason: params.reason };
      })
    );
    appendAudit(params.actorName, params.actorRole, 'ATTENDANCE_CORRECTED', 'attendance', params.attendanceId, params.reason);
  };

  const reviewOutsideRequest = (attendanceId: string, approved: boolean, actorName: string, actorRole: UserRole) => {
    setAttendance((prev) =>
      prev.map((a) =>
        a.id === attendanceId
          ? {
              ...a,
              outsideRequestStatus: approved ? 'approved' : 'rejected',
              status: approved ? a.status : 'absent',
            }
          : a
      )
    );
    appendAudit(
      actorName,
      actorRole,
      approved ? 'OUTSIDE_ATTENDANCE_APPROVED' : 'OUTSIDE_ATTENDANCE_REJECTED',
      'attendance',
      attendanceId,
      `Outside-campus check-in ${approved ? 'approved' : 'rejected'}`
    );
  };

  const addEmployee = (emp: Employee, actorName: string, actorRole: UserRole) => {
    setEmployees((prev) => [emp, ...prev]);
    const isTeaching = emp.category === 'teaching' || emp.category === 'visiting';
    const clQuota = leaveTypes.find((lt) => lt.code === 'CL');
    const slQuota = leaveTypes.find((lt) => lt.code === 'SL');
    const elQuota = leaveTypes.find((lt) => lt.code === 'EL');
    setLeaveBalances((prev) => [
      ...prev,
      {
        id: `lb-${emp.id}-cl`,
        employeeId: emp.id,
        leaveTypeId: 'lt-cl',
        code: 'CL',
        academicYear: '2026-27',
        openingBalance: isTeaching ? (clQuota?.annualQuotaTeaching ?? 12) : (clQuota?.annualQuotaNonTeaching ?? 12),
        accrued: 0,
        used: 0,
        carriedForward: 0,
      },
      {
        id: `lb-${emp.id}-sl`,
        employeeId: emp.id,
        leaveTypeId: 'lt-sl',
        code: 'SL',
        academicYear: '2026-27',
        openingBalance: isTeaching ? (slQuota?.annualQuotaTeaching ?? 10) : (slQuota?.annualQuotaNonTeaching ?? 10),
        accrued: 0,
        used: 0,
        carriedForward: 0,
      },
      {
        id: `lb-${emp.id}-el`,
        employeeId: emp.id,
        leaveTypeId: 'lt-el',
        code: 'EL',
        academicYear: '2026-27',
        openingBalance: isTeaching ? (elQuota?.annualQuotaTeaching ?? 15) : (elQuota?.annualQuotaNonTeaching ?? 30),
        accrued: 0,
        used: 0,
        carriedForward: 0,
      },
    ]);
    appendAudit(actorName, actorRole, 'EMPLOYEE_CREATED', 'employees', emp.id, `Added ${emp.fullName} (${emp.employeeCode})`);
  };

  const updateEmployee = (emp: Employee, actorName: string, actorRole: UserRole) => {
    setEmployees((prev) => prev.map((e) => (e.id === emp.id ? emp : e)));
    appendAudit(actorName, actorRole, 'EMPLOYEE_UPDATED', 'employees', emp.id, `Updated profile/shift/status for ${emp.fullName} (${emp.employeeCode})`);
  };

  const removeEmployee = (employeeId: string, actorName: string, actorRole: UserRole) => {
    const target = employees.find((e) => e.id === employeeId);
    if (!target) return;

    setEmployees((prev) => prev.filter((e) => e.id !== employeeId));
    setDepartments((prev) =>
      prev.map((d) => (d.hodEmployeeId === employeeId ? { ...d, hodEmployeeId: undefined } : d))
    );
    setLeaveBalances((prev) => prev.filter((lb) => lb.employeeId !== employeeId));
    setSalaryStructures((prev) => prev.filter((st) => st.employeeId !== employeeId));
    setTimetable((prev) =>
      prev
        .filter((slot) => slot.employeeId !== employeeId)
        .map((slot) =>
          slot.substituteEmployeeId === employeeId ? { ...slot, substituteEmployeeId: undefined } : slot
        )
    );

    try {
      const credsKey = 'collegehr_staff_credentials_v1';
      const rawCreds = localStorage.getItem(credsKey);
      if (rawCreds) {
        const parsed = JSON.parse(rawCreds) as Record<string, string>;
        const emailKey = target.email.trim().toLowerCase();
        if (emailKey in parsed) {
          delete parsed[emailKey];
          localStorage.setItem(credsKey, JSON.stringify(parsed));
        }
      }
    } catch {
      // Ignore storage error
    }

    if (isSupabaseConfigured && supabase) {
      supabase
        .from('employees')
        .delete()
        .eq('email', target.email.trim().toLowerCase())
        .then(() => undefined, () => undefined);
    }

    appendAudit(
      actorName,
      actorRole,
      'EMPLOYEE_REMOVED',
      'employees',
      employeeId,
      `Removed ${target.fullName} (${target.employeeCode})`
    );
  };

  const bulkImportEmployees = (emps: Employee[], actorName: string, actorRole: UserRole) => {
    setEmployees((prev) => [...emps, ...prev]);
    const newBalances: LeaveBalance[] = emps.flatMap((emp) => {
      const isTeaching = emp.category === 'teaching' || emp.category === 'visiting';
      return [
        { id: `lb-${emp.id}-cl`, employeeId: emp.id, leaveTypeId: 'lt-cl', code: 'CL' as const, academicYear: '2026-27', openingBalance: 12, accrued: 0, used: 0, carriedForward: 0 },
        { id: `lb-${emp.id}-sl`, employeeId: emp.id, leaveTypeId: 'lt-sl', code: 'SL' as const, academicYear: '2026-27', openingBalance: 10, accrued: 0, used: 0, carriedForward: 0 },
        { id: `lb-${emp.id}-el`, employeeId: emp.id, leaveTypeId: 'lt-el', code: 'EL' as const, academicYear: '2026-27', openingBalance: isTeaching ? 15 : 30, accrued: 0, used: 0, carriedForward: 0 },
      ];
    });
    setLeaveBalances((prev) => [...prev, ...newBalances]);
    appendAudit(actorName, actorRole, 'EMPLOYEES_BULK_IMPORTED', 'employees', 'batch', `Imported ${emps.length} staff records via Excel/CSV`);
  };

  const addEmployeeDoc = (employeeId: string, doc: Employee['documents'][number], actorName: string, actorRole: UserRole) => {
    setEmployees((prev) =>
      prev.map((e) => (e.id === employeeId ? { ...e, documents: [doc, ...e.documents] } : e))
    );
    appendAudit(actorName, actorRole, 'DOCUMENT_UPLOADED', 'employee_docs', doc.id, `Uploaded ${doc.name} (${doc.docType})`);
  };

  const removeEmployeeDoc = (employeeId: string, docId: string, actorName: string, actorRole: UserRole) => {
    const emp = employees.find((e) => e.id === employeeId);
    const doc = emp?.documents.find((d) => d.id === docId);
    setEmployees((prev) =>
      prev.map((e) =>
        e.id === employeeId ? { ...e, documents: e.documents.filter((d) => d.id !== docId) } : e
      )
    );
    appendAudit(actorName, actorRole, 'DOCUMENT_REMOVED', 'employee_docs', docId, `Removed ${doc?.name ?? docId}`);
  };

  const addDepartment = (dept: Department, actorName: string, actorRole: UserRole) => {
    setDepartments((prev) => [...prev, dept]);
    appendAudit(actorName, actorRole, 'DEPARTMENT_CREATED', 'departments', dept.id, `Created department ${dept.name}`);
  };

  const removeDepartment = (deptId: string, actorName: string, actorRole: UserRole) => {
    const target = departments.find((d) => d.id === deptId);
    if (!target) return;
    setDepartments((prev) => prev.filter((d) => d.id !== deptId));
    appendAudit(actorName, actorRole, 'DEPARTMENT_REMOVED', 'departments', deptId, `Removed department ${target.name}`);
  };

  const addDesignation = (desig: Designation, actorName: string, actorRole: UserRole) => {
    setDesignations((prev) => [...prev, desig]);
    appendAudit(actorName, actorRole, 'DESIGNATION_CREATED', 'designations', desig.id, `Added designation ${desig.title} (${desig.ugcPayLevel})`);
  };

  const removeDesignation = (desigId: string, actorName: string, actorRole: UserRole) => {
    const target = designations.find((d) => d.id === desigId);
    if (!target) return;
    setDesignations((prev) => prev.filter((d) => d.id !== desigId));
    appendAudit(actorName, actorRole, 'DESIGNATION_REMOVED', 'designations', desigId, `Removed designation ${target.title}`);
  };

  const addShift = (shift: Shift, actorName: string, actorRole: UserRole) => {
    setShifts((prev) => {
      const normalized = shift.isDefault ? prev.map((s) => ({ ...s, isDefault: false })) : prev;
      return [...normalized, shift];
    });
    appendAudit(actorName, actorRole, 'SHIFT_CREATED', 'shifts', shift.id, `Created shift ${shift.name} (${shift.startTime}-${shift.endTime})`);
  };

  const updateShift = (shift: Shift, actorName: string, actorRole: UserRole) => {
    setShifts((prev) =>
      prev.map((s) => {
        if (s.id === shift.id) return shift;
        return shift.isDefault ? { ...s, isDefault: false } : s;
      })
    );
    appendAudit(actorName, actorRole, 'SHIFT_UPDATED', 'shifts', shift.id, `Updated shift ${shift.name}`);
  };

  const removeShift = (shiftId: string, actorName: string, actorRole: UserRole) => {
    const target = shifts.find((s) => s.id === shiftId);
    if (!target || target.isDefault || shifts.length <= 1) return;
    const fallbackShiftId = shifts.find((s) => s.isDefault && s.id !== shiftId)?.id ?? shifts.find((s) => s.id !== shiftId)?.id;
    setShifts((prev) => prev.filter((s) => s.id !== shiftId));
    if (fallbackShiftId) {
      setEmployees((prev) =>
        prev.map((e) => (e.shiftId === shiftId ? { ...e, shiftId: fallbackShiftId } : e))
      );
    }
    appendAudit(actorName, actorRole, 'SHIFT_REMOVED', 'shifts', shiftId, `Removed shift ${target.name}`);
  };

  const updateLeaveType = (lt: LeaveType, actorName: string, actorRole: UserRole) => {
    setLeaveTypes((prev) => prev.map((item) => (item.id === lt.id ? lt : item)));
    appendAudit(actorName, actorRole, 'LEAVE_POLICY_UPDATED', 'leave_types', lt.id, `Updated ${lt.code} policy (Teaching ${lt.annualQuotaTeaching}d, Non-Teaching ${lt.annualQuotaNonTeaching}d)`);
  };

  const submitLeaveRequest = (req: LeaveRequest, actorName: string, actorRole: UserRole) => {
    setLeaveRequests((prev) => [req, ...prev]);
    appendAudit(actorName, actorRole, 'LEAVE_APPLIED', 'leave_requests', req.id, `Applied ${req.totalDays}d ${req.leaveCode}`);
  };

  const reviewLeaveRequest = (params: {
    id: string;
    decision: 'approve' | 'reject';
    remarks: string;
    reviewerRole: UserRole;
    reviewerName: string;
  }) => {
    setLeaveRequests((prev) =>
      prev.map((lr) => {
        if (lr.id !== params.id) return lr;
        if (params.decision === 'reject') {
          return {
            ...lr,
            status: 'rejected',
            hodReviewedBy: params.reviewerRole === 'hod' ? params.reviewerName : lr.hodReviewedBy,
            adminReviewedBy: params.reviewerRole !== 'hod' ? params.reviewerName : lr.adminReviewedBy,
            adminRemarks: params.remarks,
          };
        }
        if (lr.status === 'pending_hod' && params.reviewerRole === 'hod') {
          return {
            ...lr,
            status: 'pending_admin',
            hodReviewedBy: params.reviewerName,
            hodReviewedAt: new Date().toISOString().slice(0, 10),
            hodRemarks: params.remarks,
          };
        }
        // Final approval by Principal / HR Admin
        setLeaveBalances((bPrev) =>
          bPrev.map((b) =>
            b.employeeId === lr.employeeId && b.leaveTypeId === lr.leaveTypeId
              ? { ...b, used: b.used + lr.totalDays }
              : b
          )
        );
        return {
          ...lr,
          status: 'approved',
          adminReviewedBy: params.reviewerName,
          adminReviewedAt: new Date().toISOString().slice(0, 10),
          adminRemarks: params.remarks,
        };
      })
    );
    appendAudit(
      params.reviewerName,
      params.reviewerRole,
      `LEAVE_${params.decision.toUpperCase()}`,
      'leave_requests',
      params.id,
      params.remarks || 'Reviewed leave request'
    );
  };

  const saveSalaryStructure = (st: SalaryStructure, actorName: string, actorRole: UserRole) => {
    setSalaryStructures((prev) => {
      const exists = prev.some((s) => s.employeeId === st.employeeId);
      return exists ? prev.map((s) => (s.employeeId === st.employeeId ? st : s)) : [st, ...prev];
    });
    appendAudit(actorName, actorRole, 'SALARY_STRUCTURE_UPDATED', 'salary_structures', st.employeeId, `Basic Rs ${st.basicPay}`);
  };

  const runMonthlyPayroll = (
    month: number,
    year: number,
    arrearsMap: Record<string, number>,
    actorName: string,
    actorRole: UserRole
  ): PayrollRun => {
    const runId = `pr-${year}-${String(month).padStart(2, '0')}`;
    const generated: Payslip[] = [];
    for (const emp of employees.filter((e) => e.status === 'active')) {
      const st = salaryStructures.find((s) => s.employeeId === emp.id);
      if (!st) continue;
      generated.push(
        generateEmployeePayslip({
          payrollRunId: runId,
          employee: emp,
          structure: st,
          month,
          year,
          attendanceRecords: attendance,
          advances,
          settings,
          arrearsBonus: arrearsMap[emp.id] ?? 0,
        })
      );
    }

    const run: PayrollRun = {
      id: runId,
      month,
      year,
      status: 'draft',
      totalEmployees: generated.length,
      totalGross: generated.reduce((s, p) => s + p.grossEarnings, 0),
      totalDeductions: generated.reduce((s, p) => s + p.totalDeductions, 0),
      totalNet: generated.reduce((s, p) => s + p.netPay, 0),
      createdAt: new Date().toISOString(),
    };

    setPayrollRuns((prev) => {
      const exists = prev.some((r) => r.id === runId);
      return exists ? prev.map((r) => (r.id === runId ? run : r)) : [run, ...prev];
    });
    setPayslips((prev) => [...generated, ...prev.filter((p) => p.payrollRunId !== runId)]);
    appendAudit(actorName, actorRole, 'PAYROLL_GENERATED', 'payroll_runs', runId, `Generated ${generated.length} payslips for ${month}/${year}`);
    return run;
  };

  const updatePayrollStatus = (runId: string, status: PayrollStatus, actorName: string, actorRole: UserRole) => {
    const targetRun = payrollRuns.find((r) => r.id === runId);
    setPayrollRuns((prev) =>
      prev.map((r) =>
        r.id === runId
          ? {
              ...r,
              status,
              lockedAt: status === 'locked' ? new Date().toISOString() : r.lockedAt,
              paidAt: status === 'paid' ? new Date().toISOString() : r.paidAt,
            }
          : r
      )
    );
    if (status === 'paid' && targetRun?.status !== 'paid') {
      const runSlips = payslips.filter((p) => p.payrollRunId === runId && p.loanEmiDeducted > 0);
      if (runSlips.length > 0) {
        setAdvances((prev) =>
          prev.map((adv) => {
            if (adv.status !== 'active') return adv;
            const slip = runSlips.find((s) => s.employeeId === adv.employeeId);
            if (!slip) return adv;
            const nextRem = Math.max(0, adv.remainingBalance - slip.loanEmiDeducted);
            return {
              ...adv,
              remainingBalance: nextRem,
              status: nextRem === 0 ? 'completed' : 'active',
            };
          })
        );
      }
    }
    appendAudit(actorName, actorRole, `PAYROLL_${status.toUpperCase()}`, 'payroll_runs', runId, `Updated payroll status to ${status}`);
  };

  const addAdvance = (adv: AdvanceLoan, actorName: string, actorRole: UserRole) => {
    setAdvances((prev) => [adv, ...prev]);
    appendAudit(actorName, actorRole, 'ADVANCE_SANCTIONED', 'advances', adv.id, `Sanctioned Rs ${adv.principalAmount}`);
  };

  const publishNotice = (notice: Notice, actorName: string, actorRole: UserRole) => {
    setNotices((prev) => [notice, ...prev]);
    appendAudit(actorName, actorRole, 'NOTICE_PUBLISHED', 'notices', notice.id, notice.title);
  };

  const removeNotice = (noticeId: string, actorName: string, actorRole: UserRole) => {
    const target = notices.find((n) => n.id === noticeId);
    if (!target) return;
    setNotices((prev) => prev.filter((n) => n.id !== noticeId));
    appendAudit(actorName, actorRole, 'NOTICE_REMOVED', 'notices', noticeId, `Removed notice: ${target.title}`);
  };

  const markNoticeRead = (noticeId: string, employeeId: string) => {
    setNotices((prev) =>
      prev.map((n) =>
        n.id === noticeId && !n.readBy.includes(employeeId)
          ? { ...n, readBy: [...n.readBy, employeeId] }
          : n
      )
    );
  };

  const createTicket = (ticket: HelpdeskTicket, actorName: string, actorRole: UserRole) => {
    setTickets((prev) => [ticket, ...prev]);
    appendAudit(actorName, actorRole, 'TICKET_CREATED', 'tickets', ticket.id, ticket.subject);
  };

  const updateTicketStatus = (
    ticketId: string,
    status: HelpdeskTicket['status'],
    notes: string,
    actorName: string,
    actorRole: UserRole
  ) => {
    setTickets((prev) =>
      prev.map((t) => (t.id === ticketId ? { ...t, status, resolutionNotes: notes } : t))
    );
    appendAudit(actorName, actorRole, 'TICKET_UPDATED', 'tickets', ticketId, `Status -> ${status}`);
  };

  const removeTicket = (ticketId: string, actorName: string, actorRole: UserRole) => {
    const target = tickets.find((t) => t.id === ticketId);
    if (!target) return;
    setTickets((prev) => prev.filter((t) => t.id !== ticketId));
    appendAudit(actorName, actorRole, 'TICKET_REMOVED', 'tickets', ticketId, `Removed ticket: ${target.subject}`);
  };

  const submitAppraisal = (app: Appraisal, actorName: string, actorRole: UserRole) => {
    setAppraisals((prev) => {
      const exists = prev.some((a) => a.id === app.id);
      return exists ? prev.map((a) => (a.id === app.id ? app : a)) : [app, ...prev];
    });
    appendAudit(actorName, actorRole, 'APPRAISAL_UPDATED', 'appraisals', app.id, `Appraisal status: ${app.status}`);
  };

  const assignSubstitute = (slotId: string, substituteEmployeeId: string, actorName: string, actorRole: UserRole) => {
    setTimetable((prev) =>
      prev.map((t) => (t.id === slotId ? { ...t, substituteEmployeeId } : t))
    );
    appendAudit(actorName, actorRole, 'SUBSTITUTE_ASSIGNED', 'timetable_slots', slotId, `Assigned substitute ${substituteEmployeeId}`);
  };

  const addTimetableSlot = (slot: TimetableSlot, actorName: string, actorRole: UserRole) => {
    setTimetable((prev) => [...prev, slot]);
    appendAudit(
      actorName,
      actorRole,
      'TIMETABLE_SLOT_ADDED',
      'timetable_slots',
      slot.id,
      `${slot.lectureNo ? `Lec ${slot.lectureNo} · ` : ''}${slot.subjectName} (${slot.className})`
    );
  };

  const removeTimetableSlot = (slotId: string, actorName: string, actorRole: UserRole) => {
    const target = timetable.find((s) => s.id === slotId);
    if (!target) return;
    setTimetable((prev) => prev.filter((s) => s.id !== slotId));
    appendAudit(
      actorName,
      actorRole,
      'TIMETABLE_SLOT_REMOVED',
      'timetable_slots',
      slotId,
      `Removed ${target.lectureNo ? `Lec ${target.lectureNo} · ` : ''}${target.subjectName}`
    );
  };

  const addVacancy = (vac: Vacancy, actorName: string, actorRole: UserRole) => {
    setVacancies((prev) => [vac, ...prev]);
    appendAudit(actorName, actorRole, 'VACANCY_POSTED', 'vacancies', vac.id, vac.title);
  };

  const removeVacancy = (vacancyId: string, actorName: string, actorRole: UserRole) => {
    const target = vacancies.find((v) => v.id === vacancyId);
    if (!target) return;
    setVacancies((prev) => prev.filter((v) => v.id !== vacancyId));
    setApplicants((prev) => prev.filter((a) => a.vacancyId !== vacancyId));
    appendAudit(actorName, actorRole, 'VACANCY_REMOVED', 'vacancies', vacancyId, `Removed vacancy: ${target.title}`);
  };

  const addApplicant = (apl: Applicant, actorName: string, actorRole: UserRole) => {
    setApplicants((prev) => [apl, ...prev]);
    appendAudit(actorName, actorRole, 'APPLICANT_ADDED', 'applicants', apl.id, apl.fullName);
  };

  const updateApplicantStage = (id: string, stage: Applicant['stage'], actorName: string, actorRole: UserRole) => {
    setApplicants((prev) => prev.map((a) => (a.id === id ? { ...a, stage } : a)));
    appendAudit(actorName, actorRole, 'APPLICANT_STAGE_CHANGED', 'applicants', id, `Stage -> ${stage}`);
  };

  const removeApplicant = (applicantId: string, actorName: string, actorRole: UserRole) => {
    const target = applicants.find((a) => a.id === applicantId);
    if (!target) return;
    setApplicants((prev) => prev.filter((a) => a.id !== applicantId));
    appendAudit(actorName, actorRole, 'APPLICANT_REMOVED', 'applicants', applicantId, `Removed applicant: ${target.fullName}`);
  };

  const logGuestVisit = (visit: GuestVisit, actorName: string, actorRole: UserRole) => {
    setGuestVisits((prev) => [visit, ...prev]);
    appendAudit(actorName, actorRole, 'GUEST_CHECKED_IN', 'guest_visits', visit.id, visit.visitorName);
  };

  const checkOutGuest = (id: string) => {
    setGuestVisits((prev) =>
      prev.map((g) => (g.id === id ? { ...g, checkOutAt: new Date().toISOString() } : g))
    );
  };

  const removeGuestVisit = (visitId: string, actorName: string, actorRole: UserRole) => {
    const target = guestVisits.find((g) => g.id === visitId);
    if (!target) return;
    setGuestVisits((prev) => prev.filter((g) => g.id !== visitId));
    appendAudit(actorName, actorRole, 'GUEST_VISIT_REMOVED', 'guest_visits', visitId, `Removed guest record: ${target.visitorName}`);
  };

  const addCampusLocation = (campus: CampusLocation, actorName: string, actorRole: UserRole) => {
    setCampuses((prev) => [...prev, campus]);
    appendAudit(actorName, actorRole, 'CAMPUS_GEOFENCE_ADDED', 'campus_locations', campus.id, `${campus.name} (${campus.radiusMeters}m)`);
  };

  const removeCampusLocation = (campusId: string, actorName: string, actorRole: UserRole) => {
    const target = campuses.find((c) => c.id === campusId);
    if (!target) return;
    setCampuses((prev) => prev.filter((c) => c.id !== campusId));
    appendAudit(actorName, actorRole, 'CAMPUS_GEOFENCE_REMOVED', 'campus_locations', campusId, `Removed geo-fence: ${target.name}`);
  };

  const updateSettings = (next: CollegeSettings, actorName: string, actorRole: UserRole) => {
    setSettings(next);
    appendAudit(actorName, actorRole, 'SETTINGS_UPDATED', 'settings', '1', 'Updated statutory payroll & attendance rules');
  };

  const initializeInstitution = (params: {
    collegeName: string;
    collegeAddress: string;
    adminEmployee: Employee;
    campus?: CampusLocation;
  }) => {
    setSettings((prev) => ({
      ...prev,
      collegeName: params.collegeName.trim() || prev.collegeName,
      collegeAddress: params.collegeAddress.trim(),
    }));
    if (params.campus) {
      setCampuses([params.campus]);
    }
    addEmployee(params.adminEmployee, params.adminEmployee.fullName, 'super_admin');
  };

  const exportFullBackupJson = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      settings,
      departments,
      employees,
      attendance,
      leaveRequests,
      payrollRuns,
      payslips,
      auditLogs,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `CollegeHR_Backup_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <HRStoreContext.Provider
      value={{
        settings,
        campuses,
        shifts,
        departments,
        designations,
        employees,
        attendance,
        corrections,
        leaveTypes,
        leaveBalances,
        leaveRequests,
        holidays,
        salaryStructures,
        payrollRuns,
        payslips,
        advances,
        notices,
        tickets,
        appraisals,
        vacancies,
        applicants,
        timetable,
        guestVisits,
        auditLogs,
        realtimeConnected,
        recordAttendance,
        correctAttendance,
        reviewOutsideRequest,
        addEmployee,
        updateEmployee,
        removeEmployee,
        bulkImportEmployees,
        addEmployeeDoc,
        removeEmployeeDoc,
        addDepartment,
        removeDepartment,
        addDesignation,
        removeDesignation,
        addShift,
        updateShift,
        removeShift,
        updateLeaveType,
        submitLeaveRequest,
        reviewLeaveRequest,
        saveSalaryStructure,
        runMonthlyPayroll,
        updatePayrollStatus,
        addAdvance,
        publishNotice,
        removeNotice,
        markNoticeRead,
        createTicket,
        updateTicketStatus,
        removeTicket,
        submitAppraisal,
        assignSubstitute,
        addTimetableSlot,
        removeTimetableSlot,
        addApplicant,
        updateApplicantStage,
        removeApplicant,
        addVacancy,
        removeVacancy,
        logGuestVisit,
        checkOutGuest,
        removeGuestVisit,
        addCampusLocation,
        removeCampusLocation,
        updateSettings,
        initializeInstitution,
        exportFullBackupJson,
      }}
    >
      {children}
    </HRStoreContext.Provider>
  );
};

export function useHRStore() {
  const ctx = useContext(HRStoreContext);
  if (!ctx) throw new Error('useHRStore must be used inside HRStoreProvider');
  return ctx;
}
