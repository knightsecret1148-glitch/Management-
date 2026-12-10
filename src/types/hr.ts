export type UserRole =
  | 'super_admin'
  | 'hr_admin'
  | 'hod'
  | 'teaching_staff'
  | 'non_teaching_staff';

export type StaffCategory = 'teaching' | 'non_teaching' | 'visiting' | 'contractual';
export type EmployeeStatus = 'active' | 'probation' | 'on_leave' | 'notice_period' | 'resigned' | 'retired';
export type AttendanceStatus = 'present' | 'late' | 'half_day' | 'absent' | 'on_leave' | 'holiday' | 'weekly_off';
export type ApprovalStatus = 'pending_hod' | 'pending_admin' | 'approved' | 'rejected' | 'cancelled';
export type LeaveCode = 'CL' | 'SL' | 'EL' | 'ML' | 'PL' | 'DL' | 'CO' | 'LOP';
export type PayrollStatus = 'draft' | 'reviewed' | 'approved' | 'locked' | 'paid';
export type TicketStatus = 'open' | 'in_progress' | 'resolved' | 'closed';
export type LanguageCode = 'en' | 'hi' | 'mr';

export interface UserProfile {
  id: string;
  email: string;
  phone?: string;
  fullName: string;
  role: UserRole;
  avatarUrl?: string;
  preferredLanguage: LanguageCode;
  employeeId?: string;
  departmentId?: string;
}

export interface Department {
  id: string;
  code: string;
  name: string;
  stream: 'Arts' | 'Science' | 'Commerce' | 'Administration';
  hodEmployeeId?: string;
}

export interface Designation {
  id: string;
  title: string;
  category: StaffCategory;
  ugcPayLevel: string;
}

export interface CampusLocation {
  id: string;
  name: string;
  address: string;
  latitude: number;
  longitude: number;
  radiusMeters: number;
  allowOutsideRequest: boolean;
  isActive: boolean;
}

export interface Shift {
  id: string;
  name: string;
  startTime: string; // HH:MM
  endTime: string;
  graceMinutes: number;
  halfDayMinutes: number;
  weeklyOffDays: number[];
  isDefault: boolean;
}

export interface EmployeeDocument {
  id: string;
  name: string;
  docType: 'Appointment Letter' | 'Degree Certificate' | 'ID Proof' | 'NET/SET/PhD' | 'Other';
  uploadedAt: string;
  sizeKb: number;
  storagePath: string;
  dataUrl?: string;
}

export interface Employee {
  id: string;
  profileId?: string;
  employeeCode: string;
  fullName: string;
  photoUrl?: string;
  gender: 'Male' | 'Female' | 'Other';
  dob: string;
  phone: string;
  email: string;
  address: string;
  aadhaarMasked: string;
  panNumber: string;
  bankAccountNumber: string;
  bankIfsc: string;
  bankName: string;
  uanNumber?: string;
  esiNumber?: string;
  qualification: string;
  designationId: string;
  departmentId: string;
  shiftId: string;
  category: StaffCategory;
  joiningDate: string;
  ugcPayScale: string;
  reportingManagerId?: string;
  status: EmployeeStatus;
  role: UserRole;
  documents: EmployeeDocument[];
}

export interface AttendanceRecord {
  id: string;
  employeeId: string;
  attendanceDate: string; // YYYY-MM-DD
  shiftId: string;
  campusId?: string;
  checkInAt?: string;
  checkOutAt?: string;
  checkInLat?: number;
  checkInLng?: number;
  checkInAccuracy?: number;
  checkOutLat?: number;
  checkOutLng?: number;
  distanceFromCampusM?: number;
  withinGeofence: boolean;
  outsideRequestStatus?: ApprovalStatus;
  outsideReason?: string;
  checkInSelfieUrl?: string;
  checkOutSelfieUrl?: string;
  faceMatchScore?: number;
  isSuspicious: boolean;
  antiSpoofFlags: string[];
  deviceInfo: {
    userAgent?: string;
    platform?: string;
    screen?: string;
  };
  ipAddress?: string;
  status: AttendanceStatus;
  lateMinutes: number;
  overtimeMinutes: number;
  workingMinutes: number;
  syncedFromOffline?: boolean;
  correctionReason?: string;
}

export interface AttendanceCorrection {
  id: string;
  attendanceId: string;
  employeeId: string;
  correctedByName: string;
  previousStatus: AttendanceStatus;
  newStatus: AttendanceStatus;
  reason: string;
  createdAt: string;
}

export interface LeaveType {
  id: string;
  code: LeaveCode;
  name: string;
  annualQuotaTeaching: number;
  annualQuotaNonTeaching: number;
  carryForwardAllowed: boolean;
  maxCarryForward: number;
  allowHalfDay: boolean;
  requiresDocument: boolean;
  isPaid: boolean;
}

export interface LeaveBalance {
  id: string;
  employeeId: string;
  leaveTypeId: string;
  code: LeaveCode;
  academicYear: string;
  openingBalance: number;
  accrued: number;
  used: number;
  carriedForward: number;
}

export interface LeaveRequest {
  id: string;
  employeeId: string;
  leaveTypeId: string;
  leaveCode: LeaveCode;
  startDate: string;
  endDate: string;
  isHalfDay: boolean;
  halfDaySession?: 'forenoon' | 'afternoon';
  totalDays: number;
  reason: string;
  substituteEmployeeId?: string;
  status: ApprovalStatus;
  hodReviewedBy?: string;
  hodReviewedAt?: string;
  hodRemarks?: string;
  adminReviewedBy?: string;
  adminReviewedAt?: string;
  adminRemarks?: string;
  createdAt: string;
}

export interface Holiday {
  id: string;
  date: string;
  name: string;
  type: 'national' | 'state_maharashtra' | 'university' | 'institutional';
}

export interface CustomPayItem {
  name: string;
  amount: number;
}

export interface SalaryStructure {
  id: string;
  employeeId: string;
  effectiveFrom: string;
  basicPay: number;
  daAmount: number;
  hraAmount: number;
  ccaAmount: number;
  specialAllowance: number;
  conveyanceAllowance: number;
  medicalAllowance: number;
  customEarnings: CustomPayItem[];
  customDeductions: CustomPayItem[];
  pfApplicable: boolean;
  esiApplicable: boolean;
  ptApplicable: boolean;
  tdsMonthlyOverride?: number;
  taxRegime: 'new' | 'old';
}

export interface Payslip {
  id: string;
  payrollRunId: string;
  employeeId: string;
  month: number;
  year: number;
  totalDays: number;
  paidDays: number;
  lopDays: number;
  lateMarks: number;
  overtimeHours: number;
  earningsBreakdown: Record<string, number>;
  deductionsBreakdown: Record<string, number>;
  grossEarnings: number;
  pfEmployee: number;
  pfEmployer: number;
  esiEmployee: number;
  esiEmployer: number;
  professionalTax: number;
  tdsDeducted: number;
  loanEmiDeducted: number;
  arrearsBonus: number;
  totalDeductions: number;
  netPay: number;
}

export interface PayrollRun {
  id: string;
  month: number;
  year: number;
  status: PayrollStatus;
  totalEmployees: number;
  totalGross: number;
  totalDeductions: number;
  totalNet: number;
  createdAt: string;
  lockedAt?: string;
  paidAt?: string;
}

export interface AdvanceLoan {
  id: string;
  employeeId: string;
  advanceType: 'salary_advance' | 'festival_advance' | 'loan';
  principalAmount: number;
  emiAmount: number;
  remainingBalance: number;
  startMonth: string;
  status: 'active' | 'completed' | 'paused';
}

export interface Notice {
  id: string;
  title: string;
  body: string;
  priority: 'normal' | 'important' | 'urgent';
  targetDepartmentId?: string;
  publishedBy: string;
  readBy: string[];
  createdAt: string;
}

export interface HelpdeskTicket {
  id: string;
  employeeId: string;
  category: 'Payroll' | 'Attendance' | 'Leave' | 'IT & Portal' | 'Grievance' | 'Documents';
  subject: string;
  description: string;
  priority: 'low' | 'medium' | 'high';
  status: TicketStatus;
  resolutionNotes?: string;
  createdAt: string;
}

export interface Appraisal {
  id: string;
  employeeId: string;
  academicYear: string;
  teachingHoursScore: number;
  researchPublicationsScore: number;
  institutionalDutiesScore: number;
  selfAppraisalSummary: string;
  hodReviewNotes?: string;
  hodScore?: number;
  finalRating?: string;
  status: 'draft' | 'self_submitted' | 'hod_reviewed' | 'principal_approved';
}

export interface Vacancy {
  id: string;
  title: string;
  departmentId: string;
  category: StaffCategory;
  positionsCount: number;
  qualificationRequired: string;
  payScale: string;
  closingDate: string;
  status: 'open' | 'shortlisting' | 'closed';
}

export interface Applicant {
  id: string;
  vacancyId: string;
  fullName: string;
  email: string;
  phone: string;
  qualification: string;
  experienceYears: number;
  stage: 'applied' | 'shortlisted' | 'interview_scheduled' | 'selected' | 'rejected';
  interviewAt?: string;
  panelNotes?: string;
}

export interface TimetableSlot {
  id: string;
  employeeId: string;
  departmentId: string;
  lectureNo?: string;
  dayOfWeek: number; // 1=Mon .. 6=Sat
  startTime: string;
  endTime: string;
  subjectName: string;
  className: string;
  roomNo: string;
  substituteEmployeeId?: string;
}

export interface GuestVisit {
  id: string;
  visitorName: string;
  phone: string;
  purpose: string;
  departmentId: string;
  hostEmployeeId: string;
  isVisitingFaculty: boolean;
  lectureTopic?: string;
  honorariumAmount: number;
  checkInAt: string;
  checkOutAt?: string;
}

export interface AuditLog {
  id: string;
  actorName: string;
  actorRole: UserRole;
  action: string;
  entityType: string;
  entityId: string;
  details: string;
  createdAt: string;
}

export interface CollegeSettings {
  collegeName: string;
  collegeAddress: string;
  affiliationUniversity: string;
  pfEmployeeRate: number;
  pfEmployerRate: number;
  pfWageCeiling: number;
  esiEmployeeRate: number;
  esiEmployerRate: number;
  esiWageCeiling: number;
  ptState: string;
  maxGpsAccuracyM: number;
  lateGraceMinutes: number;
  backupCronSchedule: string;
  emailAlertsEnabled: boolean;
  pushAlertsEnabled: boolean;
}
