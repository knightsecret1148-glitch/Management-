import {
  AdvanceLoan,
  AttendanceRecord,
  CollegeSettings,
  Employee,
  Payslip,
  SalaryStructure,
} from '../types/hr';

/**
 * Maharashtra Professional Tax Slab (Act 1975, updated 2023+ women exemption):
 * - Women earning up to Rs 25,000/month: Rs 0
 * - Men/Others up to Rs 7,500/month: Rs 0
 * - Rs 7,501 to Rs 10,000/month: Rs 175
 * - Above Rs 10,000 (or women > Rs 25,000): Rs 200/month (Rs 300 in February to total Rs 2,500/year)
 */
export function calculateMaharashtraPT(
  grossEarnings: number,
  month: number,
  gender: Employee['gender']
): number {
  if (gender === 'Female' && grossEarnings <= 25000) return 0;
  if (grossEarnings <= 7500) return 0;
  if (grossEarnings <= 10000) return 175;
  return month === 2 ? 300 : 200;
}

/**
 * Estimates monthly TDS under Indian Income Tax New Regime (FY 2025-26 / 2026-27)
 * Standard Deduction Rs 75,000; Section 87A rebate up to Rs 12,00,000 taxable income.
 */
export function estimateMonthlyTDS(
  annualGross: number,
  taxRegime: 'new' | 'old',
  annualPfEmployee: number
): number {
  const stdDeduction = taxRegime === 'new' ? 75000 : 50000;
  const chapter6A = taxRegime === 'old' ? Math.min(150000, annualPfEmployee + 50000) : 0;
  const taxable = Math.max(0, annualGross - stdDeduction - chapter6A);

  let annualTax = 0;
  if (taxRegime === 'new') {
    if (taxable <= 1200000) return 0; // 87A rebate
    const slabs = [
      [400000, 0],
      [400000, 0.05],
      [400000, 0.10],
      [400000, 0.15],
      [400000, 0.20],
      [400000, 0.25],
      [Infinity, 0.30],
    ] as const;
    let rem = taxable;
    for (const [width, rate] of slabs) {
      const slice = Math.min(rem, width);
      annualTax += slice * rate;
      rem -= slice;
      if (rem <= 0) break;
    }
  } else {
    if (taxable <= 500000) return 0;
    let rem = taxable;
    const oldSlabs = [
      [250000, 0],
      [250000, 0.05],
      [500000, 0.20],
      [Infinity, 0.30],
    ] as const;
    for (const [width, rate] of oldSlabs) {
      const slice = Math.min(rem, width);
      annualTax += slice * rate;
      rem -= slice;
      if (rem <= 0) break;
    }
  }

  const withCess = annualTax * 1.04; // 4% Health & Education Cess
  return Math.round(withCess / 12);
}

export function generateEmployeePayslip(params: {
  payrollRunId: string;
  employee: Employee;
  structure: SalaryStructure;
  month: number;
  year: number;
  attendanceRecords: AttendanceRecord[];
  advances: AdvanceLoan[];
  settings: CollegeSettings;
  arrearsBonus?: number;
}): Payslip {
  const {
    payrollRunId,
    employee,
    structure,
    month,
    year,
    attendanceRecords,
    advances,
    settings,
    arrearsBonus = 0,
  } = params;

  const totalDays = new Date(year, month, 0).getDate();
  const monthPrefix = `${year}-${String(month).padStart(2, '0')}`;
  const monthLogs = attendanceRecords.filter(
    (a) => a.employeeId === employee.id && a.attendanceDate.startsWith(monthPrefix)
  );

  const absentDays = monthLogs.filter((a) => a.status === 'absent').length;
  const halfDays = monthLogs.filter((a) => a.status === 'half_day').length;
  const lateMarks = monthLogs.filter((a) => a.status === 'late').length;
  const overtimeMinutes = monthLogs.reduce((acc, a) => acc + (a.overtimeMinutes || 0), 0);

  // Every 3 late marks = 0.5 day LOP per standard college HR rule
  const lateLop = Math.floor(lateMarks / 3) * 0.5;
  const lopDays = Number((absentDays + halfDays * 0.5 + lateLop).toFixed(1));
  const paidDays = Math.max(0, Number((totalDays - lopDays).toFixed(1)));
  const payFactor = totalDays > 0 ? paidDays / totalDays : 1;

  const scale = (val: number) => Math.round(val * payFactor);

  const earningsBreakdown: Record<string, number> = {
    'Basic Pay': scale(structure.basicPay),
    'Dearness Allowance (DA)': scale(structure.daAmount),
    'House Rent Allowance (HRA)': scale(structure.hraAmount),
    'City Compensatory (CCA)': scale(structure.ccaAmount),
    'Special Allowance': scale(structure.specialAllowance),
    'Conveyance Allowance': scale(structure.conveyanceAllowance),
    'Medical Allowance': scale(structure.medicalAllowance),
  };

  for (const item of structure.customEarnings) {
    if (item.amount > 0) earningsBreakdown[item.name] = scale(item.amount);
  }
  if (arrearsBonus > 0) {
    earningsBreakdown['Arrears / Academic Bonus'] = Math.round(arrearsBonus);
  }

  const grossEarnings = Object.values(earningsBreakdown).reduce((s, v) => s + v, 0);

  // Statutory calculations
  const pfBase = Math.min(
    earningsBreakdown['Basic Pay'] + earningsBreakdown['Dearness Allowance (DA)'],
    settings.pfWageCeiling
  );
  const pfEmployee = structure.pfApplicable
    ? Math.round((pfBase * settings.pfEmployeeRate) / 100)
    : 0;
  const pfEmployer = structure.pfApplicable
    ? Math.round((pfBase * settings.pfEmployerRate) / 100)
    : 0;

  const esiEmployee =
    structure.esiApplicable && grossEarnings <= settings.esiWageCeiling
      ? Math.ceil((grossEarnings * settings.esiEmployeeRate) / 100)
      : 0;
  const esiEmployer =
    structure.esiApplicable && grossEarnings <= settings.esiWageCeiling
      ? Math.ceil((grossEarnings * settings.esiEmployerRate) / 100)
      : 0;

  const professionalTax = structure.ptApplicable
    ? calculateMaharashtraPT(grossEarnings, month, employee.gender)
    : 0;

  const annualGrossEst =
    (structure.basicPay +
      structure.daAmount +
      structure.hraAmount +
      structure.ccaAmount +
      structure.specialAllowance +
      structure.conveyanceAllowance +
      structure.medicalAllowance) *
    12;

  const tdsDeducted =
    typeof structure.tdsMonthlyOverride === 'number'
      ? structure.tdsMonthlyOverride
      : estimateMonthlyTDS(annualGrossEst, structure.taxRegime, pfEmployee * 12);

  const activeLoan = advances.find(
    (adv) => adv.employeeId === employee.id && adv.status === 'active' && adv.remainingBalance > 0
  );
  const loanEmiDeducted = activeLoan
    ? Math.min(activeLoan.emiAmount, activeLoan.remainingBalance)
    : 0;

  const deductionsBreakdown: Record<string, number> = {
    'Provident Fund (EPF)': pfEmployee,
    'ESI Contribution': esiEmployee,
    'Professional Tax (MH)': professionalTax,
    'Income Tax (TDS)': tdsDeducted,
    'Advance / Loan EMI': loanEmiDeducted,
  };

  for (const item of structure.customDeductions) {
    if (item.amount > 0) deductionsBreakdown[item.name] = item.amount;
  }

  const totalDeductions = Object.values(deductionsBreakdown).reduce((s, v) => s + v, 0);
  const netPay = Math.max(0, grossEarnings - totalDeductions);

  return {
    id: `ps_${employee.id}_${year}_${month}`,
    payrollRunId,
    employeeId: employee.id,
    month,
    year,
    totalDays,
    paidDays,
    lopDays,
    lateMarks,
    overtimeHours: Number((overtimeMinutes / 60).toFixed(2)),
    earningsBreakdown,
    deductionsBreakdown,
    grossEarnings,
    pfEmployee,
    pfEmployer,
    esiEmployee,
    esiEmployer,
    professionalTax,
    tdsDeducted,
    loanEmiDeducted,
    arrearsBonus,
    totalDeductions,
    netPay,
  };
}

export function formatINR(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
}
