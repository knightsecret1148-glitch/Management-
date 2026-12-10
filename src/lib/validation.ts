import { z } from 'zod';

export const checkInSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  accuracy: z.number().nonnegative(),
  outsideReason: z.string().max(300).optional(),
});

export const employeeSchema = z.object({
  employeeCode: z.string().min(3, 'Employee code is required'),
  fullName: z.string().min(2, 'Full name is required'),
  email: z.string().email('Valid institutional email is required'),
  phone: z.string().regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit Indian mobile number'),
  gender: z.enum(['Male', 'Female', 'Other']),
  dob: z.string().min(4, 'DOB is required'),
  panNumber: z.string().regex(/^[A-Z]{5}[0-9]{4}[A-Z]{1}$/, 'PAN format must be ABCDE1234F').or(z.literal('')),
  bankIfsc: z.string().regex(/^[A-Z]{4}0[A-Z0-9]{6}$/, 'IFSC format must be e.g. SBIN0001234').or(z.literal('')),
  qualification: z.string(),
  departmentId: z.string().min(1, 'Department is required'),
  designationId: z.string().min(1, 'Designation is required'),
  shiftId: z.string().min(1, 'Shift is required'),
  category: z.enum(['teaching', 'non_teaching', 'visiting', 'contractual']),
  joiningDate: z.string().min(4, 'Joining date is required'),
  ugcPayScale: z.string().min(2, 'Pay scale is required'),
});

export const leaveRequestSchema = z.object({
  leaveTypeId: z.string().min(1, 'Select leave type'),
  startDate: z.string().min(4, 'Start date required'),
  endDate: z.string().min(4, 'End date required'),
  isHalfDay: z.boolean(),
  halfDaySession: z.enum(['forenoon', 'afternoon']).optional(),
  reason: z.string().min(5, 'Provide a brief reason (minimum 5 characters)'),
});

export const ticketSchema = z.object({
  category: z.enum(['Payroll', 'Attendance', 'Leave', 'IT & Portal', 'Grievance', 'Documents']),
  subject: z.string().min(4, 'Subject is required'),
  description: z.string().min(10, 'Please describe the issue in detail'),
  priority: z.enum(['low', 'medium', 'high']),
});

export const noticeSchema = z.object({
  title: z.string().min(4, 'Notice title is required'),
  body: z.string().min(10, 'Notice content is required'),
  priority: z.enum(['normal', 'important', 'urgent']),
  targetDepartmentId: z.string().optional(),
});

export const campusSchema = z.object({
  name: z.string().min(3, 'Campus name required'),
  address: z.string().min(4, 'Address required'),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  radiusMeters: z.number().min(25).max(5000),
  allowOutsideRequest: z.boolean(),
});
