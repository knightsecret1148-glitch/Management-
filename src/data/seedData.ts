import {
  AdvanceLoan,
  Appraisal,
  Applicant,
  AttendanceRecord,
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
  Payslip,
  SalaryStructure,
  Shift,
  TimetableSlot,
  Vacancy,
} from '../types/hr';

export const COLLEGE_LOGO_URL = '/assets/aistudio/WhatsApp_Image_2026-12-11_at_10.27.58_a1e2d9e9.jpeg';

export const INITIAL_SETTINGS: CollegeSettings = {
  collegeName: 'Senior College of Arts, Science & Commerce',
  collegeAddress: '',
  affiliationUniversity: '',
  pfEmployeeRate: 12,
  pfEmployerRate: 12,
  pfWageCeiling: 15000,
  esiEmployeeRate: 0.75,
  esiEmployerRate: 3.25,
  esiWageCeiling: 21000,
  ptState: 'Maharashtra',
  maxGpsAccuracyM: 100,
  lateGraceMinutes: 15,
  backupCronSchedule: '0 2 * * 0',
  emailAlertsEnabled: true,
  pushAlertsEnabled: true,
};

export const INITIAL_CAMPUSES: CampusLocation[] = [];

export const INITIAL_SHIFTS: Shift[] = [
  {
    id: 'shift-gen',
    name: 'General College Shift (09:00 - 17:00)',
    startTime: '09:00',
    endTime: '17:00',
    graceMinutes: 15,
    halfDayMinutes: 240,
    weeklyOffDays: [0],
    isDefault: true,
  },
];

export const INITIAL_DEPARTMENTS: Department[] = [
  { id: 'dept-admin', code: 'ADMIN', name: 'Principal Office & Administration', stream: 'Administration' },
  { id: 'dept-arts', code: 'ARTS', name: 'Arts & Humanities', stream: 'Arts' },
  { id: 'dept-sci', code: 'SCI', name: 'Science & Research', stream: 'Science' },
  { id: 'dept-com', code: 'COM', name: 'Commerce & Management', stream: 'Commerce' },
];

export const INITIAL_DESIGNATIONS: Designation[] = [
  { id: 'des-prin', title: 'Principal', category: 'teaching', ugcPayLevel: 'Academic Level 14' },
  { id: 'des-hod', title: 'Professor & HOD', category: 'teaching', ugcPayLevel: 'Academic Level 14' },
  { id: 'des-assoc', title: 'Associate Professor', category: 'teaching', ugcPayLevel: 'Academic Level 13A' },
  { id: 'des-asst', title: 'Assistant Professor', category: 'teaching', ugcPayLevel: 'Academic Level 10' },
  { id: 'des-reg', title: 'Registrar / Office Superintendent', category: 'non_teaching', ugcPayLevel: 'Pay Level S-15' },
  { id: 'des-acc', title: 'Senior Accounts Clerk', category: 'non_teaching', ugcPayLevel: 'Pay Level S-10' },
  { id: 'des-lab', title: 'Laboratory Assistant', category: 'non_teaching', ugcPayLevel: 'Pay Level S-8' },
];

export const INITIAL_EMPLOYEES: Employee[] = [];
export const INITIAL_ATTENDANCE: AttendanceRecord[] = [];

export const INITIAL_LEAVE_TYPES: LeaveType[] = [
  { id: 'lt-cl', code: 'CL', name: 'Casual Leave', annualQuotaTeaching: 12, annualQuotaNonTeaching: 12, carryForwardAllowed: false, maxCarryForward: 0, allowHalfDay: true, requiresDocument: false, isPaid: true },
  { id: 'lt-sl', code: 'SL', name: 'Sick / Medical Leave', annualQuotaTeaching: 10, annualQuotaNonTeaching: 12, carryForwardAllowed: true, maxCarryForward: 30, allowHalfDay: true, requiresDocument: true, isPaid: true },
  { id: 'lt-el', code: 'EL', name: 'Earned / Privilege Leave', annualQuotaTeaching: 15, annualQuotaNonTeaching: 30, carryForwardAllowed: true, maxCarryForward: 180, allowHalfDay: false, requiresDocument: false, isPaid: true },
  { id: 'lt-dl', code: 'DL', name: 'Duty Leave (Exam / University)', annualQuotaTeaching: 15, annualQuotaNonTeaching: 10, carryForwardAllowed: false, maxCarryForward: 0, allowHalfDay: true, requiresDocument: true, isPaid: true },
  { id: 'lt-ml', code: 'ML', name: 'Maternity Leave', annualQuotaTeaching: 180, annualQuotaNonTeaching: 180, carryForwardAllowed: false, maxCarryForward: 0, allowHalfDay: false, requiresDocument: true, isPaid: true },
  { id: 'lt-pl', code: 'PL', name: 'Paternity Leave', annualQuotaTeaching: 15, annualQuotaNonTeaching: 15, carryForwardAllowed: false, maxCarryForward: 0, allowHalfDay: false, requiresDocument: true, isPaid: true },
  { id: 'lt-co', code: 'CO', name: 'Compensatory Off', annualQuotaTeaching: 10, annualQuotaNonTeaching: 12, carryForwardAllowed: false, maxCarryForward: 0, allowHalfDay: true, requiresDocument: false, isPaid: true },
  { id: 'lt-lop', code: 'LOP', name: 'Loss of Pay', annualQuotaTeaching: 0, annualQuotaNonTeaching: 0, carryForwardAllowed: false, maxCarryForward: 0, allowHalfDay: true, requiresDocument: false, isPaid: false },
];

export const INITIAL_LEAVE_BALANCES: LeaveBalance[] = [];
export const INITIAL_LEAVE_REQUESTS: LeaveRequest[] = [];

export const INITIAL_HOLIDAYS: Holiday[] = [
  { id: 'hol-1', date: '2026-01-26', name: 'Republic Day', type: 'national' },
  { id: 'hol-2', date: '2026-02-19', name: 'Chhatrapati Shivaji Maharaj Jayanti', type: 'state_maharashtra' },
  { id: 'hol-3', date: '2026-03-19', name: 'Gudi Padwa', type: 'state_maharashtra' },
  { id: 'hol-4', date: '2026-04-14', name: 'Dr. B.R. Ambedkar Jayanti', type: 'national' },
  { id: 'hol-5', date: '2026-05-01', name: 'Maharashtra Day', type: 'state_maharashtra' },
  { id: 'hol-6', date: '2026-08-15', name: 'Independence Day', type: 'national' },
  { id: 'hol-7', date: '2026-09-14', name: 'Ganesh Chaturthi', type: 'state_maharashtra' },
  { id: 'hol-8', date: '2026-10-02', name: 'Mahatma Gandhi Jayanti', type: 'national' },
  { id: 'hol-9', date: '2026-11-08', name: 'Diwali (Laxmi Pujan)', type: 'state_maharashtra' },
  { id: 'hol-10', date: '2026-12-25', name: 'Christmas Day', type: 'national' },
];

export const INITIAL_SALARY_STRUCTURES: SalaryStructure[] = [];
export const INITIAL_ADVANCES: AdvanceLoan[] = [];
export const INITIAL_PAYROLL_RUNS: PayrollRun[] = [];
export const INITIAL_PAYSLIPS: Payslip[] = [];
export const INITIAL_NOTICES: Notice[] = [];
export const INITIAL_TICKETS: HelpdeskTicket[] = [];
export const INITIAL_APPRAISALS: Appraisal[] = [];
export const INITIAL_VACANCIES: Vacancy[] = [];
export const INITIAL_APPLICANTS: Applicant[] = [];
export const INITIAL_TIMETABLE: TimetableSlot[] = [];
export const INITIAL_GUEST_VISITS: GuestVisit[] = [];
export const INITIAL_AUDIT_LOGS: AuditLog[] = [];
