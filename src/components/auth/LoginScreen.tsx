import React, { useState } from 'react';
import {
  Building2,
  KeyRound,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { useHRStore } from '../../context/HRStoreContext';
import { COLLEGE_LOGO_URL } from '../../data/seedData';
import { AuthPortalType, useAuth } from '../../hooks/useAuth';
import { CampusLocation, Employee } from '../../types/hr';

type SignInMode = 'admin_login' | 'staff_login' | 'create_admin';

export const LoginScreen: React.FC = () => {
  const {
    signInWithEmail,
    sendPhoneOtp,
    verifyPhoneOtp,
    registerAdminAccount,
    completeInitialAdminLogin,
    isSupabaseMode,
  } = useAuth();
  const {
    employees,
    settings,
    shifts,
    departments,
    designations,
    addEmployee,
    initializeInstitution,
  } = useHRStore();

  const isFirstTimeInstitution = !isSupabaseMode && employees.length === 0;

  // Top-level portal selector: Admin Sign In | Staff Sign In | Create New Admin
  const [portalMode, setPortalMode] = useState<SignInMode>('admin_login');

  // Sign-in state
  const [authTab, setAuthTab] = useState<'email' | 'otp'>('email');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [busy, setBusy] = useState(false);

  // Create New Admin / First-time institution setup state
  const [collegeName, setCollegeName] = useState('');
  const [collegeAddress, setCollegeAddress] = useState('');
  const [adminRole, setAdminRole] = useState<'super_admin' | 'hr_admin'>('super_admin');
  const [adminName, setAdminName] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPhone, setAdminPhone] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [campusName, setCampusName] = useState('Main Campus');
  const [campusLat, setCampusLat] = useState('');
  const [campusLng, setCampusLng] = useState('');
  const [campusRadius, setCampusRadius] = useState(150);
  const [locatingGps, setLocatingGps] = useState(false);

  const activePortalType: AuthPortalType = portalMode === 'staff_login' ? 'staff' : 'admin';

  const switchPortalMode = (next: SignInMode) => {
    setPortalMode(next);
    setError('');
    setSuccessMsg('');
    setOtpSent(false);
  };

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    setBusy(true);
    const res = await signInWithEmail(email, password, activePortalType);
    if (res.error) setError(res.error);
    setBusy(false);
  };

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    setBusy(true);
    const res = await sendPhoneOtp(phone);
    if (res.error) setError(res.error);
    else setOtpSent(true);
    setBusy(false);
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    setBusy(true);
    const res = await verifyPhoneOtp(phone, otpCode, activePortalType);
    if (res.error) setError(res.error);
    setBusy(false);
  };

  const handleCaptureCampusGps = () => {
    if (!('geolocation' in navigator)) {
      setError('Geolocation is not supported by this browser.');
      return;
    }
    setError('');
    setLocatingGps(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCampusLat(pos.coords.latitude.toFixed(6));
        setCampusLng(pos.coords.longitude.toFixed(6));
        setLocatingGps(false);
      },
      (err) => {
        setError(err.message || 'Unable to acquire current GPS coordinates.');
        setLocatingGps(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const getNextAdminEmployeeCode = (): string => {
    let idx = employees.length + 1;
    const used = new Set(employees.map((e) => e.employeeCode.toUpperCase()));
    while (used.has(`EMP-${String(idx).padStart(3, '0')}`)) {
      idx += 1;
    }
    return `EMP-${String(idx).padStart(3, '0')}`;
  };

  const handleCreateAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');

    const cleanCollege = collegeName.trim();
    const cleanName = adminName.trim();
    const cleanEmail = adminEmail.trim().toLowerCase();
    const cleanPhone = adminPhone.replace(/\D/g, '').slice(-10);

    if (isFirstTimeInstitution && cleanCollege.length < 3) {
      setError('Please enter your college or institution name.');
      return;
    }
    if (cleanName.length < 2) {
      setError('Please enter the administrator full name.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError('Please enter a valid official email address.');
      return;
    }
    if (!/^[6-9]\d{9}$/.test(cleanPhone)) {
      setError('Please enter a valid 10-digit Indian mobile number.');
      return;
    }
    if (adminPassword.trim().length < 6) {
      setError('Please choose an administrator password (minimum 6 characters).');
      return;
    }

    if (employees.some((emp) => emp.email.trim().toLowerCase() === cleanEmail)) {
      setError('An account with this email already exists. Please use Admin Sign In.');
      return;
    }

    let campus: CampusLocation | undefined;
    if (isFirstTimeInstitution && campusLat.trim() !== '' && campusLng.trim() !== '') {
      const lat = Number(campusLat);
      const lng = Number(campusLng);
      if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
        setError('Please enter valid campus latitude and longitude values.');
        return;
      }
      campus = {
        id: `camp-${Date.now()}`,
        name: campusName.trim() || 'Main Campus',
        address: collegeAddress.trim() || cleanCollege,
        latitude: lat,
        longitude: lng,
        radiusMeters: Math.max(25, Number(campusRadius) || 150),
        allowOutsideRequest: true,
        isActive: true,
      };
    }

    setBusy(true);
    const effectiveRole = isFirstTimeInstitution ? 'super_admin' : adminRole;
    const adminEmployee: Employee = {
      id: `emp-${Date.now()}`,
      employeeCode: getNextAdminEmployeeCode(),
      fullName: cleanName,
      gender: 'Male',
      dob: '',
      phone: cleanPhone,
      email: cleanEmail,
      address: collegeAddress.trim() || settings.collegeAddress || '',
      aadhaarMasked: 'XXXX-XXXX-0000',
      panNumber: '',
      bankAccountNumber: '',
      bankIfsc: '',
      bankName: '',
      qualification: '',
      designationId: designations[0]?.id ?? 'des-prin',
      departmentId: departments[0]?.id ?? 'dept-admin',
      shiftId: shifts[0]?.id ?? 'shift-gen',
      category: effectiveRole === 'super_admin' ? 'teaching' : 'non_teaching',
      joiningDate: new Date().toISOString().slice(0, 10),
      ugcPayScale: effectiveRole === 'super_admin' ? 'UGC Pay Matrix Level 14' : 'Administrative Grade',
      status: 'active',
      role: effectiveRole,
      documents: [],
    };

    if (isFirstTimeInstitution) {
      initializeInstitution({
        collegeName: cleanCollege,
        collegeAddress: collegeAddress.trim(),
        adminEmployee,
        campus,
      });
      await completeInitialAdminLogin(adminEmployee, adminPassword.trim());
    } else {
      const res = await registerAdminAccount(adminEmployee, adminPassword.trim());
      if (res.error) {
        setError(res.error);
        setBusy(false);
        return;
      }
      addEmployee(adminEmployee, cleanName, effectiveRole);
      if (res.message) {
        setSuccessMsg(res.message);
        setAdminPassword('');
      }
    }

    setBusy(false);
  };

  return (
    <div className="min-h-screen bg-[#F6F5F3] dark:bg-[#09090B] flex items-center justify-center p-4 lg:p-8">
      <div className="max-w-5xl w-full grid grid-cols-1 lg:grid-cols-12 rounded-xl bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 overflow-hidden shadow-sm">
        {/* Institutional Left Panel */}
        <div className="lg:col-span-5 bg-[#0A0A0C] text-[#F4F2F0] p-8 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-3">
              <img
                src={COLLEGE_LOGO_URL}
                alt="edukHR Logo"
                className="w-12 h-12 rounded-xl object-cover shrink-0 border border-white/15"
              />
              <div>
                <h1 className="text-xl font-bold tracking-tight text-[#F4F2F0]">edukHR</h1>
                <p className="text-xs text-zinc-400">
                  {employees.length > 0 ? settings.collegeName : 'Senior College HRMS · India'}
                </p>
              </div>
            </div>
            <h2 className="mt-8 text-2xl font-semibold leading-snug text-balance text-[#F4F2F0]">
              Unified Academic &amp; Staff Workforce Platform
            </h2>
            <p className="mt-3 text-sm text-zinc-400 leading-relaxed">
              Built for Arts, Science &amp; Commerce Senior Colleges with geo-fenced selfie attendance, UGC Pay Scale payroll, Maharashtra PT compliance, and multi-tier leave workflows.
            </p>
          </div>

          <div className="mt-8 pt-6 border-t border-white/15 space-y-2 text-xs text-zinc-300">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#F4F2F0]" />
              <span>
                {isSupabaseMode
                  ? 'Supabase PostgreSQL · Row Level Security Enabled'
                  : 'Role-Based Institutional Access Control'}
              </span>
            </div>
            <p className="text-zinc-400">
              {portalMode === 'create_admin'
                ? 'Set up a new Principal or HR Administrator login for your college.'
                : portalMode === 'staff_login'
                ? 'Teaching and Non-Teaching staff access attendance, leaves, and payslips.'
                : 'Administrators sign in to manage staff, approvals, and payroll.'}
            </p>
          </div>
        </div>

        {/* Auth Forms */}
        <div className="lg:col-span-7 p-6 sm:p-8">
          {/* Primary 3-Option Portal Selector */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 p-1 bg-zinc-100 dark:bg-zinc-900 rounded-xl">
            <button
              type="button"
              onClick={() => switchPortalMode('admin_login')}
              className={`min-h-[40px] px-3 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap inline-flex items-center justify-center gap-1.5 ${
                portalMode === 'admin_login'
                  ? 'bg-[#0A0A0C] text-[#F4F2F0] dark:bg-[#F4F2F0] dark:text-[#0A0A0C] shadow-xs'
                  : 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-zinc-800'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              Admin Sign In
            </button>
            <button
              type="button"
              onClick={() => switchPortalMode('staff_login')}
              className={`min-h-[40px] px-3 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap inline-flex items-center justify-center gap-1.5 ${
                portalMode === 'staff_login'
                  ? 'bg-[#0A0A0C] text-[#F4F2F0] dark:bg-[#F4F2F0] dark:text-[#0A0A0C] shadow-xs'
                  : 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-zinc-800'
              }`}
            >
              <UserCheck className="w-3.5 h-3.5 shrink-0" />
              Staff Sign In
            </button>
            <button
              type="button"
              onClick={() => switchPortalMode('create_admin')}
              className={`min-h-[40px] px-3 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap inline-flex items-center justify-center gap-1.5 ${
                portalMode === 'create_admin'
                  ? 'bg-[#0A0A0C] text-[#F4F2F0] dark:bg-[#F4F2F0] dark:text-[#0A0A0C] shadow-xs'
                  : 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-zinc-800'
              }`}
            >
              <UserPlus className="w-3.5 h-3.5 shrink-0" />
              Create New Admin
            </button>
          </div>

          {error && (
            <div className="mt-4 rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-4 py-2.5 text-xs text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}

          {successMsg && (
            <div className="mt-4 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-2.5 text-xs text-emerald-700 dark:text-emerald-300">
              {successMsg}
            </div>
          )}

          {portalMode === 'create_admin' ? (
            <form onSubmit={handleCreateAdmin} className="mt-5 space-y-4">
              <div>
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-900 dark:text-stone-200">
                  <Building2 className="w-3.5 h-3.5" />
                  {isFirstTimeInstitution ? 'New Institution Setup' : 'New Administrator Registration'}
                </div>
                <h3 className="text-lg font-bold text-zinc-950 dark:text-white mt-0.5">
                  {isFirstTimeInstitution
                    ? 'Create College & Principal Admin Account'
                    : 'Create New Admin Account'}
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                  {isFirstTimeInstitution
                    ? 'Enter your college details and create your Super Admin login to start onboarding staff.'
                    : `Create a new Principal or HR Admin login${employees.length > 0 ? ` for ${settings.collegeName}` : ''}.`}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                {isFirstTimeInstitution ? (
                  <>
                    <div className="sm:col-span-2">
                      <label className="block font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                        College / Institution Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={collegeName}
                        onChange={(e) => setCollegeName(e.target.value)}
                        placeholder="e.g. Sahyadri Senior College of Arts, Science & Commerce"
                        className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-zinc-900 dark:focus:ring-stone-200"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                        College Address
                      </label>
                      <input
                        type="text"
                        value={collegeAddress}
                        onChange={(e) => setCollegeAddress(e.target.value)}
                        placeholder="City, District, State"
                        className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-zinc-900 dark:focus:ring-stone-200"
                      />
                    </div>
                  </>
                ) : (
                  <div className="sm:col-span-2">
                    <label className="block font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                      Admin Access Role *
                    </label>
                    <select
                      value={adminRole}
                      onChange={(e) => setAdminRole(e.target.value as 'super_admin' | 'hr_admin')}
                      className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-zinc-900 dark:focus:ring-stone-200"
                    >
                      <option value="super_admin">Principal / Super Admin (Full Control)</option>
                      <option value="hr_admin">HR / Office Admin (Staff, Attendance &amp; Payroll)</option>
                    </select>
                  </div>
                )}

                <div>
                  <label className="block font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                    Administrator Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={adminName}
                    onChange={(e) => setAdminName(e.target.value)}
                    placeholder="Full Name"
                    className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-zinc-900 dark:focus:ring-stone-200"
                  />
                </div>
                <div>
                  <label className="block font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                    10-Digit Mobile *
                  </label>
                  <input
                    type="tel"
                    required
                    value={adminPhone}
                    onChange={(e) => setAdminPhone(e.target.value)}
                    placeholder="10-digit mobile number"
                    className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3.5 py-2.5 text-sm font-mono-nums focus:outline-none focus:ring-2 focus:ring-zinc-900 dark:focus:ring-stone-200"
                  />
                </div>
                <div>
                  <label className="block font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                    Official Email *
                  </label>
                  <input
                    type="email"
                    required
                    value={adminEmail}
                    onChange={(e) => setAdminEmail(e.target.value)}
                    placeholder="admin@college.edu.in"
                    className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-zinc-900 dark:focus:ring-stone-200"
                  />
                </div>
                <div>
                  <label className="block font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                    Password *
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={adminPassword}
                    onChange={(e) => setAdminPassword(e.target.value)}
                    placeholder="Minimum 6 characters"
                    className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-zinc-900 dark:focus:ring-stone-200"
                  />
                </div>
              </div>

              {isFirstTimeInstitution && (
                <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-[#F6F5F3] dark:bg-zinc-900/60 p-3.5 space-y-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-zinc-800 dark:text-zinc-200 inline-flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-zinc-900 dark:text-stone-100" />
                      Main Campus Geo-Fence (Optional — can add later in Settings)
                    </span>
                    <button
                      type="button"
                      disabled={locatingGps}
                      onClick={handleCaptureCampusGps}
                      className="px-2.5 py-1 rounded-lg bg-[#0A0A0C] text-[#F4F2F0] dark:bg-[#F4F2F0] dark:text-[#0A0A0C] text-[11px] font-medium hover:opacity-90 disabled:opacity-60 whitespace-nowrap"
                    >
                      {locatingGps ? 'Locating...' : 'Use Current GPS'}
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={campusName}
                      onChange={(e) => setCampusName(e.target.value)}
                      placeholder="Campus Name"
                      className="rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-2.5 py-1.5"
                    />
                    <input
                      type="number"
                      step="0.000001"
                      value={campusLat}
                      onChange={(e) => setCampusLat(e.target.value)}
                      placeholder="Latitude"
                      className="rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-2.5 py-1.5 font-mono-nums"
                    />
                    <input
                      type="number"
                      step="0.000001"
                      value={campusLng}
                      onChange={(e) => setCampusLng(e.target.value)}
                      placeholder="Longitude"
                      className="rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-2.5 py-1.5 font-mono-nums"
                    />
                  </div>
                  <div className="flex items-center gap-2 text-[11px] text-zinc-500">
                    <span>Fence Radius (m):</span>
                    <input
                      type="number"
                      min={25}
                      max={5000}
                      value={campusRadius}
                      onChange={(e) => setCampusRadius(Number(e.target.value))}
                      className="w-24 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-2 py-1 font-mono-nums"
                    />
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={busy}
                className="w-full min-h-[44px] rounded-xl bg-[#0A0A0C] hover:bg-zinc-800 text-[#F4F2F0] dark:bg-[#F4F2F0] dark:hover:bg-white dark:text-[#0A0A0C] text-sm font-medium transition-colors inline-flex items-center justify-center gap-2"
              >
                <KeyRound className="w-4 h-4" />
                {busy
                  ? 'Creating Admin Account...'
                  : isFirstTimeInstitution
                  ? 'Create Institution & Sign In'
                  : 'Create Admin & Sign In'}
              </button>
            </form>
          ) : (
            <div className="mt-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-lg font-bold text-zinc-950 dark:text-white">
                    {portalMode === 'admin_login' ? 'Admin Sign In' : 'Staff Sign In'}
                  </h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                    {portalMode === 'admin_login'
                      ? 'For Principal, HR Admin, and Head of Department accounts.'
                      : 'For Teaching & Non-Teaching staff self-service access.'}
                  </p>
                </div>

                <div className="flex items-center gap-1 p-1 bg-zinc-100 dark:bg-zinc-900 rounded-lg">
                  <button
                    type="button"
                    onClick={() => { setAuthTab('email'); setError(''); }}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      authTab === 'email'
                        ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-white shadow-xs'
                        : 'text-zinc-600 dark:text-zinc-400'
                    }`}
                  >
                    <Mail className="w-3.5 h-3.5 inline mr-1" />
                    Email
                  </button>
                  <button
                    type="button"
                    onClick={() => { setAuthTab('otp'); setError(''); }}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      authTab === 'otp'
                        ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-white shadow-xs'
                        : 'text-zinc-600 dark:text-zinc-400'
                    }`}
                  >
                    <Phone className="w-3.5 h-3.5 inline mr-1" />
                    OTP
                  </button>
                </div>
              </div>

              {isFirstTimeInstitution && (
                <div className="mt-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-[#F6F5F3] dark:bg-zinc-900/60 px-4 py-3 text-xs text-zinc-700 dark:text-zinc-300 flex flex-wrap items-center justify-between gap-2">
                  <span>No college accounts created yet. Set up your first Administrator to begin.</span>
                  <button
                    type="button"
                    onClick={() => switchPortalMode('create_admin')}
                    className="font-semibold text-zinc-950 dark:text-white underline underline-offset-2 whitespace-nowrap"
                  >
                    Create New Admin
                  </button>
                </div>
              )}

              {authTab === 'email' ? (
                <form onSubmit={handleEmailLogin} className="mt-5 space-y-4">
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                      {portalMode === 'admin_login' ? 'Administrator Email' : 'Staff Email'}
                    </label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-zinc-900 dark:focus:ring-stone-200"
                      placeholder={
                        portalMode === 'admin_login'
                          ? 'principal@college.edu.in'
                          : 'faculty@college.edu.in'
                      }
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                      Password
                    </label>
                    <input
                      type="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-zinc-900 dark:focus:ring-stone-200"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full min-h-[44px] rounded-xl bg-[#0A0A0C] hover:bg-zinc-800 text-[#F4F2F0] dark:bg-[#F4F2F0] dark:hover:bg-white dark:text-[#0A0A0C] text-sm font-medium transition-colors"
                  >
                    {busy
                      ? 'Signing in...'
                      : portalMode === 'admin_login'
                      ? 'Sign In as Admin'
                      : 'Sign In as Staff'}
                  </button>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-500 dark:text-zinc-400">
                    <span>
                      {portalMode === 'admin_login'
                        ? 'Need a new administrator account?'
                        : 'Staff credentials are created by Principal / HR Admin in Staff Directory.'}
                    </span>
                    {portalMode === 'admin_login' && (
                      <button
                        type="button"
                        onClick={() => switchPortalMode('create_admin')}
                        className="font-semibold text-zinc-900 dark:text-stone-200 hover:underline"
                      >
                        Create New Admin
                      </button>
                    )}
                  </div>
                </form>
              ) : (
                <form onSubmit={otpSent ? handleVerifyOtp : handleSendOtp} className="mt-5 space-y-4">
                  {!isSupabaseMode && (
                    <div className="rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 px-4 py-2.5 text-xs text-amber-800 dark:text-amber-300">
                      SMS OTP requires a configured Supabase Phone Auth provider. Please use Email &amp; Password to sign in.
                    </div>
                  )}
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                      Registered Mobile Number (+91)
                    </label>
                    <input
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => { setPhone(e.target.value); if (otpSent) setOtpSent(false); }}
                      className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3.5 py-2.5 text-sm font-mono-nums focus:outline-none focus:ring-2 focus:ring-zinc-900 dark:focus:ring-stone-200"
                      placeholder="10-digit registered mobile"
                    />
                  </div>
                  {otpSent && (
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                        6-Digit Verification Code
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={6}
                        value={otpCode}
                        onChange={(e) => setOtpCode(e.target.value)}
                        className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3.5 py-2.5 text-sm font-mono-nums tracking-widest focus:outline-none focus:ring-2 focus:ring-zinc-900 dark:focus:ring-stone-200"
                        placeholder="Enter 6-digit OTP"
                      />
                    </div>
                  )}
                  <button
                    type="submit"
                    disabled={busy || !isSupabaseMode}
                    className="w-full min-h-[44px] rounded-xl bg-[#0A0A0C] hover:bg-zinc-800 text-[#F4F2F0] dark:bg-[#F4F2F0] dark:hover:bg-white dark:text-[#0A0A0C] disabled:opacity-50 text-sm font-medium transition-colors"
                  >
                    {otpSent ? 'Verify OTP & Sign In' : 'Send SMS OTP'}
                  </button>
                </form>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
