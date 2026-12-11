import React, { useState } from 'react';
import {
  Archive,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  IndianRupee,
  Lock,
  Play,
  Plus,
  Trash2,
} from 'lucide-react';
import { useHRStore } from '../../context/HRStoreContext';
import { useAuth } from '../../hooks/useAuth';
import {
  downloadBulkPayslipsZIP,
  downloadForm16PDF,
  downloadPayslipPDF,
  exportBankTransferSheet,
  exportSalaryRegisterSheet,
  exportStatutorySheet,
} from '../../lib/exportUtils';
import { formatINR } from '../../lib/payrollEngine';
import { PayrollStatus, SalaryStructure } from '../../types/hr';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { useToast } from '../common/Toast';

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export const PayrollModule: React.FC = () => {
  const { user } = useAuth();
  const {
    employees,
    departments,
    designations,
    salaryStructures,
    payrollRuns,
    payslips,
    advances,
    settings,
    saveSalaryStructure,
    runMonthlyPayroll,
    updatePayrollStatus,
    addAdvance,
  } = useHRStore();
  const { showToast } = useToast();

  const isAdminOrHr = user?.role === 'super_admin' || user?.role === 'hr_admin';
  const currentEmp =
    employees.find(
      (e) =>
        e.id === user?.employeeId ||
        (user?.email && e.email.trim().toLowerCase() === user.email.trim().toLowerCase())
    ) ?? employees[0];

  const [tab, setTab] = useState<'payslips' | 'run' | 'structures' | 'advances' | 'form16'>(
    isAdminOrHr ? 'run' : 'payslips'
  );
  const [selectedMonth, setSelectedMonth] = useState(12);
  const [selectedYear, setSelectedYear] = useState(2026);
  const [arrearsMap, setArrearsMap] = useState<Record<string, number>>({});
  const [lockConfirmRunId, setLockConfirmRunId] = useState<string | null>(null);

  // Salary structure editor state
  const [editEmpId, setEditEmpId] = useState(employees[0]?.id ?? '');
  const activeStruct: SalaryStructure = salaryStructures.find((s) => s.employeeId === editEmpId) ??
    salaryStructures[0] ?? {
      id: `sal-${editEmpId || 'default'}`,
      employeeId: editEmpId || 'default',
      effectiveFrom: new Date().toISOString().slice(0, 10),
      basicPay: 57700,
      daAmount: 28850,
      hraAmount: 13848,
      ccaAmount: 1800,
      specialAllowance: 3000,
      conveyanceAllowance: 1600,
      medicalAllowance: 1250,
      customEarnings: [],
      customDeductions: [],
      pfApplicable: true,
      esiApplicable: false,
      ptApplicable: true,
      taxRegime: 'new',
    };
  const [structDraft, setStructDraft] = useState<SalaryStructure>(activeStruct);

  // Advance form state
  const [advForm, setAdvForm] = useState({
    employeeId: employees[3]?.id ?? employees[0]?.id ?? '',
    advanceType: 'salary_advance' as 'salary_advance' | 'festival_advance' | 'loan',
    principalAmount: 20000,
    emiAmount: 2000,
  });

  if (!user) return null;

  const activeRun = payrollRuns.find((r) => r.month === selectedMonth && r.year === selectedYear);
  const activeRunPayslips = activeRun ? payslips.filter((p) => p.payrollRunId === activeRun.id) : [];
  const myPayslips = currentEmp ? payslips.filter((p) => p.employeeId === currentEmp.id) : [];

  const isLocked = activeRun ? ['locked', 'paid'].includes(activeRun.status) : false;

  const handleSelectStructEmployee = (empId: string) => {
    setEditEmpId(empId);
    const found = salaryStructures.find((s) => s.employeeId === empId);
    if (found) {
      setStructDraft(found);
    } else {
      setStructDraft({
        id: `sal-${empId}`,
        employeeId: empId,
        effectiveFrom: new Date().toISOString().slice(0, 10),
        basicPay: 57700,
        daAmount: 28850,
        hraAmount: 13848,
        ccaAmount: 1800,
        specialAllowance: 3000,
        conveyanceAllowance: 1600,
        medicalAllowance: 1250,
        customEarnings: [],
        customDeductions: [],
        pfApplicable: true,
        esiApplicable: false,
        ptApplicable: true,
        taxRegime: 'new',
      });
    }
  };

  const handleAdvanceStatus = (nextStatus: PayrollStatus) => {
    if (!activeRun) return;
    if (nextStatus === 'locked') {
      setLockConfirmRunId(activeRun.id);
      return;
    }
    updatePayrollStatus(activeRun.id, nextStatus, user.fullName, user.role);
    showToast(`Payroll status updated to ${nextStatus.toUpperCase()}.`, 'success');
  };

  // Form 16 annual summary for current staff or selected staff
  const form16Emp = isAdminOrHr ? employees.find((e) => e.id === editEmpId) ?? currentEmp : currentEmp;
  const form16Slips = form16Emp ? payslips.filter((p) => p.employeeId === form16Emp.id) : [];
  const annualGross = form16Slips.reduce((s, p) => s + p.grossEarnings, 0) * (12 / Math.max(1, form16Slips.length));
  const annualPt = form16Slips.reduce((s, p) => s + p.professionalTax, 0) * (12 / Math.max(1, form16Slips.length));
  const annualTds = form16Slips.reduce((s, p) => s + p.tdsDeducted, 0) * (12 / Math.max(1, form16Slips.length));
  const stdDeduction = 75000;
  const taxableIncome = Math.max(0, Math.round(annualGross - annualPt - stdDeduction));

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-1 p-1 bg-zinc-100 dark:bg-zinc-800 rounded-xl overflow-x-auto w-fit max-w-full">
        {[
          ...(isAdminOrHr
            ? [
                { id: 'run', label: 'Monthly Payroll Run' },
                { id: 'structures', label: 'Salary Structures' },
                { id: 'advances', label: 'Advances & Loans' },
              ]
            : []),
          { id: 'payslips', label: 'Payslips' },
          { id: 'form16', label: 'Form 16 Summary' },
        ].map((item) => (
          <button
            key={item.id}
            onClick={() => setTab(item.id as typeof tab)}
            className={`px-3.5 py-2 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
              tab === item.id
                ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-stone-100 shadow-xs'
                : 'text-zinc-600 dark:text-zinc-400'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* ADMIN MONTHLY PAYROLL RUN */}
      {tab === 'run' && isAdminOrHr && (
        <div className="space-y-5">
          <div className="rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3">
              <select
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(Number(e.target.value))}
                className="rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-xs font-medium"
              >
                {MONTHS.map((m, idx) => (
                  <option key={m} value={idx + 1}>{m}</option>
                ))}
              </select>
              <select
                value={selectedYear}
                onChange={(e) => setSelectedYear(Number(e.target.value))}
                className="rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-xs font-medium"
              >
                <option value={2026}>2026</option>
                <option value={2027}>2027</option>
              </select>
              {activeRun && (
                <span className="text-xs font-semibold uppercase tracking-wide text-zinc-900 dark:text-stone-100">
                  Status: {activeRun.status}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                disabled={isLocked}
                onClick={() => {
                  runMonthlyPayroll(selectedMonth, selectedYear, arrearsMap, user.fullName, user.role);
                  showToast(`Calculated payroll for ${MONTHS[selectedMonth - 1]} ${selectedYear}.`, 'success');
                }}
                className="px-4 py-2 rounded-xl bg-[#0A0A0C] hover:bg-zinc-800 disabled:opacity-40 text-[#F4F2F0] dark:bg-[#F4F2F0] dark:hover:bg-white dark:text-[#0A0A0C] text-xs font-medium inline-flex items-center gap-1.5 transition-colors"
              >
                <Play className="w-3.5 h-3.5" />
                {activeRun ? 'Recalculate Payroll' : 'Run Payroll'}
              </button>

              {activeRun && activeRun.status === 'draft' && (
                <button
                  onClick={() => handleAdvanceStatus('reviewed')}
                  className="px-3.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-medium hover:bg-zinc-50 dark:hover:bg-zinc-800"
                >
                  Mark Reviewed
                </button>
              )}
              {activeRun && activeRun.status === 'reviewed' && (
                <button
                  onClick={() => handleAdvanceStatus('approved')}
                  className="px-3.5 py-2 rounded-xl bg-[#0A0A0C] hover:bg-zinc-800 text-[#F4F2F0] dark:bg-[#F4F2F0] dark:hover:bg-white dark:text-[#0A0A0C] text-xs font-medium transition-colors"
                >
                  Approve Run
                </button>
              )}
              {activeRun && activeRun.status === 'approved' && (
                <button
                  onClick={() => handleAdvanceStatus('locked')}
                  className="px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-medium inline-flex items-center gap-1.5"
                >
                  <Lock className="w-3.5 h-3.5" /> Lock Month
                </button>
              )}
              {activeRun && activeRun.status === 'locked' && (
                <button
                  onClick={() => handleAdvanceStatus('paid')}
                  className="px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-medium inline-flex items-center gap-1.5"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" /> Mark Paid
                </button>
              )}
            </div>
          </div>

          {activeRun ? (
            <>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-4">
                  <div className="text-xs text-zinc-500">Processed Staff</div>
                  <div className="mt-1 text-xl font-bold font-mono-nums">{activeRun.totalEmployees}</div>
                </div>
                <div className="rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-4">
                  <div className="text-xs text-zinc-500">Total Gross</div>
                  <div className="mt-1 text-xl font-bold font-mono-nums">{formatINR(activeRun.totalGross)}</div>
                </div>
                <div className="rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-4">
                  <div className="text-xs text-zinc-500">PF + ESI + PT + TDS</div>
                  <div className="mt-1 text-xl font-bold font-mono-nums text-rose-600">{formatINR(activeRun.totalDeductions)}</div>
                </div>
                <div className="rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-4">
                  <div className="text-xs text-zinc-500">Net Bank Payout</div>
                  <div className="mt-1 text-xl font-bold font-mono-nums text-zinc-900 dark:text-stone-100">{formatINR(activeRun.totalNet)}</div>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() =>
                    downloadBulkPayslipsZIP({
                      payslips: activeRunPayslips,
                      employees,
                      departments,
                      designations,
                      settings,
                      month: selectedMonth,
                      year: selectedYear,
                    })
                  }
                  className="px-3.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-zinc-50 dark:hover:bg-zinc-800"
                >
                  <Archive className="w-3.5 h-3.5 text-zinc-900 dark:text-stone-100" /> Bulk Payslips (ZIP)
                </button>
                <button
                  onClick={() => exportSalaryRegisterSheet(activeRunPayslips, employees, departments, selectedMonth, selectedYear)}
                  className="px-3.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-zinc-50 dark:hover:bg-zinc-800"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-zinc-900 dark:text-stone-100" /> Salary Register (XLSX)
                </button>
                <button
                  onClick={() => exportBankTransferSheet(activeRunPayslips, employees, selectedMonth, selectedYear)}
                  className="px-3.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-zinc-50 dark:hover:bg-zinc-800"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-zinc-900 dark:text-stone-100" /> Bank Transfer Sheet (XLSX)
                </button>
                <button
                  onClick={() => exportStatutorySheet(activeRunPayslips, employees, selectedMonth, selectedYear)}
                  className="px-3.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-zinc-50 dark:hover:bg-zinc-800"
                >
                  <FileText className="w-3.5 h-3.5 text-amber-600" /> PF / ESI / PT Register
                </button>
              </div>

              <div className="rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-5 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-zinc-200 dark:border-zinc-800 text-zinc-500">
                    <tr>
                      <th className="py-2 pr-3">Employee</th>
                      <th className="py-2 px-2 text-right">Paid Days</th>
                      <th className="py-2 px-2 text-right">Gross</th>
                      <th className="py-2 px-2 text-right">EPF</th>
                      <th className="py-2 px-2 text-right">MH PT</th>
                      <th className="py-2 px-2 text-right">TDS</th>
                      <th className="py-2 px-2 text-right">Arrears/Bonus</th>
                      <th className="py-2 px-2 text-right">Net Pay</th>
                      <th className="py-2 pl-2 text-right">PDF</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                    {activeRunPayslips.map((ps) => {
                      const emp = employees.find((e) => e.id === ps.employeeId)!;
                      const dept = departments.find((d) => d.id === emp?.departmentId)?.name ?? '';
                      const desig = designations.find((d) => d.id === emp?.designationId)?.title ?? '';
                      return (
                        <tr key={ps.id}>
                          <td className="py-2.5 pr-3">
                            <div className="font-semibold">{emp?.fullName}</div>
                            <div className="text-[11px] text-zinc-500 font-mono-nums">{emp?.employeeCode}</div>
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono-nums">{ps.paidDays}/{ps.totalDays}</td>
                          <td className="py-2.5 px-2 text-right font-mono-nums">{formatINR(ps.grossEarnings)}</td>
                          <td className="py-2.5 px-2 text-right font-mono-nums">{formatINR(ps.pfEmployee)}</td>
                          <td className="py-2.5 px-2 text-right font-mono-nums">{formatINR(ps.professionalTax)}</td>
                          <td className="py-2.5 px-2 text-right font-mono-nums">{formatINR(ps.tdsDeducted)}</td>
                          <td className="py-2.5 px-2 text-right">
                            <input
                              type="number"
                              disabled={isLocked}
                              value={arrearsMap[ps.employeeId] ?? ps.arrearsBonus}
                              onChange={(e) =>
                                setArrearsMap((p) => ({ ...p, [ps.employeeId]: Number(e.target.value) || 0 }))
                              }
                              className="w-20 text-right rounded-lg border border-zinc-200 dark:border-zinc-700 bg-transparent px-1.5 py-1 font-mono-nums disabled:opacity-50"
                            />
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono-nums font-semibold text-zinc-900 dark:text-stone-100">
                            {formatINR(ps.netPay)}
                          </td>
                          <td className="py-2.5 pl-2 text-right">
                            <button
                              onClick={() => downloadPayslipPDF(ps, emp, dept, desig, settings)}
                              className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800"
                              title="Download PDF Payslip"
                            >
                              <Download className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          ) : (
            <div className="rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-10 text-center text-sm text-zinc-500">
              No payroll run generated yet for {MONTHS[selectedMonth - 1]} {selectedYear}. Click <strong>Run Payroll</strong> above to compute salaries from attendance and statutory rules.
            </div>
          )}
        </div>
      )}

      {/* SALARY STRUCTURE BUILDER */}
      {tab === 'structures' && isAdminOrHr && (
        <div className="rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-6 space-y-5 max-w-3xl">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h3 className="text-base font-semibold">Salary Structure Builder</h3>
            <select
              value={editEmpId}
              onChange={(e) => handleSelectStructEmployee(e.target.value)}
              className="rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-xs"
            >
              {employees.map((e) => (
                <option key={e.id} value={e.id}>{e.fullName} ({e.employeeCode})</option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
            {[
              { key: 'basicPay', label: 'Basic Pay (INR)' },
              { key: 'daAmount', label: 'Dearness Allowance (DA)' },
              { key: 'hraAmount', label: 'HRA' },
              { key: 'ccaAmount', label: 'City Compensatory (CCA)' },
              { key: 'specialAllowance', label: 'Special Allowance' },
              { key: 'conveyanceAllowance', label: 'Conveyance' },
              { key: 'medicalAllowance', label: 'Medical Allowance' },
            ].map((field) => (
              <div key={field.key}>
                <label className="block font-medium text-zinc-600 dark:text-zinc-400 mb-1">{field.label}</label>
                <input
                  type="number"
                  value={Number(structDraft[field.key as keyof SalaryStructure] ?? 0)}
                  onChange={(e) =>
                    setStructDraft((p) => ({ ...p, [field.key]: Number(e.target.value) || 0 }))
                  }
                  className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 font-mono-nums"
                />
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-zinc-100 dark:border-zinc-800 text-xs">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-zinc-700 dark:text-zinc-300">Custom Earnings</span>
                <button
                  type="button"
                  onClick={() =>
                    setStructDraft((p) => ({
                      ...p,
                      customEarnings: [...p.customEarnings, { name: 'Academic Allowance', amount: 1500 }],
                    }))
                  }
                  className="text-zinc-900 dark:text-stone-100 font-medium inline-flex items-center gap-1 hover:underline"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Earning
                </button>
              </div>
              {structDraft.customEarnings.map((item, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <input
                    value={item.name}
                    onChange={(e) =>
                      setStructDraft((p) => ({
                        ...p,
                        customEarnings: p.customEarnings.map((c, i) => (i === idx ? { ...c, name: e.target.value } : c)),
                      }))
                    }
                    placeholder="Allowance Name"
                    className="flex-1 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-2.5 py-1.5"
                  />
                  <input
                    type="number"
                    value={item.amount}
                    onChange={(e) =>
                      setStructDraft((p) => ({
                        ...p,
                        customEarnings: p.customEarnings.map((c, i) =>
                          i === idx ? { ...c, amount: Number(e.target.value) || 0 } : c
                        ),
                      }))
                    }
                    className="w-24 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-2.5 py-1.5 font-mono-nums"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setStructDraft((p) => ({
                        ...p,
                        customEarnings: p.customEarnings.filter((_, i) => i !== idx),
                      }))
                    }
                    className="p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-zinc-700 dark:text-zinc-300">Custom Deductions</span>
                <button
                  type="button"
                  onClick={() =>
                    setStructDraft((p) => ({
                      ...p,
                      customDeductions: [...p.customDeductions, { name: 'Staff Welfare Fund', amount: 250 }],
                    }))
                  }
                  className="text-zinc-900 dark:text-stone-100 font-medium inline-flex items-center gap-1 hover:underline"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Deduction
                </button>
              </div>
              {structDraft.customDeductions.map((item, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <input
                    value={item.name}
                    onChange={(e) =>
                      setStructDraft((p) => ({
                        ...p,
                        customDeductions: p.customDeductions.map((c, i) => (i === idx ? { ...c, name: e.target.value } : c)),
                      }))
                    }
                    placeholder="Deduction Name"
                    className="flex-1 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-2.5 py-1.5"
                  />
                  <input
                    type="number"
                    value={item.amount}
                    onChange={(e) =>
                      setStructDraft((p) => ({
                        ...p,
                        customDeductions: p.customDeductions.map((c, i) =>
                          i === idx ? { ...c, amount: Number(e.target.value) || 0 } : c
                        ),
                      }))
                    }
                    className="w-24 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-2.5 py-1.5 font-mono-nums"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setStructDraft((p) => ({
                        ...p,
                        customDeductions: p.customDeductions.filter((_, i) => i !== idx),
                      }))
                    }
                    className="p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap gap-5 text-xs pt-2">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={structDraft.pfApplicable}
                onChange={(e) => setStructDraft((p) => ({ ...p, pfApplicable: e.target.checked }))}
              />
              PF Applicable ({settings.pfEmployeeRate}%)
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={structDraft.esiApplicable}
                onChange={(e) => setStructDraft((p) => ({ ...p, esiApplicable: e.target.checked }))}
              />
              ESI Applicable (&le; {formatINR(settings.esiWageCeiling)})
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={structDraft.ptApplicable}
                onChange={(e) => setStructDraft((p) => ({ ...p, ptApplicable: e.target.checked }))}
              />
              Maharashtra PT Slab
            </label>
            <select
              value={structDraft.taxRegime}
              onChange={(e) => setStructDraft((p) => ({ ...p, taxRegime: e.target.value as 'new' | 'old' }))}
              className="rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-2.5 py-1"
            >
              <option value="new">New Tax Regime</option>
              <option value="old">Old Tax Regime</option>
            </select>
          </div>

          <button
            onClick={() => {
              saveSalaryStructure(structDraft, user.fullName, user.role);
              showToast('Salary structure saved.', 'success');
            }}
            className="px-5 py-2.5 rounded-xl bg-[#0A0A0C] hover:bg-zinc-800 text-[#F4F2F0] dark:bg-[#F4F2F0] dark:hover:bg-white dark:text-[#0A0A0C] text-xs font-medium transition-colors"
          >
            Save Salary Structure
          </button>
        </div>
      )}

      {/* ADVANCES & LOANS */}
      {tab === 'advances' && isAdminOrHr && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-5 space-y-3">
            <h3 className="text-sm font-semibold">Active Salary Advances &amp; Festival Loans</h3>
            <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
              {advances.map((adv) => {
                const emp = employees.find((e) => e.id === adv.employeeId);
                return (
                  <div key={adv.id} className="py-3 flex items-center justify-between text-xs">
                    <div>
                      <div className="font-semibold">{emp?.fullName}</div>
                      <div className="text-zinc-500 capitalize">
                        {adv.advanceType.replace('_', ' ')} · EMI {formatINR(adv.emiAmount)}/mo
                      </div>
                    </div>
                    <div className="text-right font-mono-nums">
                      <div className="font-semibold">{formatINR(adv.remainingBalance)} left</div>
                      <div className="text-[11px] text-zinc-500">of {formatINR(adv.principalAmount)}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              addAdvance(
                {
                  id: `adv-${Date.now()}`,
                  employeeId: advForm.employeeId,
                  advanceType: advForm.advanceType,
                  principalAmount: advForm.principalAmount,
                  emiAmount: advForm.emiAmount,
                  remainingBalance: advForm.principalAmount,
                  startMonth: new Date().toISOString().slice(0, 10),
                  status: 'active',
                },
                user.fullName,
                user.role
              );
              showToast('Advance / Loan EMI schedule created.', 'success');
            }}
            className="lg:col-span-5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-5 space-y-3 h-fit text-xs"
          >
            <h3 className="text-sm font-semibold">Sanction Advance / Loan</h3>
            <select
              value={advForm.employeeId}
              onChange={(e) => setAdvForm((p) => ({ ...p, employeeId: e.target.value }))}
              className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2"
            >
              {employees.map((e) => (
                <option key={e.id} value={e.id}>{e.fullName}</option>
              ))}
            </select>
            <select
              value={advForm.advanceType}
              onChange={(e) => setAdvForm((p) => ({ ...p, advanceType: e.target.value as typeof advForm.advanceType }))}
              className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2"
            >
              <option value="salary_advance">Salary Advance</option>
              <option value="festival_advance">Festival Advance</option>
              <option value="loan">Staff Welfare Loan</option>
            </select>
            <input
              type="number"
              value={advForm.principalAmount}
              onChange={(e) => setAdvForm((p) => ({ ...p, principalAmount: Number(e.target.value) }))}
              placeholder="Principal Amount (INR)"
              className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 font-mono-nums"
            />
            <input
              type="number"
              value={advForm.emiAmount}
              onChange={(e) => setAdvForm((p) => ({ ...p, emiAmount: Number(e.target.value) }))}
              placeholder="Monthly EMI (INR)"
              className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 font-mono-nums"
            />
            <button type="submit" className="w-full py-2.5 rounded-xl bg-[#0A0A0C] hover:bg-zinc-800 text-[#F4F2F0] dark:bg-[#F4F2F0] dark:hover:bg-white dark:text-[#0A0A0C] font-medium inline-flex items-center justify-center gap-1.5 transition-colors">
              <Plus className="w-4 h-4" /> Sanction Advance
            </button>
          </form>
        </div>
      )}

      {/* STAFF PAYSLIPS */}
      {tab === 'payslips' && (
        <div className="rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 divide-y divide-zinc-100 dark:divide-zinc-800">
          {!currentEmp || myPayslips.length === 0 ? (
            <div className="p-8 text-center text-xs text-zinc-500">No payslips available yet.</div>
          ) : (
            myPayslips.map((ps) => {
              const dept = departments.find((d) => d.id === currentEmp.departmentId)?.name ?? '';
              const desig = designations.find((d) => d.id === currentEmp.designationId)?.title ?? '';
              return (
                <div key={ps.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <div className="text-sm font-semibold">
                      {MONTHS[ps.month - 1]} {ps.year} Salary Slip
                    </div>
                    <div className="text-xs text-zinc-500 font-mono-nums mt-1">
                      Paid Days: {ps.paidDays}/{ps.totalDays} · Gross: {formatINR(ps.grossEarnings)} · Deductions: {formatINR(ps.totalDeductions)}
                    </div>
                  </div>
                  <div className="flex items-center gap-4">
                    <div className="text-right">
                      <div className="text-[11px] text-zinc-500">Net Credited</div>
                      <div className="text-base font-bold font-mono-nums text-zinc-900 dark:text-stone-100">{formatINR(ps.netPay)}</div>
                    </div>
                    <button
                      onClick={() => downloadPayslipPDF(ps, currentEmp, dept, desig, settings)}
                      className="px-4 py-2 rounded-xl bg-[#0A0A0C] hover:bg-zinc-800 text-[#F4F2F0] dark:bg-[#F4F2F0] dark:hover:bg-white dark:text-[#0A0A0C] text-xs font-medium inline-flex items-center gap-1.5 transition-colors"
                    >
                      <Download className="w-3.5 h-3.5" /> PDF Payslip
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* FORM 16 SUMMARY */}
      {tab === 'form16' && (
        <div className="rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-6 max-w-2xl space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold flex items-center gap-2">
              <IndianRupee className="w-4 h-4 text-zinc-900 dark:text-stone-100" />
              Form 16 (Part B) Projected Annual Summary — FY 2026-27
            </h3>
            {isAdminOrHr && (
              <select
                value={editEmpId}
                onChange={(e) => handleSelectStructEmployee(e.target.value)}
                className="rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-1.5 text-xs"
              >
                {employees.map((e) => (
                  <option key={e.id} value={e.id}>{e.fullName}</option>
                ))}
              </select>
            )}
          </div>

          {!form16Emp ? (
            <div className="py-6 text-center text-xs text-zinc-500">No staff profile available for Form 16 preview.</div>
          ) : (
            <>
              <div className="divide-y divide-zinc-100 dark:divide-zinc-800 text-xs">
                <div className="py-2.5 flex justify-between">
                  <span className="text-zinc-500">Employee / PAN</span>
                  <span className="font-semibold font-mono-nums">{form16Emp.fullName} · {form16Emp.panNumber}</span>
                </div>
                <div className="py-2.5 flex justify-between">
                  <span className="text-zinc-500">Projected Gross Salary u/s 17(1)</span>
                  <span className="font-mono-nums font-semibold">{formatINR(Math.round(annualGross))}</span>
                </div>
                <div className="py-2.5 flex justify-between">
                  <span className="text-zinc-500">Less: Standard Deduction u/s 16(ia)</span>
                  <span className="font-mono-nums">{formatINR(stdDeduction)}</span>
                </div>
                <div className="py-2.5 flex justify-between">
                  <span className="text-zinc-500">Less: Professional Tax u/s 16(iii)</span>
                  <span className="font-mono-nums">{formatINR(Math.round(annualPt))}</span>
                </div>
                <div className="py-2.5 flex justify-between">
                  <span className="text-zinc-500">Net Taxable Income</span>
                  <span className="font-mono-nums font-semibold">{formatINR(taxableIncome)}</span>
                </div>
                <div className="py-2.5 flex justify-between">
                  <span className="text-zinc-500">Estimated Annual TDS Deducted</span>
                  <span className="font-mono-nums font-bold text-zinc-900 dark:text-stone-100">{formatINR(Math.round(annualTds))}</span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  const dept = departments.find((d) => d.id === form16Emp.departmentId)?.name ?? 'Department';
                  const desig = designations.find((d) => d.id === form16Emp.designationId)?.title ?? 'Staff';
                  downloadForm16PDF({
                    employee: form16Emp,
                    departmentName: dept,
                    designationTitle: desig,
                    settings,
                    financialYear: '2026-27',
                    annualGross,
                    standardDeduction: stdDeduction,
                    annualPt,
                    taxableIncome,
                    annualTds,
                  });
                }}
                className="px-4 py-2 rounded-xl bg-[#0A0A0C] hover:bg-zinc-800 text-[#F4F2F0] dark:bg-[#F4F2F0] dark:hover:bg-white dark:text-[#0A0A0C] text-xs font-medium inline-flex items-center gap-1.5 transition-colors"
              >
                <Download className="w-3.5 h-3.5" /> Download Form 16 (Part B) PDF
              </button>
            </>
          )}
        </div>
      )}

      <ConfirmDialog
        open={lockConfirmRunId !== null}
        title="Lock Monthly Payroll?"
        description="Once locked, payslips and statutory deductions for this month become immutable and cannot be recalculated."
        confirmLabel="Lock Payroll Month"
        onCancel={() => setLockConfirmRunId(null)}
        onConfirm={() => {
          if (lockConfirmRunId) {
            updatePayrollStatus(lockConfirmRunId, 'locked', user.fullName, user.role);
            showToast('Payroll month locked.', 'success');
          }
          setLockConfirmRunId(null);
        }}
      />
    </div>
  );
};
