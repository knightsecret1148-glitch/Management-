-- ============================================================================
-- CollegeHR Pro — Complete Supabase PostgreSQL Schema, RLS, Functions & Seed
-- Target: Senior College (Arts, Science & Commerce), India
-- ============================================================================

-- 0. EXTENSIONS
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. ENUMS
DO $$ BEGIN
  CREATE TYPE user_role AS ENUM ('super_admin', 'hr_admin', 'hod', 'teaching_staff', 'non_teaching_staff');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE staff_category AS ENUM ('teaching', 'non_teaching', 'visiting', 'contractual');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE employee_status AS ENUM ('active', 'probation', 'on_leave', 'notice_period', 'resigned', 'retired');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE attendance_status AS ENUM ('present', 'late', 'half_day', 'absent', 'on_leave', 'holiday', 'weekly_off');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE approval_status AS ENUM ('pending_hod', 'pending_admin', 'approved', 'rejected', 'cancelled');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE leave_code AS ENUM ('CL', 'SL', 'EL', 'ML', 'PL', 'DL', 'CO', 'LOP');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE payroll_status AS ENUM ('draft', 'reviewed', 'approved', 'locked', 'paid');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE ticket_status AS ENUM ('open', 'in_progress', 'resolved', 'closed');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 2. HELPER FUNCTIONS FOR RLS & TIMESTAMPS
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS user_role AS $$
  SELECT role FROM public.profiles WHERE id = auth.uid();
$$ LANGUAGE sql STABLE SECURITY DEFINER;

CREATE OR REPLACE FUNCTION public.current_user_department_id()
RETURNS UUID AS $$
  SELECT e.department_id
  FROM public.employees e
  WHERE e.profile_id = auth.uid()
  LIMIT 1;
$$ LANGUAGE sql STABLE SECURITY DEFINER;

CREATE OR REPLACE FUNCTION public.current_employee_id()
RETURNS UUID AS $$
  SELECT e.id
  FROM public.employees e
  WHERE e.profile_id = auth.uid()
  LIMIT 1;
$$ LANGUAGE sql STABLE SECURITY DEFINER;

CREATE OR REPLACE FUNCTION public.is_admin_or_hr()
RETURNS BOOLEAN AS $$
  SELECT COALESCE(public.current_user_role() IN ('super_admin', 'hr_admin'), FALSE);
$$ LANGUAGE sql STABLE SECURITY DEFINER;

-- Haversine distance in meters between two GPS coordinates
CREATE OR REPLACE FUNCTION public.haversine_meters(
  lat1 DOUBLE PRECISION, lon1 DOUBLE PRECISION,
  lat2 DOUBLE PRECISION, lon2 DOUBLE PRECISION
) RETURNS DOUBLE PRECISION AS $$
DECLARE
  r DOUBLE PRECISION := 6371000; -- Earth radius in meters
  dlat DOUBLE PRECISION := RADIANS(lat2 - lat1);
  dlon DOUBLE PRECISION := RADIANS(lon2 - lon1);
  a DOUBLE PRECISION;
BEGIN
  a := SIN(dlat / 2)^2 + COS(RADIANS(lat1)) * COS(RADIANS(lat2)) * SIN(dlon / 2)^2;
  RETURN 2 * r * ASIN(SQRT(a));
END;
$$ LANGUAGE plpgsql IMMUTABLE;

-- 3. CORE TABLES

-- 3.1 Profiles (1:1 with auth.users)
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT UNIQUE,
  phone TEXT UNIQUE,
  full_name TEXT NOT NULL,
  role user_role NOT NULL DEFAULT 'teaching_staff',
  avatar_url TEXT,
  preferred_language TEXT NOT NULL DEFAULT 'en' CHECK (preferred_language IN ('en', 'hi', 'mr')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3.2 Departments
CREATE TABLE IF NOT EXISTS public.departments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL UNIQUE,
  stream TEXT NOT NULL CHECK (stream IN ('Arts', 'Science', 'Commerce', 'Administration')),
  hod_employee_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3.3 Designations
CREATE TABLE IF NOT EXISTS public.designations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL UNIQUE,
  category staff_category NOT NULL,
  ugc_pay_level TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3.4 Campus Locations (Geo-fences)
CREATE TABLE IF NOT EXISTS public.campus_locations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  address TEXT,
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  radius_meters INTEGER NOT NULL DEFAULT 150 CHECK (radius_meters BETWEEN 25 AND 5000),
  allow_outside_request BOOLEAN NOT NULL DEFAULT TRUE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3.5 Shifts
CREATE TABLE IF NOT EXISTS public.shifts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  grace_minutes INTEGER NOT NULL DEFAULT 15,
  half_day_minutes INTEGER NOT NULL DEFAULT 240,
  weekly_off_days INTEGER[] NOT NULL DEFAULT ARRAY[0], -- 0 = Sunday
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3.6 Employees
CREATE TABLE IF NOT EXISTS public.employees (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID UNIQUE REFERENCES public.profiles(id) ON DELETE SET NULL,
  employee_code TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  photo_url TEXT,
  gender TEXT CHECK (gender IN ('Male', 'Female', 'Other')),
  dob DATE,
  phone TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  address TEXT,
  aadhaar_encrypted TEXT,
  aadhaar_masked TEXT, -- XXXX-XXXX-1234
  pan_number TEXT,
  bank_account_number TEXT,
  bank_ifsc TEXT,
  bank_name TEXT,
  uan_number TEXT,
  esi_number TEXT,
  qualification TEXT,
  designation_id UUID REFERENCES public.designations(id) ON DELETE SET NULL,
  department_id UUID REFERENCES public.departments(id) ON DELETE SET NULL,
  shift_id UUID REFERENCES public.shifts(id) ON DELETE SET NULL,
  category staff_category NOT NULL DEFAULT 'teaching',
  joining_date DATE NOT NULL,
  ugc_pay_scale TEXT,
  reporting_manager_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
  status employee_status NOT NULL DEFAULT 'active',
  documents JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.departments
  ADD CONSTRAINT fk_departments_hod
  FOREIGN KEY (hod_employee_id) REFERENCES public.employees(id) ON DELETE SET NULL;

-- 3.7 Attendance
CREATE TABLE IF NOT EXISTS public.attendance (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  attendance_date DATE NOT NULL DEFAULT (NOW() AT TIME ZONE 'Asia/Kolkata')::DATE,
  shift_id UUID REFERENCES public.shifts(id),
  campus_id UUID REFERENCES public.campus_locations(id),
  check_in_at TIMESTAMPTZ,
  check_out_at TIMESTAMPTZ,
  check_in_lat DOUBLE PRECISION,
  check_in_lng DOUBLE PRECISION,
  check_in_accuracy DOUBLE PRECISION,
  check_out_lat DOUBLE PRECISION,
  check_out_lng DOUBLE PRECISION,
  distance_from_campus_m DOUBLE PRECISION,
  within_geofence BOOLEAN NOT NULL DEFAULT TRUE,
  outside_request_status approval_status,
  outside_reason TEXT,
  check_in_selfie_path TEXT,
  check_out_selfie_path TEXT,
  face_match_score NUMERIC(5,2),
  is_suspicious BOOLEAN NOT NULL DEFAULT FALSE,
  anti_spoof_flags TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  device_info JSONB NOT NULL DEFAULT '{}'::jsonb,
  ip_address INET,
  status attendance_status NOT NULL DEFAULT 'present',
  late_minutes INTEGER NOT NULL DEFAULT 0,
  overtime_minutes INTEGER NOT NULL DEFAULT 0,
  working_minutes INTEGER NOT NULL DEFAULT 0,
  synced_from_offline BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (employee_id, attendance_date)
);

-- 3.8 Attendance Corrections (Audit trail)
CREATE TABLE IF NOT EXISTS public.attendance_corrections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  attendance_id UUID NOT NULL REFERENCES public.attendance(id) ON DELETE CASCADE,
  employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  corrected_by UUID NOT NULL REFERENCES public.profiles(id),
  previous_status attendance_status,
  new_status attendance_status NOT NULL,
  previous_check_in TIMESTAMPTZ,
  new_check_in TIMESTAMPTZ,
  previous_check_out TIMESTAMPTZ,
  new_check_out TIMESTAMPTZ,
  reason TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3.9 Leave Types
CREATE TABLE IF NOT EXISTS public.leave_types (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code leave_code NOT NULL UNIQUE,
  name TEXT NOT NULL,
  annual_quota_teaching NUMERIC(5,1) NOT NULL DEFAULT 12,
  annual_quota_non_teaching NUMERIC(5,1) NOT NULL DEFAULT 12,
  carry_forward_allowed BOOLEAN NOT NULL DEFAULT FALSE,
  max_carry_forward NUMERIC(5,1) NOT NULL DEFAULT 0,
  allow_half_day BOOLEAN NOT NULL DEFAULT TRUE,
  requires_document BOOLEAN NOT NULL DEFAULT FALSE,
  is_paid BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3.10 Leave Balances
CREATE TABLE IF NOT EXISTS public.leave_balances (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  leave_type_id UUID NOT NULL REFERENCES public.leave_types(id) ON DELETE CASCADE,
  academic_year TEXT NOT NULL, -- e.g. '2026-27'
  opening_balance NUMERIC(5,1) NOT NULL DEFAULT 0,
  accrued NUMERIC(5,1) NOT NULL DEFAULT 0,
  used NUMERIC(5,1) NOT NULL DEFAULT 0,
  carried_forward NUMERIC(5,1) NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (employee_id, leave_type_id, academic_year)
);

-- 3.11 Leave Requests
CREATE TABLE IF NOT EXISTS public.leave_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  leave_type_id UUID NOT NULL REFERENCES public.leave_types(id),
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  is_half_day BOOLEAN NOT NULL DEFAULT FALSE,
  half_day_session TEXT CHECK (half_day_session IN ('forenoon', 'afternoon')),
  total_days NUMERIC(4,1) NOT NULL CHECK (total_days > 0),
  reason TEXT NOT NULL,
  attachment_path TEXT,
  substitute_employee_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
  status approval_status NOT NULL DEFAULT 'pending_hod',
  hod_reviewed_by UUID REFERENCES public.profiles(id),
  hod_reviewed_at TIMESTAMPTZ,
  hod_remarks TEXT,
  admin_reviewed_by UUID REFERENCES public.profiles(id),
  admin_reviewed_at TIMESTAMPTZ,
  admin_remarks TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3.12 Holidays
CREATE TABLE IF NOT EXISTS public.holidays (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  holiday_date DATE NOT NULL UNIQUE,
  name TEXT NOT NULL,
  holiday_type TEXT NOT NULL CHECK (holiday_type IN ('national', 'state_maharashtra', 'university', 'institutional')),
  is_optional BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3.13 Salary Structures
CREATE TABLE IF NOT EXISTS public.salary_structures (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id UUID NOT NULL UNIQUE REFERENCES public.employees(id) ON DELETE CASCADE,
  effective_from DATE NOT NULL DEFAULT CURRENT_DATE,
  basic_pay NUMERIC(12,2) NOT NULL DEFAULT 0,
  da_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  hra_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  cca_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  special_allowance NUMERIC(12,2) NOT NULL DEFAULT 0,
  conveyance_allowance NUMERIC(12,2) NOT NULL DEFAULT 0,
  medical_allowance NUMERIC(12,2) NOT NULL DEFAULT 0,
  custom_earnings JSONB NOT NULL DEFAULT '[]'::jsonb,   -- [{name, amount}]
  custom_deductions JSONB NOT NULL DEFAULT '[]'::jsonb, -- [{name, amount}]
  pf_applicable BOOLEAN NOT NULL DEFAULT TRUE,
  esi_applicable BOOLEAN NOT NULL DEFAULT FALSE,
  pt_applicable BOOLEAN NOT NULL DEFAULT TRUE,
  tds_monthly_override NUMERIC(12,2),
  tax_regime TEXT NOT NULL DEFAULT 'new' CHECK (tax_regime IN ('new', 'old')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3.14 Payroll Runs
CREATE TABLE IF NOT EXISTS public.payroll_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  month INTEGER NOT NULL CHECK (month BETWEEN 1 AND 12),
  year INTEGER NOT NULL CHECK (year BETWEEN 2020 AND 2100),
  status payroll_status NOT NULL DEFAULT 'draft',
  total_employees INTEGER NOT NULL DEFAULT 0,
  total_gross NUMERIC(14,2) NOT NULL DEFAULT 0,
  total_deductions NUMERIC(14,2) NOT NULL DEFAULT 0,
  total_net NUMERIC(14,2) NOT NULL DEFAULT 0,
  generated_by UUID REFERENCES public.profiles(id),
  approved_by UUID REFERENCES public.profiles(id),
  locked_at TIMESTAMPTZ,
  paid_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (month, year)
);

-- 3.15 Payslips
CREATE TABLE IF NOT EXISTS public.payslips (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  payroll_run_id UUID NOT NULL REFERENCES public.payroll_runs(id) ON DELETE CASCADE,
  employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  month INTEGER NOT NULL,
  year INTEGER NOT NULL,
  total_days INTEGER NOT NULL,
  paid_days NUMERIC(4,1) NOT NULL,
  lop_days NUMERIC(4,1) NOT NULL DEFAULT 0,
  late_marks INTEGER NOT NULL DEFAULT 0,
  overtime_hours NUMERIC(5,2) NOT NULL DEFAULT 0,
  earnings_breakdown JSONB NOT NULL,
  deductions_breakdown JSONB NOT NULL,
  gross_earnings NUMERIC(12,2) NOT NULL,
  pf_employee NUMERIC(10,2) NOT NULL DEFAULT 0,
  pf_employer NUMERIC(10,2) NOT NULL DEFAULT 0,
  esi_employee NUMERIC(10,2) NOT NULL DEFAULT 0,
  esi_employer NUMERIC(10,2) NOT NULL DEFAULT 0,
  professional_tax NUMERIC(10,2) NOT NULL DEFAULT 0,
  tds_deducted NUMERIC(10,2) NOT NULL DEFAULT 0,
  loan_emi_deducted NUMERIC(10,2) NOT NULL DEFAULT 0,
  arrears_bonus NUMERIC(10,2) NOT NULL DEFAULT 0,
  total_deductions NUMERIC(12,2) NOT NULL,
  net_pay NUMERIC(12,2) NOT NULL,
  pdf_path TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (payroll_run_id, employee_id)
);

-- 3.16 Advances & Loans
CREATE TABLE IF NOT EXISTS public.advances (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  advance_type TEXT NOT NULL CHECK (advance_type IN ('salary_advance', 'festival_advance', 'loan')),
  principal_amount NUMERIC(12,2) NOT NULL,
  emi_amount NUMERIC(10,2) NOT NULL,
  remaining_balance NUMERIC(12,2) NOT NULL,
  start_month DATE NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'paused')),
  approved_by UUID REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3.17 Notices & Circulars
CREATE TABLE IF NOT EXISTS public.notices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  priority TEXT NOT NULL DEFAULT 'normal' CHECK (priority IN ('normal', 'important', 'urgent')),
  target_department_id UUID REFERENCES public.departments(id) ON DELETE SET NULL,
  attachment_path TEXT,
  published_by UUID REFERENCES public.profiles(id),
  read_by UUID[] NOT NULL DEFAULT ARRAY[]::UUID[],
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3.18 Helpdesk & Grievance Tickets
CREATE TABLE IF NOT EXISTS public.tickets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  category TEXT NOT NULL CHECK (category IN ('Payroll', 'Attendance', 'Leave', 'IT & Portal', 'Grievance', 'Documents')),
  subject TEXT NOT NULL,
  description TEXT NOT NULL,
  priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high')),
  status ticket_status NOT NULL DEFAULT 'open',
  assigned_to UUID REFERENCES public.profiles(id),
  resolution_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3.19 Performance Appraisals (API / PBAS)
CREATE TABLE IF NOT EXISTS public.appraisals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  academic_year TEXT NOT NULL,
  teaching_hours_score INTEGER NOT NULL DEFAULT 0,
  research_publications_score INTEGER NOT NULL DEFAULT 0,
  institutional_duties_score INTEGER NOT NULL DEFAULT 0,
  self_appraisal_summary TEXT,
  hod_review_notes TEXT,
  hod_score INTEGER,
  final_rating TEXT,
  status TEXT NOT NULL DEFAULT 'self_submitted' CHECK (status IN ('draft', 'self_submitted', 'hod_reviewed', 'principal_approved')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (employee_id, academic_year)
);

-- 3.20 Recruitment Vacancies & Applicants (Mini-ATS)
CREATE TABLE IF NOT EXISTS public.vacancies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  department_id UUID REFERENCES public.departments(id) ON DELETE SET NULL,
  category staff_category NOT NULL DEFAULT 'teaching',
  positions_count INTEGER NOT NULL DEFAULT 1,
  qualification_required TEXT NOT NULL,
  pay_scale TEXT,
  closing_date DATE,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'shortlisting', 'closed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.applicants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vacancy_id UUID NOT NULL REFERENCES public.vacancies(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT NOT NULL,
  qualification TEXT NOT NULL,
  experience_years NUMERIC(4,1) NOT NULL DEFAULT 0,
  stage TEXT NOT NULL DEFAULT 'applied' CHECK (stage IN ('applied', 'shortlisted', 'interview_scheduled', 'selected', 'rejected')),
  interview_at TIMESTAMPTZ,
  panel_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3.21 Timetable & Visiting Guest Log (Supporting Module 5 features)
CREATE TABLE IF NOT EXISTS public.timetable_slots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  department_id UUID REFERENCES public.departments(id) ON DELETE CASCADE,
  lecture_no TEXT,
  day_of_week INTEGER NOT NULL CHECK (day_of_week BETWEEN 1 AND 6),
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  subject_name TEXT NOT NULL,
  class_name TEXT NOT NULL, -- e.g. 'SY B.Sc. (CS)', 'TY B.Com'
  room_no TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.guest_visits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  visitor_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  purpose TEXT NOT NULL,
  department_id UUID REFERENCES public.departments(id),
  host_employee_id UUID REFERENCES public.employees(id),
  is_visiting_faculty BOOLEAN NOT NULL DEFAULT FALSE,
  lecture_topic TEXT,
  honorarium_amount NUMERIC(10,2) DEFAULT 0,
  check_in_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  check_out_at TIMESTAMPTZ
);

-- 3.22 Audit Logs
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_profile_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  actor_name TEXT,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  ip_address INET,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3.23 Settings (Singleton configuration)
CREATE TABLE IF NOT EXISTS public.settings (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  college_name TEXT NOT NULL DEFAULT 'Vidya Vikas Senior College of Arts, Science & Commerce',
  college_address TEXT NOT NULL DEFAULT 'University Road, Pune, Maharashtra 411007',
  affiliation_university TEXT NOT NULL DEFAULT 'Savitribai Phule Pune University (SPPU)',
  college_logo_url TEXT,
  pf_employee_rate NUMERIC(5,2) NOT NULL DEFAULT 12.00,
  pf_employer_rate NUMERIC(5,2) NOT NULL DEFAULT 12.00,
  pf_wage_ceiling NUMERIC(10,2) NOT NULL DEFAULT 15000.00,
  esi_employee_rate NUMERIC(5,2) NOT NULL DEFAULT 0.75,
  esi_employer_rate NUMERIC(5,2) NOT NULL DEFAULT 3.25,
  esi_wage_ceiling NUMERIC(10,2) NOT NULL DEFAULT 21000.00,
  pt_state TEXT NOT NULL DEFAULT 'Maharashtra',
  max_gps_accuracy_m INTEGER NOT NULL DEFAULT 100,
  late_grace_minutes INTEGER NOT NULL DEFAULT 15,
  backup_cron_schedule TEXT NOT NULL DEFAULT '0 2 * * 0',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. INDEXES
CREATE INDEX IF NOT EXISTS idx_employees_department ON public.employees(department_id);
CREATE INDEX IF NOT EXISTS idx_employees_status ON public.employees(status);
CREATE INDEX IF NOT EXISTS idx_attendance_date_emp ON public.attendance(attendance_date, employee_id);
CREATE INDEX IF NOT EXISTS idx_attendance_suspicious ON public.attendance(is_suspicious) WHERE is_suspicious = TRUE;
CREATE INDEX IF NOT EXISTS idx_leave_requests_status ON public.leave_requests(status, employee_id);
CREATE INDEX IF NOT EXISTS idx_payslips_emp_period ON public.payslips(employee_id, year, month);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON public.audit_logs(created_at DESC);

-- 5. TRIGGERS
CREATE TRIGGER trg_profiles_updated BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER trg_departments_updated BEFORE UPDATE ON public.departments FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER trg_employees_updated BEFORE UPDATE ON public.employees FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER trg_attendance_updated BEFORE UPDATE ON public.attendance FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER trg_leave_requests_updated BEFORE UPDATE ON public.leave_requests FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER trg_payroll_runs_updated BEFORE UPDATE ON public.payroll_runs FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER trg_tickets_updated BEFORE UPDATE ON public.tickets FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Prevent edits on locked/paid payroll runs & their payslips
CREATE OR REPLACE FUNCTION public.prevent_locked_payroll_mutation()
RETURNS TRIGGER AS $$
DECLARE
  run_status payroll_status;
BEGIN
  IF TG_TABLE_NAME = 'payroll_runs' THEN
    IF OLD.status IN ('locked', 'paid') AND NEW.status NOT IN ('paid') THEN
      RAISE EXCEPTION 'Locked payroll month cannot be modified';
    END IF;
    RETURN NEW;
  ELSE
    SELECT status INTO run_status FROM public.payroll_runs WHERE id = COALESCE(NEW.payroll_run_id, OLD.payroll_run_id);
    IF run_status IN ('locked', 'paid') THEN
      RAISE EXCEPTION 'Cannot edit payslips for a locked or paid payroll run';
    END IF;
    RETURN COALESCE(NEW, OLD);
  END IF;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_lock_payroll_runs BEFORE UPDATE ON public.payroll_runs FOR EACH ROW EXECUTE FUNCTION public.prevent_locked_payroll_mutation();
CREATE TRIGGER trg_lock_payslips BEFORE INSERT OR UPDATE OR DELETE ON public.payslips FOR EACH ROW EXECUTE FUNCTION public.prevent_locked_payroll_mutation();

-- Auto-create profile row on new Supabase auth signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, email, phone, full_name, role)
  VALUES (
    NEW.id,
    NEW.email,
    NEW.phone,
    COALESCE(NEW.raw_user_meta_data->>'full_name', SPLIT_PART(COALESCE(NEW.email, 'Staff'), '@', 1)),
    COALESCE((NEW.raw_user_meta_data->>'role')::user_role, 'teaching_staff')
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 6. ROW LEVEL SECURITY (RLS) ON EVERY TABLE
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.departments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.designations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.campus_locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shifts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.employees ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance_corrections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leave_types ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leave_balances ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leave_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.holidays ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.salary_structures ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payroll_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payslips ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.advances ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.appraisals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vacancies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.applicants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.timetable_slots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.guest_visits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.settings ENABLE ROW LEVEL SECURITY;

-- Profiles policies
CREATE POLICY "profiles_select" ON public.profiles FOR SELECT USING (
  id = auth.uid() OR public.is_admin_or_hr() OR public.current_user_role() = 'hod'
);
CREATE POLICY "profiles_update_own" ON public.profiles FOR UPDATE USING (id = auth.uid() OR public.is_admin_or_hr());

-- Master lookup tables (readable by all authenticated staff, editable by Admin/HR)
CREATE POLICY "departments_read" ON public.departments FOR SELECT USING (auth.role() = 'authenticated');
CREATE POLICY "departments_write" ON public.departments FOR ALL USING (public.is_admin_or_hr());

CREATE POLICY "designations_read" ON public.designations FOR SELECT USING (auth.role() = 'authenticated');
CREATE POLICY "designations_write" ON public.designations FOR ALL USING (public.is_admin_or_hr());

CREATE POLICY "campus_read" ON public.campus_locations FOR SELECT USING (auth.role() = 'authenticated');
CREATE POLICY "campus_write" ON public.campus_locations FOR ALL USING (public.is_admin_or_hr());

CREATE POLICY "shifts_read" ON public.shifts FOR SELECT USING (auth.role() = 'authenticated');
CREATE POLICY "shifts_write" ON public.shifts FOR ALL USING (public.is_admin_or_hr());

CREATE POLICY "leave_types_read" ON public.leave_types FOR SELECT USING (auth.role() = 'authenticated');
CREATE POLICY "leave_types_write" ON public.leave_types FOR ALL USING (public.is_admin_or_hr());

CREATE POLICY "holidays_read" ON public.holidays FOR SELECT USING (auth.role() = 'authenticated');
CREATE POLICY "holidays_write" ON public.holidays FOR ALL USING (public.is_admin_or_hr());

CREATE POLICY "settings_read" ON public.settings FOR SELECT USING (auth.role() = 'authenticated');
CREATE POLICY "settings_write" ON public.settings FOR ALL USING (public.is_admin_or_hr());

-- Employees policies (Self, HOD for department, Admin/HR for all)
CREATE POLICY "employees_select" ON public.employees FOR SELECT USING (
  public.is_admin_or_hr()
  OR profile_id = auth.uid()
  OR (public.current_user_role() = 'hod' AND department_id = public.current_user_department_id())
);
CREATE POLICY "employees_write" ON public.employees FOR ALL USING (public.is_admin_or_hr());

-- Attendance policies
CREATE POLICY "attendance_select" ON public.attendance FOR SELECT USING (
  public.is_admin_or_hr()
  OR employee_id = public.current_employee_id()
  OR (public.current_user_role() = 'hod' AND employee_id IN (
    SELECT id FROM public.employees WHERE department_id = public.current_user_department_id()
  ))
);
CREATE POLICY "attendance_insert_own" ON public.attendance FOR INSERT WITH CHECK (
  employee_id = public.current_employee_id() OR public.is_admin_or_hr()
);
CREATE POLICY "attendance_update" ON public.attendance FOR UPDATE USING (
  employee_id = public.current_employee_id() OR public.is_admin_or_hr()
);

CREATE POLICY "corrections_select" ON public.attendance_corrections FOR SELECT USING (
  public.is_admin_or_hr() OR employee_id = public.current_employee_id()
);
CREATE POLICY "corrections_insert" ON public.attendance_corrections FOR INSERT WITH CHECK (public.is_admin_or_hr());

-- Leave Balances & Requests
CREATE POLICY "leave_balances_select" ON public.leave_balances FOR SELECT USING (
  public.is_admin_or_hr()
  OR employee_id = public.current_employee_id()
  OR (public.current_user_role() = 'hod' AND employee_id IN (
    SELECT id FROM public.employees WHERE department_id = public.current_user_department_id()
  ))
);
CREATE POLICY "leave_balances_write" ON public.leave_balances FOR ALL USING (public.is_admin_or_hr());

CREATE POLICY "leave_requests_select" ON public.leave_requests FOR SELECT USING (
  public.is_admin_or_hr()
  OR employee_id = public.current_employee_id()
  OR (public.current_user_role() = 'hod' AND employee_id IN (
    SELECT id FROM public.employees WHERE department_id = public.current_user_department_id()
  ))
);
CREATE POLICY "leave_requests_insert" ON public.leave_requests FOR INSERT WITH CHECK (
  employee_id = public.current_employee_id() OR public.is_admin_or_hr()
);
CREATE POLICY "leave_requests_update" ON public.leave_requests FOR UPDATE USING (
  public.is_admin_or_hr()
  OR (employee_id = public.current_employee_id() AND status = 'pending_hod')
  OR (public.current_user_role() = 'hod' AND employee_id IN (
    SELECT id FROM public.employees WHERE department_id = public.current_user_department_id()
  ))
);

-- Payroll, Salary Structures, Payslips, Advances
CREATE POLICY "salary_structures_select" ON public.salary_structures FOR SELECT USING (
  public.is_admin_or_hr() OR employee_id = public.current_employee_id()
);
CREATE POLICY "salary_structures_write" ON public.salary_structures FOR ALL USING (public.is_admin_or_hr());

CREATE POLICY "payroll_runs_select" ON public.payroll_runs FOR SELECT USING (public.is_admin_or_hr());
CREATE POLICY "payroll_runs_write" ON public.payroll_runs FOR ALL USING (public.is_admin_or_hr());

CREATE POLICY "payslips_select" ON public.payslips FOR SELECT USING (
  public.is_admin_or_hr() OR employee_id = public.current_employee_id()
);
CREATE POLICY "payslips_write" ON public.payslips FOR ALL USING (public.is_admin_or_hr());

CREATE POLICY "advances_select" ON public.advances FOR SELECT USING (
  public.is_admin_or_hr() OR employee_id = public.current_employee_id()
);
CREATE POLICY "advances_write" ON public.advances FOR ALL USING (public.is_admin_or_hr());

-- Notices, Tickets, Appraisals, Recruitment, Timetable, Guest Visits, Audit Logs
CREATE POLICY "notices_select" ON public.notices FOR SELECT USING (
  target_department_id IS NULL
  OR target_department_id = public.current_user_department_id()
  OR public.is_admin_or_hr()
);
CREATE POLICY "notices_write" ON public.notices FOR ALL USING (public.is_admin_or_hr() OR public.current_user_role() = 'hod');

CREATE POLICY "tickets_select" ON public.tickets FOR SELECT USING (
  public.is_admin_or_hr() OR employee_id = public.current_employee_id()
);
CREATE POLICY "tickets_insert" ON public.tickets FOR INSERT WITH CHECK (employee_id = public.current_employee_id());
CREATE POLICY "tickets_update" ON public.tickets FOR UPDATE USING (
  public.is_admin_or_hr() OR employee_id = public.current_employee_id()
);

CREATE POLICY "appraisals_select" ON public.appraisals FOR SELECT USING (
  public.is_admin_or_hr()
  OR employee_id = public.current_employee_id()
  OR (public.current_user_role() = 'hod' AND employee_id IN (
    SELECT id FROM public.employees WHERE department_id = public.current_user_department_id()
  ))
);
CREATE POLICY "appraisals_write" ON public.appraisals FOR ALL USING (
  public.is_admin_or_hr() OR employee_id = public.current_employee_id() OR public.current_user_role() = 'hod'
);

CREATE POLICY "vacancies_read" ON public.vacancies FOR SELECT USING (auth.role() = 'authenticated');
CREATE POLICY "vacancies_write" ON public.vacancies FOR ALL USING (public.is_admin_or_hr());

CREATE POLICY "applicants_rw" ON public.applicants FOR ALL USING (public.is_admin_or_hr() OR public.current_user_role() = 'hod');

CREATE POLICY "timetable_read" ON public.timetable_slots FOR SELECT USING (auth.role() = 'authenticated');
CREATE POLICY "timetable_write" ON public.timetable_slots FOR ALL USING (public.is_admin_or_hr() OR public.current_user_role() = 'hod');

CREATE POLICY "guest_visits_rw" ON public.guest_visits FOR ALL USING (auth.role() = 'authenticated');

CREATE POLICY "audit_logs_select" ON public.audit_logs FOR SELECT USING (public.is_admin_or_hr());
CREATE POLICY "audit_logs_insert" ON public.audit_logs FOR INSERT WITH CHECK (auth.role() = 'authenticated');

-- 7. STORAGE BUCKETS & POLICIES
INSERT INTO storage.buckets (id, name, public)
VALUES
  ('attendance-selfies', 'attendance-selfies', FALSE),
  ('employee-docs', 'employee-docs', FALSE),
  ('payslips', 'payslips', FALSE),
  ('logos', 'logos', TRUE)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "logos_public_read" ON storage.objects FOR SELECT USING (bucket_id = 'logos');
CREATE POLICY "logos_admin_write" ON storage.objects FOR ALL USING (bucket_id = 'logos' AND public.is_admin_or_hr());

CREATE POLICY "selfies_upload_own" ON storage.objects FOR INSERT WITH CHECK (
  bucket_id = 'attendance-selfies' AND auth.role() = 'authenticated'
);
CREATE POLICY "selfies_read_authorized" ON storage.objects FOR SELECT USING (
  bucket_id = 'attendance-selfies' AND (
    public.is_admin_or_hr()
    OR owner = auth.uid()
    OR (
      public.current_user_role() = 'hod'
      AND owner IN (
        SELECT profile_id FROM public.employees
        WHERE department_id = public.current_user_department_id()
          AND profile_id IS NOT NULL
      )
    )
  )
);

CREATE POLICY "employee_docs_policy" ON storage.objects FOR ALL USING (
  bucket_id = 'employee-docs' AND (public.is_admin_or_hr() OR owner = auth.uid())
);

CREATE POLICY "payslips_bucket_policy" ON storage.objects FOR SELECT USING (
  bucket_id = 'payslips' AND (public.is_admin_or_hr() OR owner = auth.uid())
);

-- 8. REALTIME PUBLICATION
ALTER PUBLICATION supabase_realtime ADD TABLE public.attendance;
ALTER PUBLICATION supabase_realtime ADD TABLE public.leave_requests;
ALTER PUBLICATION supabase_realtime ADD TABLE public.notices;

-- 9. SEED DATA (Senior College Arts, Science & Commerce — India)
INSERT INTO public.settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

INSERT INTO public.campus_locations (name, address, latitude, longitude, radius_meters, allow_outside_request)
VALUES
  ('Main Academic Campus (Arts, Science & Commerce)', 'University Road, Shivajinagar, Pune 411007', 18.5308, 73.8475, 150, TRUE),
  ('Science Research & Examination Annexe', 'Senapati Bapat Road, Pune 411004', 18.5262, 73.8294, 150, TRUE)
ON CONFLICT DO NOTHING;

INSERT INTO public.shifts (name, start_time, end_time, grace_minutes, half_day_minutes, weekly_off_days, is_default)
VALUES
  ('General College Shift', '08:00:00', '14:30:00', 15, 240, ARRAY[0], TRUE),
  ('Morning Commerce Shift', '07:30:00', '13:30:00', 15, 210, ARRAY[0], FALSE),
  ('Afternoon Lab & Admin Shift', '11:00:00', '18:00:00', 15, 240, ARRAY[0], FALSE)
ON CONFLICT (name) DO NOTHING;

INSERT INTO public.departments (code, name, stream)
VALUES
  ('ARTS-ENG', 'English & Humanities', 'Arts'),
  ('ARTS-ECO', 'Economics & Political Science', 'Arts'),
  ('SCI-PHY', 'Physics & Electronics', 'Science'),
  ('SCI-CS', 'Computer Science & IT', 'Science'),
  ('SCI-CHEM', 'Chemistry & Microbiology', 'Science'),
  ('COM-ACC', 'Accountancy & Commerce', 'Commerce'),
  ('COM-MGT', 'Business Management & Banking', 'Commerce'),
  ('ADMIN', 'Principal Office, Accounts & Library', 'Administration')
ON CONFLICT (code) DO NOTHING;

INSERT INTO public.designations (title, category, ugc_pay_level)
VALUES
  ('Principal', 'teaching', 'Academic Level 14'),
  ('Professor & HOD', 'teaching', 'Academic Level 14'),
  ('Associate Professor', 'teaching', 'Academic Level 13A'),
  ('Assistant Professor', 'teaching', 'Academic Level 10'),
  ('Visiting Lecturer', 'visiting', 'Per Lecture Honorarium'),
  ('Registrar / Office Superintendent', 'non_teaching', 'Pay Level S-15'),
  ('Senior Accounts Clerk', 'non_teaching', 'Pay Level S-10'),
  ('Laboratory Assistant', 'non_teaching', 'Pay Level S-8'),
  ('Librarian', 'teaching', 'Academic Level 10')
ON CONFLICT (title) DO NOTHING;

INSERT INTO public.leave_types (code, name, annual_quota_teaching, annual_quota_non_teaching, carry_forward_allowed, max_carry_forward, allow_half_day, requires_document, is_paid)
VALUES
  ('CL', 'Casual Leave', 12, 12, FALSE, 0, TRUE, FALSE, TRUE),
  ('SL', 'Sick / Medical Leave', 10, 12, TRUE, 30, TRUE, TRUE, TRUE),
  ('EL', 'Earned / Privilege Leave', 15, 30, TRUE, 180, FALSE, FALSE, TRUE),
  ('ML', 'Maternity Leave', 180, 180, FALSE, 0, FALSE, TRUE, TRUE),
  ('PL', 'Paternity Leave', 15, 15, FALSE, 0, FALSE, TRUE, TRUE),
  ('DL', 'Duty Leave (Exam / University)', 15, 10, FALSE, 0, TRUE, TRUE, TRUE),
  ('CO', 'Compensatory Off', 10, 12, FALSE, 0, TRUE, FALSE, TRUE),
  ('LOP', 'Loss of Pay', 0, 0, FALSE, 0, TRUE, FALSE, FALSE)
ON CONFLICT (code) DO NOTHING;

INSERT INTO public.holidays (holiday_date, name, holiday_type)
VALUES
  ('2026-01-26', 'Republic Day', 'national'),
  ('2026-02-19', 'Chhatrapati Shivaji Maharaj Jayanti', 'state_maharashtra'),
  ('2026-03-04', 'Holi (Dhulivandan)', 'state_maharashtra'),
  ('2026-03-19', 'Gudi Padwa', 'state_maharashtra'),
  ('2026-04-14', 'Dr. B.R. Ambedkar Jayanti', 'national'),
  ('2026-05-01', 'Maharashtra Day & Labour Day', 'state_maharashtra'),
  ('2026-08-15', 'Independence Day', 'national'),
  ('2026-09-14', 'Ganesh Chaturthi', 'state_maharashtra'),
  ('2026-10-02', 'Mahatma Gandhi Jayanti', 'national'),
  ('2026-10-20', 'Dussehra (Vijayadashami)', 'state_maharashtra'),
  ('2026-11-08', 'Diwali (Laxmi Pujan)', 'state_maharashtra'),
  ('2026-12-25', 'Christmas Day', 'national')
ON CONFLICT (holiday_date) DO NOTHING;
