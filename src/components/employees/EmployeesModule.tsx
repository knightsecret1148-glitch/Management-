import React, { useState } from 'react';
import {
  Award,
  Building2,
  Download,
  Edit3,
  FileText,
  KeyRound,
  Network,
  Plus,
  Search,
  Trash2,
  Upload,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useHRStore } from '../../context/HRStoreContext';
import { useAuth } from '../../hooks/useAuth';
import { parseEmployeeImportFile } from '../../lib/exportUtils';
import { supabase } from '../../lib/supabase';
import { employeeSchema } from '../../lib/validation';
import { Employee, EmployeeDocument, EmployeeStatus, StaffCategory, UserRole } from '../../types/hr';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { useToast } from '../common/Toast';

export const EmployeesModule: React.FC = () => {
  const { user, provisionStaffLogin, isSupabaseMode } = useAuth();
  const {
    settings,
    employees,
    departments,
    designations,
    shifts,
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
  } = useHRStore();
  const { showToast } = useToast();

  const [tab, setTab] = useState<'directory' | 'orgchart' | 'departments' | 'designations' | 'import'>('directory');
  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [selectedEmployee, setSelectedEmployee] = useState<Employee | null>(null);
  const [editingEmployee, setEditingEmployee] = useState<Employee | null>(null);
  const [confirmRemoveEmp, setConfirmRemoveEmp] = useState<Employee | null>(null);
  const [confirmRemoveExtra, setConfirmRemoveExtra] = useState<
    | { type: 'department'; id: string; label: string }
    | { type: 'designation'; id: string; label: string }
    | { type: 'doc'; employeeId: string; id: string; label: string }
    | null
  >(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [uploadDocType, setUploadDocType] = useState<EmployeeDocument['docType']>('Degree Certificate');

  // Bulk import preview state
  const [importPreview, setImportPreview] = useState<
    Array<{ row: Record<string, string>; valid: boolean; error?: string }>
  >([]);

  const [savingStaff, setSavingStaff] = useState(false);

  // New employee form state
  const [form, setForm] = useState({
    employeeCode: `EMP-${String(employees.length + 1).padStart(3, '0')}`,
    fullName: '',
    email: '',
    phone: '',
    gender: 'Female' as 'Male' | 'Female' | 'Other',
    dob: '1990-01-01',
    address: '',
    aadhaarLast4: '',
    panNumber: '',
    bankAccountNumber: '',
    bankIfsc: '',
    bankName: '',
    uanNumber: '',
    qualification: '',
    departmentId: departments[0]?.id ?? '',
    designationId: designations[0]?.id ?? '',
    shiftId: shifts[0]?.id ?? '',
    category: 'teaching' as StaffCategory,
    role: 'teaching_staff' as UserRole,
    initialPassword: '',
    joiningDate: new Date().toISOString().slice(0, 10),
    ugcPayScale: 'Level 10 (Rs 57,700 - 1,82,400)',
  });

  // New department state
  const [newDept, setNewDept] = useState({
    code: '',
    name: '',
    stream: 'Science' as 'Arts' | 'Science' | 'Commerce' | 'Administration',
  });

  // New designation state
  const [newDesig, setNewDesig] = useState({
    title: '',
    category: 'teaching' as StaffCategory,
    ugcPayLevel: 'Academic Level 10',
  });

  if (!user) return null;
  const isAdminOrHr = user.role === 'super_admin' || user.role === 'hr_admin';
  const myEmp = employees.find(
    (e) => e.id === user.employeeId || e.email.trim().toLowerCase() === user.email.trim().toLowerCase()
  );
  const isSelf = (emp: Employee) =>
    emp.id === myEmp?.id || emp.email.trim().toLowerCase() === user.email.trim().toLowerCase();

  const visibleEmployees = employees.filter((e) => {
    if (user.role === 'hod' && myEmp && e.departmentId !== myEmp.departmentId) return false;
    if (deptFilter !== 'all' && e.departmentId !== deptFilter) return false;
    if (categoryFilter !== 'all' && e.category !== categoryFilter) return false;
    if (
      search &&
      !e.fullName.toLowerCase().includes(search.toLowerCase()) &&
      !e.employeeCode.toLowerCase().includes(search.toLowerCase())
    ) {
      return false;
    }
    return true;
  });

  const handleCreateEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = employeeSchema.safeParse(form);
    if (!parsed.success) {
      showToast(parsed.error.issues[0]?.message ?? 'Invalid employee fields', 'error');
      return;
    }

    const tempPassword = form.initialPassword.trim();
    if (!isSupabaseMode && tempPassword.length < 6) {
      showToast('Set a temporary login password (min 6 characters) for the new staff member.', 'error');
      return;
    }
    if (tempPassword.length > 0 && tempPassword.length < 6) {
      showToast('Temporary login password must be at least 6 characters.', 'error');
      return;
    }

    const cleanEmail = form.email.trim().toLowerCase();
    if (employees.some((emp) => emp.email.trim().toLowerCase() === cleanEmail)) {
      showToast('An employee with this institutional email already exists.', 'error');
      return;
    }

    setSavingStaff(true);
    const aadhaarMasked = form.aadhaarLast4.trim()
      ? `XXXX-XXXX-${form.aadhaarLast4.trim().slice(-4).padStart(4, '0')}`
      : 'XXXX-XXXX-0000';
    const provResult = await provisionStaffLogin({
      email: cleanEmail,
      phone: form.phone.trim(),
      fullName: form.fullName.trim(),
      role: form.role,
      password: tempPassword || undefined,
      employeeCode: form.employeeCode.trim(),
      departmentId: form.departmentId,
      designationId: form.designationId,
      shiftId: form.shiftId,
      category: form.category,
      joiningDate: form.joiningDate,
      ugcPayScale: form.ugcPayScale,
      panNumber: form.panNumber,
      aadhaarMasked,
      qualification: form.qualification,
      gender: form.gender,
      dob: form.dob,
    });
    setSavingStaff(false);

    if (provResult.error) {
      showToast(provResult.error, 'error');
      return;
    }

    const newEmp: Employee = {
      id: `emp-${Date.now()}`,
      employeeCode: form.employeeCode.trim(),
      fullName: form.fullName.trim(),
      gender: form.gender,
      dob: form.dob,
      phone: form.phone.trim(),
      email: cleanEmail,
      address: form.address.trim(),
      aadhaarMasked,
      panNumber: form.panNumber,
      bankAccountNumber: form.bankAccountNumber.trim(),
      bankIfsc: form.bankIfsc.trim(),
      bankName: form.bankName.trim(),
      uanNumber: form.uanNumber,
      qualification: form.qualification,
      designationId: form.designationId,
      departmentId: form.departmentId,
      shiftId: form.shiftId,
      category: form.category,
      joiningDate: form.joiningDate,
      ugcPayScale: form.ugcPayScale,
      status: 'active',
      role: form.role,
      documents: [],
    };
    addEmployee(newEmp, user.fullName, user.role);
    setShowAddModal(false);
    setForm((prev) => ({
      ...prev,
      employeeCode: `EMP-${String(employees.length + 2).padStart(3, '0')}`,
      fullName: '',
      email: '',
      phone: '',
      panNumber: '',
      initialPassword: '',
    }));
    const successMsg =
      provResult.mode === 'invited'
        ? `Added ${newEmp.fullName}. Password setup invite sent to ${newEmp.email}.`
        : provResult.mode === 'created_confirm_email'
        ? `Added ${newEmp.fullName}. Confirmation link sent to ${newEmp.email} — once confirmed, they can sign in with their temporary password.`
        : `Added ${newEmp.fullName}. They can sign in right away using Email + temporary password.`;
    showToast(successMsg, 'success');
  };

  const handleBulkFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const rows = await parseEmployeeImportFile(file);
      const checked = rows.map((row) => {
        const valid = Boolean(row.fullName && row.email && row.employeeCode);
        return {
          row,
          valid,
          error: valid ? undefined : 'Missing required employeeCode, fullName, or email column',
        };
      });
      setImportPreview(checked);
    } catch {
      showToast('Failed to parse Excel/CSV file.', 'error');
    }
  };

  const confirmBulkImport = async () => {
    const validRoles: UserRole[] = ['super_admin', 'hr_admin', 'hod', 'teaching_staff', 'non_teaching_staff'];
    const validOnes = importPreview.filter((p) => p.valid).map((p, idx) => {
      const category = (p.row.category as StaffCategory) || 'teaching';
      const csvRole = p.row.role as UserRole | undefined;
      const role: UserRole =
        csvRole && validRoles.includes(csvRole)
          ? csvRole
          : category === 'non_teaching'
          ? 'non_teaching_staff'
          : 'teaching_staff';
      return {
        id: `emp-imp-${Date.now()}-${idx}`,
        employeeCode: p.row.employeeCode,
        fullName: p.row.fullName,
        gender: (p.row.gender as Employee['gender']) || 'Female',
        dob: p.row.dob || '1990-01-01',
        phone: p.row.phone || '',
        email: p.row.email.trim().toLowerCase(),
        address: p.row.address || '',
        aadhaarMasked: 'XXXX-XXXX-0000',
        panNumber: p.row.panNumber || '',
        bankAccountNumber: p.row.bankAccountNumber || '',
        bankIfsc: p.row.bankIfsc || '',
        bankName: p.row.bankName || '',
        qualification: p.row.qualification || '',
        designationId: designations[0]?.id ?? '',
        departmentId: departments[0]?.id ?? '',
        shiftId: shifts[0]?.id ?? '',
        category,
        joiningDate: p.row.joiningDate || new Date().toISOString().slice(0, 10),
        ugcPayScale: p.row.ugcPayScale || 'Level 10',
        status: 'active' as const,
        role,
        documents: [],
      };
    });
    if (validOnes.length === 0) return;

    let provisionedCount = 0;
    const validPreviewRows = importPreview.filter((p) => p.valid);
    if (isSupabaseMode) {
      for (let idx = 0; idx < validOnes.length; idx++) {
        const emp = validOnes[idx];
        const sourceRow = validPreviewRows[idx]?.row;
        const res = await provisionStaffLogin({
          email: emp.email,
          phone: emp.phone,
          fullName: emp.fullName,
          role: emp.role,
          password: sourceRow?.password || sourceRow?.temporaryPassword || undefined,
          employeeCode: emp.employeeCode,
          departmentId: emp.departmentId,
          designationId: emp.designationId,
          shiftId: emp.shiftId,
          category: emp.category,
          joiningDate: emp.joiningDate,
          ugcPayScale: emp.ugcPayScale,
          panNumber: emp.panNumber,
          aadhaarMasked: emp.aadhaarMasked,
          qualification: emp.qualification,
          gender: emp.gender,
          dob: emp.dob,
        });
        if (!res.error) provisionedCount++;
      }
    }

    bulkImportEmployees(validOnes, user.fullName, user.role);
    setImportPreview([]);
    setTab('directory');
    showToast(
      isSupabaseMode
        ? provisionedCount === validOnes.length
          ? `Imported ${validOnes.length} employee(s) and provisioned Supabase logins.`
          : `Imported ${validOnes.length} employee(s) (${provisionedCount} Auth logins provisioned). Include a 'password' column or deploy 'invite-staff' to send invites.`
        : `Imported ${validOnes.length} employee(s). They can sign in via Phone OTP or Email.`,
      'success'
    );
  };

  return (
    <div className="space-y-6">
      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-zinc-100 dark:bg-zinc-800 rounded-xl overflow-x-auto">
          {[
            { id: 'directory', label: 'Staff Directory', icon: Users },
            { id: 'orgchart', label: 'Org Chart', icon: Network },
            { id: 'departments', label: 'Departments', icon: Building2 },
            { id: 'designations', label: 'Designations', icon: Award },
            ...(isAdminOrHr ? [{ id: 'import', label: 'Bulk Import', icon: Upload }] : []),
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id as typeof tab)}
                className={`px-3.5 py-2 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                  tab === item.id
                    ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-stone-100 shadow-xs'
                    : 'text-zinc-600 dark:text-zinc-400'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>

        {isAdminOrHr && (
          <button
            onClick={() => setShowAddModal(true)}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-[#0A0A0C] hover:bg-zinc-800 text-[#F4F2F0] dark:bg-[#F4F2F0] dark:hover:bg-white dark:text-[#0A0A0C] text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
          >
            <UserPlus className="w-4 h-4" />
            Add Staff Member
          </button>
        )}
      </div>

      {/* DIRECTORY TAB */}
      {tab === 'directory' && (
        <div className="rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-5 space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by name or employee code..."
                className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 pl-9 pr-3 py-2 text-xs"
              />
            </div>
            <select
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value)}
              className="rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-xs"
            >
              <option value="all">All Departments</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>{d.name}</option>
              ))}
            </select>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-xs"
            >
              <option value="all">All Categories</option>
              <option value="teaching">Teaching</option>
              <option value="non_teaching">Non-Teaching</option>
              <option value="visiting">Visiting</option>
              <option value="contractual">Contractual</option>
            </select>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-zinc-200 dark:border-zinc-800 text-zinc-500">
                <tr>
                  <th className="py-2.5 pr-3 font-medium">Employee</th>
                  <th className="py-2.5 px-3 font-medium">Department &amp; Role</th>
                  <th className="py-2.5 px-3 font-medium">UGC Pay Scale</th>
                  <th className="py-2.5 px-3 font-medium">PAN / Aadhaar</th>
                  <th className="py-2.5 pl-3 text-right font-medium">Locker &amp; Profile</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {visibleEmployees.map((emp) => {
                  const dept = departments.find((d) => d.id === emp.departmentId);
                  const desig = designations.find((d) => d.id === emp.designationId);
                  return (
                    <tr key={emp.id} className="hover:bg-zinc-50/70 dark:hover:bg-zinc-800/40">
                      <td className="py-3 pr-3">
                        <div className="flex items-center gap-3">
                          {emp.photoUrl ? (
                            <img
                              src={emp.photoUrl}
                              alt={emp.fullName}
                              className="w-9 h-9 rounded-xl object-cover shrink-0"
                              referrerPolicy="no-referrer"
                            />
                          ) : (
                            <div className="w-9 h-9 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-stone-100 flex items-center justify-center font-semibold shrink-0">
                              {emp.fullName.slice(0, 2).toUpperCase()}
                            </div>
                          )}
                          <div>
                            <div className="font-semibold text-zinc-900 dark:text-stone-100">{emp.fullName}</div>
                            <div className="text-[11px] text-zinc-500 font-mono-nums">
                              {emp.employeeCode} · {emp.phone}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="text-zinc-800 dark:text-zinc-200">{desig?.title}</div>
                        <div className="text-[11px] text-zinc-500">{dept?.name} · {emp.category.replace('_', ' ')}</div>
                      </td>
                      <td className="py-3 px-3 text-zinc-700 dark:text-zinc-300">{emp.ugcPayScale}</td>
                      <td className="py-3 px-3 font-mono-nums text-zinc-600 dark:text-zinc-400">
                        <div>{emp.panNumber}</div>
                        <div className="text-[11px]">{emp.aadhaarMasked}</div>
                      </td>
                      <td className="py-3 pl-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {isAdminOrHr && (
                            <button
                              onClick={() => setEditingEmployee(emp)}
                              className="px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800 inline-flex items-center gap-1"
                            >
                              <Edit3 className="w-3 h-3" /> Edit
                            </button>
                          )}
                          <button
                            onClick={() => setSelectedEmployee(emp)}
                            className="px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800"
                          >
                            View ({emp.documents.length} docs)
                          </button>
                          {isAdminOrHr && !isSelf(emp) && (
                            <button
                              type="button"
                              onClick={() => setConfirmRemoveEmp(emp)}
                              className="px-2.5 py-1.5 rounded-lg border border-rose-200 dark:border-rose-900/60 text-rose-600 dark:text-rose-400 text-xs font-medium hover:bg-rose-50 dark:hover:bg-rose-950/40 inline-flex items-center gap-1"
                              title={`Remove ${emp.fullName}`}
                            >
                              <Trash2 className="w-3 h-3" /> Remove
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ORG CHART TAB */}
      {tab === 'orgchart' && (
        <div className="rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-6 space-y-6">
          <div className="max-w-sm mx-auto rounded-xl bg-[#0A0A0C] text-[#F4F2F0] border border-zinc-800/80 p-4 text-center">
            <div className="text-xs text-zinc-400">Head of Institution</div>
            <div className="text-sm font-semibold mt-0.5">
              {employees.find((e) => e.role === 'super_admin')?.fullName ?? 'Not Assigned'}
            </div>
            <div className="text-[11px] text-zinc-300">Principal · {settings.collegeName}</div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {departments.map((dept) => {
              const hod = employees.find(
                (e) => e.id === dept.hodEmployeeId || (e.departmentId === dept.id && e.role === 'hod')
              );
              const members = employees.filter((e) => e.departmentId === dept.id && e.id !== hod?.id);
              return (
                <div key={dept.id} className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
                  <div>
                    <div className="text-[11px] text-zinc-500 dark:text-zinc-400 font-medium">{dept.stream} · {dept.code}</div>
                    <div className="text-sm font-semibold text-zinc-900 dark:text-stone-100">{dept.name}</div>
                  </div>
                  {hod && (
                    <div className="text-xs bg-zinc-50 dark:bg-zinc-800/60 rounded-lg p-2.5">
                      <span className="font-semibold">{hod.fullName}</span> · HOD
                    </div>
                  )}
                  <div className="space-y-1.5">
                    {members.map((m) => (
                      <div key={m.id} className="text-xs text-zinc-600 dark:text-zinc-400 flex justify-between">
                        <span>{m.fullName}</span>
                        <span className="font-mono-nums text-[11px]">{m.employeeCode}</span>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* DEPARTMENTS TAB */}
      {tab === 'departments' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-5 space-y-3">
            <h3 className="text-sm font-semibold">Academic &amp; Administrative Departments</h3>
            <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
              {departments.map((d) => {
                const count = employees.filter((e) => e.departmentId === d.id).length;
                return (
                  <div key={d.id} className="py-3 flex items-center justify-between text-xs gap-2">
                    <div>
                      <div className="font-semibold text-zinc-900 dark:text-stone-100">{d.name}</div>
                      <div className="text-zinc-500">{d.code} · {d.stream} Stream</div>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-mono-nums text-zinc-600 dark:text-zinc-400">
                        {count} staff
                      </span>
                      {isAdminOrHr && count === 0 && (
                        <button
                          type="button"
                          onClick={() => setConfirmRemoveExtra({ type: 'department', id: d.id, label: d.name })}
                          className="px-2 py-1 rounded-lg border border-rose-200 dark:border-rose-900/60 text-rose-600 dark:text-rose-400 text-[11px] font-medium hover:bg-rose-50 dark:hover:bg-rose-950/40 inline-flex items-center gap-1"
                        >
                          <Trash2 className="w-3 h-3" /> Remove
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {isAdminOrHr && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newDept.code || !newDept.name) return;
                addDepartment(
                  { id: `dept-${Date.now()}`, ...newDept },
                  user.fullName,
                  user.role
                );
                setNewDept({ code: '', name: '', stream: 'Science' });
                showToast('Department added.', 'success');
              }}
              className="lg:col-span-5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-5 space-y-3 h-fit"
            >
              <h3 className="text-sm font-semibold">Add Department</h3>
              <input
                type="text"
                required
                placeholder="Code (e.g. SCI-BIO)"
                value={newDept.code}
                onChange={(e) => setNewDept((p) => ({ ...p, code: e.target.value.toUpperCase() }))}
                className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-xs"
              />
              <input
                type="text"
                required
                placeholder="Department Name"
                value={newDept.name}
                onChange={(e) => setNewDept((p) => ({ ...p, name: e.target.value }))}
                className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-xs"
              />
              <select
                value={newDept.stream}
                onChange={(e) => setNewDept((p) => ({ ...p, stream: e.target.value as typeof newDept.stream }))}
                className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-xs"
              >
                <option value="Arts">Arts</option>
                <option value="Science">Science</option>
                <option value="Commerce">Commerce</option>
                <option value="Administration">Administration</option>
              </select>
              <button
                type="submit"
                className="w-full min-h-[40px] rounded-xl bg-[#0A0A0C] hover:bg-zinc-800 text-[#F4F2F0] dark:bg-[#F4F2F0] dark:hover:bg-white dark:text-[#0A0A0C] text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors"
              >
                <Plus className="w-4 h-4" /> Create Department
              </button>
            </form>
          )}
        </div>
      )}

      {/* DESIGNATIONS TAB */}
      {tab === 'designations' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-5 space-y-3">
            <h3 className="text-sm font-semibold">Academic &amp; Administrative Designations</h3>
            <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
              {designations.map((d) => {
                const count = employees.filter((e) => e.designationId === d.id).length;
                return (
                  <div key={d.id} className="py-3 flex items-center justify-between text-xs gap-2">
                    <div>
                      <div className="font-semibold text-zinc-900 dark:text-stone-100">{d.title}</div>
                      <div className="text-zinc-500 capitalize">
                        {d.category.replace('_', ' ')} · {d.ugcPayLevel}
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-mono-nums text-zinc-600 dark:text-zinc-400">
                        {count} staff
                      </span>
                      {isAdminOrHr && count === 0 && (
                        <button
                          type="button"
                          onClick={() => setConfirmRemoveExtra({ type: 'designation', id: d.id, label: d.title })}
                          className="px-2 py-1 rounded-lg border border-rose-200 dark:border-rose-900/60 text-rose-600 dark:text-rose-400 text-[11px] font-medium hover:bg-rose-50 dark:hover:bg-rose-950/40 inline-flex items-center gap-1"
                        >
                          <Trash2 className="w-3 h-3" /> Remove
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {isAdminOrHr && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newDesig.title.trim()) return;
                addDesignation(
                  {
                    id: `des-${Date.now()}`,
                    title: newDesig.title.trim(),
                    category: newDesig.category,
                    ugcPayLevel: newDesig.ugcPayLevel.trim() || 'Institutional Scale',
                  },
                  user.fullName,
                  user.role
                );
                setNewDesig({ title: '', category: 'teaching', ugcPayLevel: 'Academic Level 10' });
                showToast('Designation added.', 'success');
              }}
              className="lg:col-span-5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-5 space-y-3 h-fit"
            >
              <h3 className="text-sm font-semibold">Add Designation</h3>
              <input
                type="text"
                required
                placeholder="Designation Title (e.g. Lab Attendant / Dean)"
                value={newDesig.title}
                onChange={(e) => setNewDesig((p) => ({ ...p, title: e.target.value }))}
                className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-xs"
              />
              <select
                value={newDesig.category}
                onChange={(e) => setNewDesig((p) => ({ ...p, category: e.target.value as StaffCategory }))}
                className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-xs"
              >
                <option value="teaching">Teaching</option>
                <option value="non_teaching">Non-Teaching</option>
                <option value="visiting">Visiting</option>
                <option value="contractual">Contractual</option>
              </select>
              <input
                type="text"
                required
                placeholder="UGC / Pay Level (e.g. Academic Level 11)"
                value={newDesig.ugcPayLevel}
                onChange={(e) => setNewDesig((p) => ({ ...p, ugcPayLevel: e.target.value }))}
                className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-xs"
              />
              <button
                type="submit"
                className="w-full min-h-[40px] rounded-xl bg-[#0A0A0C] hover:bg-zinc-800 text-[#F4F2F0] dark:bg-[#F4F2F0] dark:hover:bg-white dark:text-[#0A0A0C] text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors"
              >
                <Plus className="w-4 h-4" /> Create Designation
              </button>
            </form>
          )}
        </div>
      )}

      {/* BULK IMPORT TAB */}
      {tab === 'import' && (
        <div className="rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-6 space-y-4">
          <h3 className="text-sm font-semibold">Bulk Import Staff from Excel / CSV</h3>
          <p className="text-xs text-zinc-500">
            Upload an `.xlsx` or `.csv` file with columns: <code className="font-mono-nums">employeeCode, fullName, email, phone, qualification, category</code>.
          </p>
          <input
            type="file"
            accept=".xlsx,.xls,.csv"
            onChange={handleBulkFile}
            className="block text-xs text-zinc-600 dark:text-zinc-400 file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-medium file:bg-[#0A0A0C] file:text-[#F4F2F0] dark:file:bg-[#F4F2F0] dark:file:text-[#0A0A0C]"
          />

          {importPreview.length > 0 && (
            <div className="space-y-3">
              <div className="text-xs font-semibold">
                Validation Preview ({importPreview.filter((p) => p.valid).length} valid / {importPreview.length} rows)
              </div>
              <div className="max-h-60 overflow-y-auto border border-zinc-200 dark:border-zinc-800 rounded-xl divide-y divide-zinc-100 dark:divide-zinc-800">
                {importPreview.map((item, idx) => (
                  <div key={idx} className="p-2.5 text-xs flex justify-between">
                    <span>
                      {item.row.employeeCode} · {item.row.fullName} · {item.row.email}
                    </span>
                    <span className={item.valid ? 'text-emerald-700 dark:text-emerald-400 font-medium' : 'text-rose-600'}>
                      {item.valid ? 'Valid' : item.error}
                    </span>
                  </div>
                ))}
              </div>
              <button
                onClick={confirmBulkImport}
                className="px-4 py-2 rounded-xl bg-[#0A0A0C] hover:bg-zinc-800 text-[#F4F2F0] dark:bg-[#F4F2F0] dark:hover:bg-white dark:text-[#0A0A0C] text-xs font-medium transition-colors"
              >
                Confirm Import
              </button>
            </div>
          )}
        </div>
      )}

      {/* EMPLOYEE PROFILE & DOCUMENT LOCKER MODAL */}
      {selectedEmployee && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 p-4">
          <div className="w-full max-w-2xl rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-6 max-h-[90vh] overflow-y-auto space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold">{selectedEmployee.fullName}</h3>
                <p className="text-xs text-zinc-500">
                  {selectedEmployee.employeeCode} · {selectedEmployee.qualification} · Joined {selectedEmployee.joiningDate}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {isAdminOrHr && !isSelf(selectedEmployee) && (
                  <button
                    type="button"
                    onClick={() => setConfirmRemoveEmp(selectedEmployee)}
                    className="px-2.5 py-1.5 rounded-lg border border-rose-200 dark:border-rose-900/60 text-rose-600 dark:text-rose-400 text-xs font-medium hover:bg-rose-50 dark:hover:bg-rose-950/40 inline-flex items-center gap-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Remove Staff
                  </button>
                )}
                <button onClick={() => setSelectedEmployee(null)} className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800">
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs border-y border-zinc-100 dark:border-zinc-800 py-4">
              <div><span className="text-zinc-500">Login Email:</span> {selectedEmployee.email}</div>
              <div><span className="text-zinc-500">Login Mobile (OTP):</span> {selectedEmployee.phone}</div>
              <div><span className="text-zinc-500">Portal Access Role:</span> <span className="font-medium capitalize">{selectedEmployee.role.replace('_', ' ')}</span></div>
              <div><span className="text-zinc-500">Assigned Shift:</span> {shifts.find((s) => s.id === selectedEmployee.shiftId)?.name ?? 'General Shift'}</div>
              <div><span className="text-zinc-500">Employment Status:</span> <span className="font-medium capitalize">{selectedEmployee.status.replace('_', ' ')}</span></div>
              <div><span className="text-zinc-500">PAN:</span> <span className="font-mono-nums">{selectedEmployee.panNumber || 'NA'}</span></div>
              <div><span className="text-zinc-500">Aadhaar:</span> <span className="font-mono-nums">{selectedEmployee.aadhaarMasked}</span></div>
              <div><span className="text-zinc-500">Bank:</span> {selectedEmployee.bankName} ({selectedEmployee.bankIfsc})</div>
              <div><span className="text-zinc-500">UAN / ESI:</span> <span className="font-mono-nums">{selectedEmployee.uanNumber || 'NA'} / {selectedEmployee.esiNumber || 'NA'}</span></div>
            </div>

            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
                  Private Document Locker
                </h4>
                {isAdminOrHr && (
                  <div className="flex items-center gap-2">
                    <select
                      value={uploadDocType}
                      onChange={(e) => setUploadDocType(e.target.value as EmployeeDocument['docType'])}
                      className="rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-2.5 py-1.5 text-xs"
                    >
                      <option value="Appointment Letter">Appointment Letter</option>
                      <option value="Degree Certificate">Degree Certificate</option>
                      <option value="ID Proof">ID Proof</option>
                      <option value="NET/SET/PhD">NET/SET/PhD</option>
                      <option value="Other">Other</option>
                    </select>
                    <label className="cursor-pointer px-3 py-1.5 rounded-lg bg-[#0A0A0C] hover:bg-zinc-800 text-[#F4F2F0] dark:bg-[#F4F2F0] dark:hover:bg-white dark:text-[#0A0A0C] text-xs font-medium transition-colors">
                      Upload Document
                      <input
                        type="file"
                        className="hidden"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          let dataUrl: string | undefined;
                          if (file.size <= 1_500_000) {
                            dataUrl = await new Promise<string | undefined>((resolve) => {
                              const reader = new FileReader();
                              reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : undefined);
                              reader.onerror = () => resolve(undefined);
                              reader.readAsDataURL(file);
                            });
                          }
                          const storagePath = `employee-docs/${selectedEmployee.id}/${Date.now()}_${file.name}`;
                          if (isSupabaseMode && supabase) {
                            try {
                              await supabase.storage.from('employee-docs').upload(storagePath, file, { upsert: true });
                            } catch {
                              // Keep local fallback copy if storage bucket policies/bucket aren't initialized
                            }
                          }
                          const doc: EmployeeDocument = {
                            id: `doc-${Date.now()}`,
                            name: file.name,
                            docType: uploadDocType,
                            uploadedAt: new Date().toISOString().slice(0, 10),
                            sizeKb: Math.max(1, Math.round(file.size / 1024)),
                            storagePath,
                            dataUrl,
                          };
                          addEmployeeDoc(selectedEmployee.id, doc, user.fullName, user.role);
                          setSelectedEmployee((prev) => (prev ? { ...prev, documents: [doc, ...prev.documents] } : null));
                          showToast(`Uploaded ${file.name} (${uploadDocType}).`, 'success');
                        }}
                      />
                    </label>
                  </div>
                )}
              </div>

              {selectedEmployee.documents.length === 0 ? (
                <div className="text-xs text-zinc-500 py-4 text-center border border-dashed border-zinc-200 dark:border-zinc-700 rounded-xl">
                  No documents uploaded in private locker yet.
                </div>
              ) : (
                <div className="divide-y divide-zinc-100 dark:divide-zinc-800 border border-zinc-200 dark:border-zinc-800 rounded-xl">
                  {selectedEmployee.documents.map((doc) => (
                    <div key={doc.id} className="p-3 flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2.5">
                        <FileText className="w-4 h-4 text-zinc-900 dark:text-stone-100" />
                        <div>
                          <div className="font-medium">{doc.name}</div>
                          <div className="text-[11px] text-zinc-500">{doc.docType} · {doc.sizeKb} KB · {doc.uploadedAt}</div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={async () => {
                            if (doc.dataUrl) {
                              const a = document.createElement('a');
                              a.href = doc.dataUrl;
                              a.download = doc.name;
                              a.click();
                              return;
                            }
                            if (isSupabaseMode && supabase) {
                              const { data } = await supabase.storage.from('employee-docs').createSignedUrl(doc.storagePath, 60);
                              if (data?.signedUrl) {
                                window.open(data.signedUrl, '_blank', 'noopener,noreferrer');
                                return;
                              }
                            }
                            const summaryBlob = new Blob(
                              [`Document Metadata\nName: ${doc.name}\nType: ${doc.docType}\nEmployee: ${selectedEmployee.fullName} (${selectedEmployee.employeeCode})\nStorage Path: ${doc.storagePath}`],
                              { type: 'text/plain' }
                            );
                            const url = URL.createObjectURL(summaryBlob);
                            const a = document.createElement('a');
                            a.href = url;
                            a.download = `${doc.name}.txt`;
                            a.click();
                            URL.revokeObjectURL(url);
                          }}
                          className="px-2.5 py-1 rounded-lg border border-zinc-200 dark:border-zinc-700 text-[11px] font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800 inline-flex items-center gap-1"
                        >
                          <Download className="w-3 h-3 text-zinc-900 dark:text-stone-100" /> Download
                        </button>
                        {isAdminOrHr && (
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmRemoveExtra({
                                type: 'doc',
                                employeeId: selectedEmployee.id,
                                id: doc.id,
                                label: doc.name,
                              })
                            }
                            className="px-2 py-1 rounded-lg border border-rose-200 dark:border-rose-900/60 text-rose-600 dark:text-rose-400 text-[11px] font-medium hover:bg-rose-50 dark:hover:bg-rose-950/40 inline-flex items-center gap-1"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ADD EMPLOYEE MODAL */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 p-4">
          <form
            onSubmit={handleCreateEmployee}
            className="w-full max-w-2xl rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-6 max-h-[90vh] overflow-y-auto space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold">Add New College Staff</h3>
              <button type="button" onClick={() => setShowAddModal(false)}><X className="w-4 h-4" /></button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <input required placeholder="Employee Code (e.g. EMP-002)" value={form.employeeCode} onChange={(e) => setForm({ ...form, employeeCode: e.target.value })} className="rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2" />
              <input required placeholder="Full Name" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} className="rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2" />
              <input required type="email" placeholder="Institutional Email (Login ID)" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2" />
              <input required placeholder="10-Digit Mobile (98... for Phone OTP)" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2" />
              <input placeholder="PAN (ABCDE1234F)" value={form.panNumber} onChange={(e) => setForm({ ...form, panNumber: e.target.value.toUpperCase() })} className="rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2" />
              <input placeholder="Qualification (e.g. Ph.D., NET)" value={form.qualification} onChange={(e) => setForm({ ...form, qualification: e.target.value })} className="rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2" />
              <select value={form.departmentId} onChange={(e) => setForm({ ...form, departmentId: e.target.value })} className="rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2">
                {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
              <select value={form.designationId} onChange={(e) => setForm({ ...form, designationId: e.target.value })} className="rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2">
                {designations.map((d) => <option key={d.id} value={d.id}>{d.title}</option>)}
              </select>
              <select
                value={form.category}
                onChange={(e) => {
                  const category = e.target.value as StaffCategory;
                  setForm((prev) => ({
                    ...prev,
                    category,
                    role:
                      prev.role === 'teaching_staff' || prev.role === 'non_teaching_staff'
                        ? category === 'non_teaching'
                          ? 'non_teaching_staff'
                          : 'teaching_staff'
                        : prev.role,
                  }));
                }}
                className="rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2"
              >
                <option value="teaching">Teaching</option>
                <option value="non_teaching">Non-Teaching</option>
                <option value="visiting">Visiting</option>
                <option value="contractual">Contractual</option>
              </select>
              <select value={form.shiftId} onChange={(e) => setForm({ ...form, shiftId: e.target.value })} className="rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2">
                {shifts.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.startTime}-{s.endTime})</option>)}
              </select>
              <input placeholder="UGC Pay Scale" value={form.ugcPayScale} onChange={(e) => setForm({ ...form, ugcPayScale: e.target.value })} className="rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2" />
            </div>

            <div className="rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800/60 p-3.5 space-y-2.5 text-xs">
              <div className="flex items-center gap-1.5 font-semibold text-zinc-900 dark:text-stone-100">
                <KeyRound className="w-3.5 h-3.5 text-zinc-900 dark:text-stone-100" />
                Portal Login Access Setup
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <select
                  value={form.role}
                  onChange={(e) => setForm({ ...form, role: e.target.value as UserRole })}
                  className="rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2"
                >
                  <option value="teaching_staff">Portal Role: Teaching Staff (Self-Service)</option>
                  <option value="non_teaching_staff">Portal Role: Non-Teaching Staff (Self-Service)</option>
                  <option value="hod">Portal Role: HOD (Department Approvals)</option>
                  <option value="hr_admin">Portal Role: HR / Office Admin</option>
                </select>
                <input
                  type="password"
                  required={!isSupabaseMode}
                  minLength={6}
                  placeholder={
                    isSupabaseMode
                      ? 'Temp Password (or leave blank to email invite)'
                      : 'Temporary Login Password (min 6 chars)'
                  }
                  value={form.initialPassword}
                  onChange={(e) => setForm({ ...form, initialPassword: e.target.value })}
                  className="rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2"
                />
              </div>
              <p className="text-[11px] text-zinc-600 dark:text-zinc-400">
                {isSupabaseMode
                  ? 'Creates their Supabase Auth user automatically (or sends an invite link if password is blank). They can also sign in with Phone OTP.'
                  : 'Once saved, this staff member can sign out and log in with this Email + Temporary Password.'}
              </p>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowAddModal(false)} className="px-4 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs">Cancel</button>
              <button
                type="submit"
                disabled={savingStaff}
                className="px-4 py-2 rounded-xl bg-[#0A0A0C] hover:bg-zinc-800 text-[#F4F2F0] dark:bg-[#F4F2F0] dark:hover:bg-white dark:text-[#0A0A0C] text-xs font-medium disabled:opacity-60 transition-colors"
              >
                {savingStaff ? 'Provisioning Login...' : 'Save & Provision Login'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* EDIT EMPLOYEE MODAL */}
      {editingEmployee && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              updateEmployee(editingEmployee, user.fullName, user.role);
              setEditingEmployee(null);
              showToast(`Updated ${editingEmployee.fullName}.`, 'success');
            }}
            className="w-full max-w-2xl rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-6 max-h-[90vh] overflow-y-auto space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold">Edit Staff Profile — {editingEmployee.employeeCode}</h3>
              <button type="button" onClick={() => setEditingEmployee(null)}><X className="w-4 h-4" /></button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <label>
                <span className="text-zinc-500">Full Name</span>
                <input required value={editingEmployee.fullName} onChange={(e) => setEditingEmployee({ ...editingEmployee, fullName: e.target.value })} className="mt-1 w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2" />
              </label>
              <label>
                <span className="text-zinc-500">Phone</span>
                <input required value={editingEmployee.phone} onChange={(e) => setEditingEmployee({ ...editingEmployee, phone: e.target.value })} className="mt-1 w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 font-mono-nums" />
              </label>
              <label>
                <span className="text-zinc-500">Department</span>
                <select value={editingEmployee.departmentId} onChange={(e) => setEditingEmployee({ ...editingEmployee, departmentId: e.target.value })} className="mt-1 w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2">
                  {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                </select>
              </label>
              <label>
                <span className="text-zinc-500">Designation</span>
                <select value={editingEmployee.designationId} onChange={(e) => setEditingEmployee({ ...editingEmployee, designationId: e.target.value })} className="mt-1 w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2">
                  {designations.map((d) => <option key={d.id} value={d.id}>{d.title}</option>)}
                </select>
              </label>
              <label>
                <span className="text-zinc-500">Assigned Shift</span>
                <select value={editingEmployee.shiftId} onChange={(e) => setEditingEmployee({ ...editingEmployee, shiftId: e.target.value })} className="mt-1 w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2">
                  {shifts.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.startTime}-{s.endTime})</option>)}
                </select>
              </label>
              <label>
                <span className="text-zinc-500">Employment Status</span>
                <select value={editingEmployee.status} onChange={(e) => setEditingEmployee({ ...editingEmployee, status: e.target.value as EmployeeStatus })} className="mt-1 w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2">
                  <option value="active">Active</option>
                  <option value="probation">Probation</option>
                  <option value="on_leave">On Leave</option>
                  <option value="notice_period">Notice Period</option>
                  <option value="resigned">Resigned</option>
                  <option value="retired">Retired</option>
                </select>
              </label>
              <label>
                <span className="text-zinc-500">Portal Access Role</span>
                <select value={editingEmployee.role} onChange={(e) => setEditingEmployee({ ...editingEmployee, role: e.target.value as UserRole })} className="mt-1 w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2">
                  <option value="teaching_staff">Teaching Staff</option>
                  <option value="non_teaching_staff">Non-Teaching Staff</option>
                  <option value="hod">HOD</option>
                  <option value="hr_admin">HR Admin</option>
                  <option value="super_admin">Principal / Super Admin</option>
                </select>
              </label>
              <label>
                <span className="text-zinc-500">UGC Pay Scale</span>
                <input value={editingEmployee.ugcPayScale} onChange={(e) => setEditingEmployee({ ...editingEmployee, ugcPayScale: e.target.value })} className="mt-1 w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2" />
              </label>
              <label>
                <span className="text-zinc-500">Bank Name</span>
                <input value={editingEmployee.bankName} onChange={(e) => setEditingEmployee({ ...editingEmployee, bankName: e.target.value })} className="mt-1 w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2" />
              </label>
              <label>
                <span className="text-zinc-500">Account No. / IFSC</span>
                <div className="mt-1 grid grid-cols-2 gap-2">
                  <input value={editingEmployee.bankAccountNumber} onChange={(e) => setEditingEmployee({ ...editingEmployee, bankAccountNumber: e.target.value })} className="rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-2.5 py-2 font-mono-nums" />
                  <input value={editingEmployee.bankIfsc} onChange={(e) => setEditingEmployee({ ...editingEmployee, bankIfsc: e.target.value.toUpperCase() })} className="rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-2.5 py-2 font-mono-nums" />
                </div>
              </label>
              <label>
                <span className="text-zinc-500">UAN Number</span>
                <input value={editingEmployee.uanNumber ?? ''} onChange={(e) => setEditingEmployee({ ...editingEmployee, uanNumber: e.target.value })} className="mt-1 w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 font-mono-nums" />
              </label>
              <label>
                <span className="text-zinc-500">ESI Number</span>
                <input value={editingEmployee.esiNumber ?? ''} onChange={(e) => setEditingEmployee({ ...editingEmployee, esiNumber: e.target.value })} className="mt-1 w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 font-mono-nums" />
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditingEmployee(null)} className="px-4 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs">Cancel</button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-[#0A0A0C] hover:bg-zinc-800 text-[#F4F2F0] dark:bg-[#F4F2F0] dark:hover:bg-white dark:text-[#0A0A0C] text-xs font-medium transition-colors">Save Changes</button>
            </div>
          </form>
        </div>
      )}

      <ConfirmDialog
        open={confirmRemoveEmp !== null}
        title={`Remove ${confirmRemoveEmp?.fullName ?? 'Staff Member'}?`}
        description={
          confirmRemoveEmp
            ? `This will remove ${confirmRemoveEmp.fullName} (${confirmRemoveEmp.employeeCode}) from the staff directory, clear their timetable slots, leave balances, and salary structure, and revoke local login access. Past attendance, payslips, and audit logs are preserved.`
            : ''
        }
        confirmLabel="Remove Staff"
        danger
        onCancel={() => setConfirmRemoveEmp(null)}
        onConfirm={() => {
          if (!confirmRemoveEmp) return;
          const target = confirmRemoveEmp;
          removeEmployee(target.id, user.fullName, user.role);
          if (selectedEmployee?.id === target.id) setSelectedEmployee(null);
          if (editingEmployee?.id === target.id) setEditingEmployee(null);
          setConfirmRemoveEmp(null);
          showToast(`Removed ${target.fullName} (${target.employeeCode}) from staff directory.`, 'success');
        }}
      />

      <ConfirmDialog
        open={confirmRemoveExtra !== null}
        title={`Remove ${confirmRemoveExtra?.label ?? 'Item'}?`}
        description={`This will permanently remove "${confirmRemoveExtra?.label ?? ''}" and log the change in the audit trail.`}
        confirmLabel="Remove"
        danger
        onCancel={() => setConfirmRemoveExtra(null)}
        onConfirm={() => {
          if (!confirmRemoveExtra) return;
          if (confirmRemoveExtra.type === 'department') {
            removeDepartment(confirmRemoveExtra.id, user.fullName, user.role);
          } else if (confirmRemoveExtra.type === 'designation') {
            removeDesignation(confirmRemoveExtra.id, user.fullName, user.role);
          } else if (confirmRemoveExtra.type === 'doc') {
            removeEmployeeDoc(confirmRemoveExtra.employeeId, confirmRemoveExtra.id, user.fullName, user.role);
            setSelectedEmployee((prev) =>
              prev && prev.id === confirmRemoveExtra.employeeId
                ? { ...prev, documents: prev.documents.filter((d) => d.id !== confirmRemoveExtra.id) }
                : prev
            );
          }
          showToast(`Removed "${confirmRemoveExtra.label}".`, 'success');
          setConfirmRemoveExtra(null);
        }}
      />
    </div>
  );
};
