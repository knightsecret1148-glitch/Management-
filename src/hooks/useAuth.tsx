import React, { createContext, useContext, useEffect, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { createEphemeralSupabaseClient, isSupabaseConfigured, supabase } from '../lib/supabase';
import { Employee, LanguageCode, StaffCategory, UserProfile, UserRole } from '../types/hr';

export interface ProvisionStaffLoginPayload {
  email: string;
  phone: string;
  fullName: string;
  role: UserRole;
  password?: string;
  employeeCode?: string;
  departmentId?: string;
  designationId?: string;
  shiftId?: string;
  category?: StaffCategory;
  joiningDate?: string;
  ugcPayScale?: string;
  panNumber?: string;
  aadhaarMasked?: string;
  qualification?: string;
  gender?: Employee['gender'];
  dob?: string;
}

export type ProvisionMode = 'created' | 'created_confirm_email' | 'invited' | 'local';

export type AuthPortalType = 'admin' | 'staff';

const ADMIN_ROLES: UserRole[] = ['super_admin', 'hr_admin', 'hod'];
const STAFF_ROLES: UserRole[] = ['teaching_staff', 'non_teaching_staff', 'hod'];

function validatePortalRole(role: UserRole, portalType?: AuthPortalType): string | null {
  if (!portalType) return null;
  if (portalType === 'admin' && !ADMIN_ROLES.includes(role)) {
    return 'This is a Staff account. Please switch to the Staff Sign In tab.';
  }
  if (portalType === 'staff' && !STAFF_ROLES.includes(role)) {
    return 'This is an Admin account. Please switch to the Admin Sign In tab.';
  }
  return null;
}

interface AuthContextValue {
  user: UserProfile | null;
  loading: boolean;
  isSupabaseMode: boolean;
  signInWithEmail: (
    email: string,
    password: string,
    portalType?: AuthPortalType
  ) => Promise<{ error?: string }>;
  sendPhoneOtp: (phone: string) => Promise<{ error?: string }>;
  verifyPhoneOtp: (
    phone: string,
    token: string,
    portalType?: AuthPortalType
  ) => Promise<{ error?: string }>;
  provisionStaffLogin: (
    payload: ProvisionStaffLoginPayload
  ) => Promise<{ error?: string; mode?: ProvisionMode }>;
  registerAdminAccount: (
    emp: Employee,
    password: string
  ) => Promise<{ error?: string; message?: string }>;
  completeInitialAdminLogin: (emp: Employee, password: string) => Promise<void>;
  setLanguage: (lang: LanguageCode) => void;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const AUTH_STORAGE_KEY = 'collegehr_auth_user_v2';
const EMPLOYEES_STORE_KEY = 'collegehr_pro_store_v2_employees';
const STAFF_CREDS_KEY = 'collegehr_staff_credentials_v1';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function toUuidOrNull(value?: string): string | null {
  return value && UUID_RE.test(value.trim()) ? value.trim() : null;
}

function getLiveEmployees(): Employee[] {
  try {
    const raw = localStorage.getItem(EMPLOYEES_STORE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Employee[];
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // Ignore parse errors
  }
  return [];
}

function normalizeTenDigitPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  return digits.length > 10 ? digits.slice(-10) : digits;
}

async function hashStaffPassword(email: string, password: string): Promise<string> {
  const normalized = `${email.trim().toLowerCase()}::${password}`;
  if (typeof window !== 'undefined' && window.crypto?.subtle) {
    const data = new TextEncoder().encode(normalized);
    const digest = await window.crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return btoa(normalized);
}

function readStaffCredentials(): Record<string, string> {
  try {
    const raw = localStorage.getItem(STAFF_CREDS_KEY);
    return raw ? (JSON.parse(raw) as Record<string, string>) : {};
  } catch {
    return {};
  }
}

function employeeToProfile(emp: Employee): UserProfile {
  return {
    id: `prof-${emp.id}`,
    email: emp.email,
    phone: emp.phone,
    fullName: emp.fullName,
    role: emp.role,
    avatarUrl: emp.photoUrl,
    preferredLanguage: 'en',
    employeeId: emp.id,
    departmentId: emp.departmentId,
  };
}

async function resolveSupabaseUserProfile(authUser: User): Promise<UserProfile> {
  if (supabase) {
    try {
      const { data: prof } = await supabase
        .from('profiles')
        .select('*, employees(id, department_id)')
        .eq('id', authUser.id)
        .maybeSingle();

      if (prof) {
        const emp = Array.isArray(prof.employees) ? prof.employees[0] : prof.employees;
        const matchedLocal = getLiveEmployees().find(
          (e) =>
            (prof.email && e.email.trim().toLowerCase() === String(prof.email).trim().toLowerCase()) ||
            (authUser.email && e.email.trim().toLowerCase() === authUser.email.trim().toLowerCase())
        );
        return {
          id: prof.id,
          email: prof.email ?? authUser.email ?? '',
          phone: prof.phone ?? authUser.phone,
          fullName: prof.full_name,
          role: prof.role,
          avatarUrl: prof.avatar_url,
          preferredLanguage: prof.preferred_language ?? 'en',
          employeeId: emp?.id ?? matchedLocal?.id,
          departmentId: emp?.department_id ?? matchedLocal?.departmentId,
        };
      }
    } catch {
      // Fallback to auth metadata if profiles query fails
    }
  }

  const meta = (authUser.user_metadata ?? {}) as Record<string, unknown>;
  const role = (typeof meta.role === 'string' ? meta.role : 'teaching_staff') as UserRole;
  const fullName =
    typeof meta.full_name === 'string' && meta.full_name.trim()
      ? meta.full_name.trim()
      : (authUser.email?.split('@')[0] ?? 'College Staff');
  const matchedEmp = getLiveEmployees().find(
    (e) => authUser.email && e.email.trim().toLowerCase() === authUser.email.trim().toLowerCase()
  );

  return {
    id: authUser.id,
    email: authUser.email ?? '',
    phone: authUser.phone,
    fullName,
    role: matchedEmp?.role ?? role,
    preferredLanguage: 'en',
    employeeId: matchedEmp?.id,
    departmentId: matchedEmp?.departmentId,
  };
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (isSupabaseConfigured && supabase) {
      supabase.auth.getSession().then(async ({ data }) => {
        if (data.session?.user) {
          const resolved = await resolveSupabaseUserProfile(data.session.user);
          setUser(resolved);
        }
        setLoading(false);
      });

      const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
        if (!session) setUser(null);
      });
      return () => listener.subscription.unsubscribe();
    } else {
      try {
        const saved = localStorage.getItem(AUTH_STORAGE_KEY);
        if (saved) setUser(JSON.parse(saved) as UserProfile);
      } catch {
        // ignore parse errors
      }
      setLoading(false);
    }
  }, []);

  const signInWithEmail = async (
    email: string,
    password: string,
    portalType?: AuthPortalType
  ): Promise<{ error?: string }> => {
    const cleanEmail = email.trim().toLowerCase();
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase.auth.signInWithPassword({ email: cleanEmail, password });
      if (error) return { error: error.message };
      if (data.user) {
        const resolved = await resolveSupabaseUserProfile(data.user);
        const roleErr = validatePortalRole(resolved.role, portalType);
        if (roleErr) {
          await supabase.auth.signOut();
          return { error: roleErr };
        }
        setUser(resolved);
      }
      return {};
    }

    const employees = getLiveEmployees();
    const matched = employees.find((e) => e.email.trim().toLowerCase() === cleanEmail);
    if (!matched) {
      return {
        error:
          portalType === 'admin'
            ? 'No admin account found for this email. Use Create New Admin to register an administrator.'
            : 'No staff account found for this email. Ask Principal / HR Admin to add you in Staff Directory first.',
      };
    }

    const roleErr = validatePortalRole(matched.role, portalType);
    if (roleErr) {
      return { error: roleErr };
    }

    const storedCreds = readStaffCredentials();
    const expectedHash = storedCreds[cleanEmail];
    if (!expectedHash) {
      return {
        error: 'No password has been configured for this account yet. Ask Principal / HR Admin to set a password.',
      };
    }

    const candidateHash = await hashStaffPassword(cleanEmail, password);
    if (candidateHash !== expectedHash) {
      return {
        error: 'Incorrect password. Please verify your credentials or contact HR Admin.',
      };
    }

    const profile = employeeToProfile(matched);
    setUser(profile);
    localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(profile));
    return {};
  };

  const sendPhoneOtp = async (phone: string): Promise<{ error?: string }> => {
    const digits10 = normalizeTenDigitPhone(phone);
    const normalized = phone.startsWith('+') ? phone : `+91${digits10}`;
    if (isSupabaseConfigured && supabase) {
      const { error } = await supabase.auth.signInWithOtp({ phone: normalized });
      return error ? { error: error.message } : {};
    }
    return {
      error: 'SMS OTP requires a configured Supabase Phone Auth provider. Please sign in with Email & Password.',
    };
  };

  const verifyPhoneOtp = async (
    phone: string,
    token: string,
    portalType?: AuthPortalType
  ): Promise<{ error?: string }> => {
    const digits10 = normalizeTenDigitPhone(phone);
    const normalized = phone.startsWith('+') ? phone : `+91${digits10}`;
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase.auth.verifyOtp({
        phone: normalized,
        token,
        type: 'sms',
      });
      if (error) return { error: error.message };
      if (data.user) {
        const resolved = await resolveSupabaseUserProfile(data.user);
        const roleErr = validatePortalRole(resolved.role, portalType);
        if (roleErr) {
          await supabase.auth.signOut();
          return { error: roleErr };
        }
        setUser(resolved);
      }
      return {};
    }

    return {
      error: 'SMS OTP requires a configured Supabase Phone Auth provider. Please sign in with Email & Password.',
    };
  };

  const provisionStaffLogin = async (
    payload: ProvisionStaffLoginPayload
  ): Promise<{ error?: string; mode?: ProvisionMode }> => {
    const cleanEmail = payload.email.trim().toLowerCase();

    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase.functions.invoke('invite-staff', {
        body: {
          ...payload,
          email: cleanEmail,
        },
      });

      if (!error) {
        if (data && typeof data === 'object' && 'error' in data && data.error) {
          return { error: String(data.error) };
        }
        const mode: ProvisionMode =
          data && typeof data === 'object' && 'mode' in data && data.mode === 'created'
            ? 'created'
            : 'invited';
        return { mode };
      }

      const errName = (error as { name?: string }).name ?? '';
      const errMsg = error.message ?? '';
      const isEdgeFunctionUnreachable =
        errName === 'FunctionsFetchError' ||
        errName === 'FunctionsRelayError' ||
        errMsg.includes('Failed to send a request to the Edge Function') ||
        errMsg.includes('404');

      if (!isEdgeFunctionUnreachable) {
        return { error: errMsg || 'Failed to provision Supabase staff account.' };
      }

      if (!payload.password || payload.password.length < 6) {
        return {
          error:
            "The 'invite-staff' Edge Function is not deployed on Supabase yet. Enter a Temporary Password (min 6 chars) to create the staff login directly, or deploy 'invite-staff' for email invites.",
        };
      }

      const ephemeral = createEphemeralSupabaseClient();
      if (!ephemeral) {
        return { error: 'Supabase client is not initialized.' };
      }

      const { data: signUpData, error: signUpErr } = await ephemeral.auth.signUp({
        email: cleanEmail,
        password: payload.password,
        options: {
          data: {
            full_name: payload.fullName.trim(),
            role: payload.role,
          },
        },
      });

      if (signUpErr) {
        return {
          error: `Could not create staff login (${signUpErr.message}). Deploy the 'invite-staff' Edge Function for direct Admin provisioning.`,
        };
      }

      if (!signUpData.user) {
        return { error: 'Supabase did not return a user record for this staff member.' };
      }

      if (Array.isArray(signUpData.user.identities) && signUpData.user.identities.length === 0) {
        return { error: 'A Supabase Auth user with this email already exists.' };
      }

      const digits10 = normalizeTenDigitPhone(payload.phone);
      const e164Phone = digits10.length === 10 ? `+91${digits10}` : null;

      await supabase
        .from('profiles')
        .upsert(
          {
            id: signUpData.user.id,
            email: cleanEmail,
            phone: e164Phone,
            full_name: payload.fullName.trim(),
            role: payload.role,
          },
          { onConflict: 'id' }
        );

      if (payload.employeeCode) {
        await supabase.from('employees').upsert(
          {
            profile_id: signUpData.user.id,
            employee_code: payload.employeeCode.trim(),
            full_name: payload.fullName.trim(),
            email: cleanEmail,
            phone: digits10 || payload.phone,
            gender: payload.gender ?? 'Female',
            dob: payload.dob ?? '1990-01-01',
            address: '',
            aadhaar_masked: payload.aadhaarMasked ?? 'XXXX-XXXX-0000',
            pan_number: payload.panNumber || null,
            qualification: payload.qualification || null,
            department_id: toUuidOrNull(payload.departmentId),
            designation_id: toUuidOrNull(payload.designationId),
            shift_id: toUuidOrNull(payload.shiftId),
            category: payload.category ?? 'teaching',
            joining_date: payload.joiningDate ?? new Date().toISOString().slice(0, 10),
            ugc_pay_scale: payload.ugcPayScale || null,
            status: 'active',
          },
          { onConflict: 'email' }
        );
      }

      return { mode: signUpData.session ? 'created' : 'created_confirm_email' };
    }

    if (payload.password && payload.password.length >= 6) {
      const creds = readStaffCredentials();
      creds[cleanEmail] = await hashStaffPassword(cleanEmail, payload.password);
      localStorage.setItem(STAFF_CREDS_KEY, JSON.stringify(creds));
    }
    return { mode: 'local' };
  };

  const registerAdminAccount = async (
    emp: Employee,
    password: string
  ): Promise<{ error?: string; message?: string }> => {
    const cleanEmail = emp.email.trim().toLowerCase();

    if (isSupabaseConfigured && supabase) {
      const { data: signUpData, error: signUpErr } = await supabase.auth.signUp({
        email: cleanEmail,
        password,
        options: {
          data: {
            full_name: emp.fullName.trim(),
            role: emp.role,
          },
        },
      });
      if (signUpErr) return { error: signUpErr.message };
      if (!signUpData.user) {
        return { error: 'Unable to create administrator account.' };
      }
      if (Array.isArray(signUpData.user.identities) && signUpData.user.identities.length === 0) {
        return { error: 'An account with this email already exists. Please use Admin Sign In.' };
      }

      const digits10 = normalizeTenDigitPhone(emp.phone);
      const e164Phone = digits10.length === 10 ? `+91${digits10}` : null;

      await supabase.from('profiles').upsert(
        {
          id: signUpData.user.id,
          email: cleanEmail,
          phone: e164Phone,
          full_name: emp.fullName.trim(),
          role: emp.role,
        },
        { onConflict: 'id' }
      );

      await supabase.from('employees').upsert(
        {
          profile_id: signUpData.user.id,
          employee_code: emp.employeeCode,
          full_name: emp.fullName.trim(),
          email: cleanEmail,
          phone: digits10 || emp.phone,
          gender: emp.gender,
          dob: emp.dob || '1980-01-01',
          address: emp.address || '',
          aadhaar_masked: emp.aadhaarMasked,
          department_id: toUuidOrNull(emp.departmentId),
          designation_id: toUuidOrNull(emp.designationId),
          shift_id: toUuidOrNull(emp.shiftId),
          category: emp.category,
          joining_date: emp.joiningDate,
          ugc_pay_scale: emp.ugcPayScale,
          status: 'active',
        },
        { onConflict: 'email' }
      );

      if (signUpData.session) {
        const resolved = await resolveSupabaseUserProfile(signUpData.user);
        setUser(resolved);
        return {};
      }
      return {
        message: 'Admin account created. Confirm your email link, then sign in on the Admin Sign In tab.',
      };
    }

    const existing = getLiveEmployees().some((e) => e.email.trim().toLowerCase() === cleanEmail);
    if (existing) {
      return { error: 'An account with this email already exists. Please use Admin Sign In.' };
    }

    const creds = readStaffCredentials();
    creds[cleanEmail] = await hashStaffPassword(cleanEmail, password);
    localStorage.setItem(STAFF_CREDS_KEY, JSON.stringify(creds));

    const profile = employeeToProfile(emp);
    setUser(profile);
    localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(profile));
    return {};
  };

  const completeInitialAdminLogin = async (emp: Employee, password: string) => {
    const cleanEmail = emp.email.trim().toLowerCase();
    const creds = readStaffCredentials();
    creds[cleanEmail] = await hashStaffPassword(cleanEmail, password);
    localStorage.setItem(STAFF_CREDS_KEY, JSON.stringify(creds));

    const profile = employeeToProfile(emp);
    setUser(profile);
    localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(profile));
  };

  const setLanguage = (lang: LanguageCode) => {
    if (!user) return;
    const updated = { ...user, preferredLanguage: lang };
    setUser(updated);
    if (!isSupabaseConfigured) {
      localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(updated));
    } else if (supabase) {
      supabase.from('profiles').update({ preferred_language: lang }).eq('id', user.id);
    }
  };

  const logout = async () => {
    if (isSupabaseConfigured && supabase) {
      await supabase.auth.signOut();
    }
    localStorage.removeItem(AUTH_STORAGE_KEY);
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isSupabaseMode: isSupabaseConfigured,
        signInWithEmail,
        sendPhoneOtp,
        verifyPhoneOtp,
        provisionStaffLogin,
        registerAdminAccount,
        completeInitialAdminLogin,
        setLanguage,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
