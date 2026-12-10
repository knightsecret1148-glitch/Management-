import jsPDF from 'jspdf';
import JSZip from 'jszip';
import * as XLSX from 'xlsx';
import {
  AttendanceRecord,
  CollegeSettings,
  Department,
  Designation,
  Employee,
  Payslip,
} from '../types/hr';
import { formatINR } from './payrollEngine';

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export function buildPayslipPDF(
  payslip: Payslip,
  employee: Employee,
  departmentName: string,
  designationTitle: string,
  settings: CollegeSettings
): jsPDF {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  // Header Banner
  doc.setFillColor(15, 42, 74); // Deep Navy #0F2A4A
  doc.rect(0, 0, pageWidth, 92, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text(settings.collegeName, 40, 36);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(`${settings.collegeAddress} | ${settings.affiliationUniversity}`, 40, 54);
  doc.setTextColor(153, 246, 228);
  doc.setFont('helvetica', 'bold');
  doc.text(
    `SALARY SLIP — ${MONTH_NAMES[payslip.month - 1].toUpperCase()} ${payslip.year}`,
    40,
    74
  );

  // Employee Summary Grid
  doc.setTextColor(15, 23, 42);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(40, 110, pageWidth - 80, 96, 6, 6);

  doc.setFontSize(9.5);
  const leftX = 56;
  const rightX = pageWidth / 2 + 20;

  doc.setFont('helvetica', 'bold');
  doc.text(`Employee Name: `, leftX, 132);
  doc.setFont('helvetica', 'normal');
  doc.text(`${employee.fullName} (${employee.employeeCode})`, leftX + 88, 132);

  doc.setFont('helvetica', 'bold');
  doc.text(`Designation: `, leftX, 150);
  doc.setFont('helvetica', 'normal');
  doc.text(designationTitle, leftX + 88, 150);

  doc.setFont('helvetica', 'bold');
  doc.text(`Department: `, leftX, 168);
  doc.setFont('helvetica', 'normal');
  doc.text(departmentName, leftX + 88, 168);

  doc.setFont('helvetica', 'bold');
  doc.text(`Pay Scale: `, leftX, 186);
  doc.setFont('helvetica', 'normal');
  doc.text(employee.ugcPayScale, leftX + 88, 186);

  doc.setFont('helvetica', 'bold');
  doc.text(`PAN / UAN: `, rightX, 132);
  doc.setFont('helvetica', 'normal');
  doc.text(`${employee.panNumber || 'NA'} / ${employee.uanNumber || 'NA'}`, rightX + 82, 132);

  doc.setFont('helvetica', 'bold');
  doc.text(`Bank A/C: `, rightX, 150);
  doc.setFont('helvetica', 'normal');
  doc.text(`${employee.bankName} (****${employee.bankAccountNumber.slice(-4)})`, rightX + 82, 150);

  doc.setFont('helvetica', 'bold');
  doc.text(`Paid / Total Days: `, rightX, 168);
  doc.setFont('helvetica', 'normal');
  doc.text(`${payslip.paidDays} / ${payslip.totalDays} (LOP: ${payslip.lopDays})`, rightX + 92, 168);

  doc.setFont('helvetica', 'bold');
  doc.text(`Late Marks: `, rightX, 186);
  doc.setFont('helvetica', 'normal');
  doc.text(`${payslip.lateMarks} | OT Hrs: ${payslip.overtimeHours}`, rightX + 82, 186);

  // Earnings & Deductions Side-by-Side Table
  const tableTop = 226;
  const colW = (pageWidth - 96) / 2;

  doc.setFillColor(241, 245, 249);
  doc.rect(40, tableTop, colW, 24, 'F');
  doc.rect(40 + colW + 16, tableTop, colW, 24, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('EARNINGS', 50, tableTop + 16);
  doc.text('AMOUNT', 40 + colW - 55, tableTop + 16);
  doc.text('DEDUCTIONS', 40 + colW + 26, tableTop + 16);
  doc.text('AMOUNT', pageWidth - 95, tableTop + 16);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  const earnEntries = Object.entries(payslip.earningsBreakdown);
  const dedEntries = Object.entries(payslip.deductionsBreakdown);
  const maxRows = Math.max(earnEntries.length, dedEntries.length);

  let y = tableTop + 42;
  for (let i = 0; i < maxRows; i++) {
    if (earnEntries[i]) {
      doc.text(earnEntries[i][0], 50, y);
      doc.text(formatINR(earnEntries[i][1]), 40 + colW - 10, y, { align: 'right' });
    }
    if (dedEntries[i]) {
      doc.text(dedEntries[i][0], 40 + colW + 26, y);
      doc.text(formatINR(dedEntries[i][1]), pageWidth - 50, y, { align: 'right' });
    }
    y += 20;
  }

  // Totals Row
  y += 10;
  doc.setDrawColor(15, 42, 74);
  doc.line(40, y - 12, pageWidth - 40, y - 12);
  doc.setFont('helvetica', 'bold');
  doc.text('Total Gross Earnings', 50, y);
  doc.text(formatINR(payslip.grossEarnings), 40 + colW - 10, y, { align: 'right' });
  doc.text('Total Deductions', 40 + colW + 26, y);
  doc.text(formatINR(payslip.totalDeductions), pageWidth - 50, y, { align: 'right' });

  // Net Pay Highlight Box
  y += 28;
  doc.setFillColor(14, 159, 142); // Teal #0E9F8E
  doc.roundedRect(40, y, pageWidth - 80, 44, 6, 6, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(12);
  doc.text('NET PAYABLE SALARY', 56, y + 27);
  doc.setFontSize(15);
  doc.text(formatINR(payslip.netPay), pageWidth - 56, y + 27, { align: 'right' });

  // Footer
  doc.setTextColor(100, 116, 139);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(
    'This is a computer-generated payslip issued by CollegeHR Pro and does not require a physical signature.',
    40,
    y + 74
  );

  return doc;
}

export function downloadPayslipPDF(
  payslip: Payslip,
  employee: Employee,
  deptName: string,
  desigTitle: string,
  settings: CollegeSettings
) {
  const doc = buildPayslipPDF(payslip, employee, deptName, desigTitle, settings);
  doc.save(`Payslip_${employee.employeeCode}_${MONTH_NAMES[payslip.month - 1]}_${payslip.year}.pdf`);
}

export async function downloadBulkPayslipsZIP(params: {
  payslips: Payslip[];
  employees: Employee[];
  departments: Department[];
  designations: Designation[];
  settings: CollegeSettings;
  month: number;
  year: number;
}) {
  const zip = new JSZip();
  for (const ps of params.payslips) {
    const emp = params.employees.find((e) => e.id === ps.employeeId);
    if (!emp) continue;
    const dept = params.departments.find((d) => d.id === emp.departmentId)?.name ?? 'Department';
    const desig = params.designations.find((d) => d.id === emp.designationId)?.title ?? 'Staff';
    const doc = buildPayslipPDF(ps, emp, dept, desig, params.settings);
    const pdfBlob = doc.output('blob');
    zip.file(`Payslip_${emp.employeeCode}_${emp.fullName.replace(/\s+/g, '_')}.pdf`, pdfBlob);
  }
  const content = await zip.generateAsync({ type: 'blob' });
  triggerBlobDownload(content, `Payslips_${MONTH_NAMES[params.month - 1]}_${params.year}.zip`);
}

export function exportAttendanceExcel(
  records: AttendanceRecord[],
  employees: Employee[],
  departments: Department[]
) {
  const rows = records.map((r) => {
    const emp = employees.find((e) => e.id === r.employeeId);
    const dept = departments.find((d) => d.id === emp?.departmentId);
    return {
      Date: r.attendanceDate,
      Code: emp?.employeeCode ?? '',
      Name: emp?.fullName ?? '',
      Department: dept?.name ?? '',
      Status: r.status.toUpperCase(),
      'Check In': r.checkInAt ? new Date(r.checkInAt).toLocaleTimeString('en-IN') : '-',
      'Check Out': r.checkOutAt ? new Date(r.checkOutAt).toLocaleTimeString('en-IN') : '-',
      'Late (Min)': r.lateMinutes,
      'Working (Min)': r.workingMinutes,
      'Within Fence': r.withinGeofence ? 'Yes' : 'No',
      'Distance (m)': r.distanceFromCampusM ?? '-',
      'Face Match %': r.faceMatchScore ?? '-',
      Suspicious: r.isSuspicious ? 'FLAGGED' : 'Clear',
    };
  });

  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Attendance');
  XLSX.writeFile(wb, `CollegeHR_Attendance_${new Date().toISOString().slice(0, 10)}.xlsx`);
}

export function exportAttendancePDF(
  records: AttendanceRecord[],
  employees: Employee[],
  collegeName: string
) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  doc.setFillColor(15, 42, 74);
  doc.rect(0, 0, doc.internal.pageSize.getWidth(), 56, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(`${collegeName} — Attendance Register`, 32, 34);

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(9);
  let y = 84;
  doc.text('Date | Code | Staff Name | Status | Check-In | Check-Out | Distance | Face Match', 32, y);
  doc.line(32, y + 4, 800, y + 4);
  y += 20;

  doc.setFont('helvetica', 'normal');
  for (const r of records.slice(0, 28)) {
    const emp = employees.find((e) => e.id === r.employeeId);
    const line = `${r.attendanceDate} | ${emp?.employeeCode ?? ''} | ${emp?.fullName ?? ''} | ${r.status.toUpperCase()} | ${
      r.checkInAt ? new Date(r.checkInAt).toLocaleTimeString('en-IN') : '-'
    } | ${r.checkOutAt ? new Date(r.checkOutAt).toLocaleTimeString('en-IN') : '-'} | ${
      r.distanceFromCampusM ?? 0
    }m | ${r.faceMatchScore ?? '-'}%`;
    doc.text(line, 32, y);
    y += 16;
  }

  doc.save(`Attendance_Register_${new Date().toISOString().slice(0, 10)}.pdf`);
}

export function exportBankTransferSheet(payslips: Payslip[], employees: Employee[], month: number, year: number) {
  const rows = payslips.map((ps) => {
    const emp = employees.find((e) => e.id === ps.employeeId);
    return {
      'Employee Code': emp?.employeeCode ?? '',
      'Beneficiary Name': emp?.fullName ?? '',
      'Bank Name': emp?.bankName ?? '',
      'Account Number': emp?.bankAccountNumber ?? '',
      'IFSC Code': emp?.bankIfsc ?? '',
      'Net Transfer (INR)': ps.netPay,
      Narration: `Salary ${MONTH_NAMES[month - 1]} ${year}`,
    };
  });
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'BankTransfer');
  XLSX.writeFile(wb, `Bank_Transfer_${MONTH_NAMES[month - 1]}_${year}.xlsx`);
}

export function exportStatutorySheet(payslips: Payslip[], employees: Employee[], month: number, year: number) {
  const rows = payslips.map((ps) => {
    const emp = employees.find((e) => e.id === ps.employeeId);
    return {
      'Employee Code': emp?.employeeCode ?? '',
      Name: emp?.fullName ?? '',
      UAN: emp?.uanNumber ?? '',
      'ESI No': emp?.esiNumber ?? '',
      'Gross Pay': ps.grossEarnings,
      'PF Employee': ps.pfEmployee,
      'PF Employer': ps.pfEmployer,
      'ESI Employee': ps.esiEmployee,
      'ESI Employer': ps.esiEmployer,
      'Maharashtra PT': ps.professionalTax,
      'TDS Deducted': ps.tdsDeducted,
      'Net Pay': ps.netPay,
    };
  });
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'PF_ESI_PT_Register');
  XLSX.writeFile(wb, `Statutory_Register_${MONTH_NAMES[month - 1]}_${year}.xlsx`);
}

export function exportSalaryRegisterSheet(
  payslips: Payslip[],
  employees: Employee[],
  departments: Department[],
  month: number,
  year: number
) {
  const rows = payslips.map((ps) => {
    const emp = employees.find((e) => e.id === ps.employeeId);
    const dept = departments.find((d) => d.id === emp?.departmentId);
    return {
      'Employee Code': emp?.employeeCode ?? '',
      Name: emp?.fullName ?? '',
      Department: dept?.name ?? '',
      'Pay Scale': emp?.ugcPayScale ?? '',
      'Paid Days': `${ps.paidDays}/${ps.totalDays}`,
      'LOP Days': ps.lopDays,
      'Late Marks': ps.lateMarks,
      'Basic + DA': (ps.earningsBreakdown['Basic Pay'] ?? 0) + (ps.earningsBreakdown['Dearness Allowance (DA)'] ?? 0),
      'Gross Earnings': ps.grossEarnings,
      'EPF Employee': ps.pfEmployee,
      'ESI Employee': ps.esiEmployee,
      'Professional Tax': ps.professionalTax,
      'TDS Deducted': ps.tdsDeducted,
      'Loan EMI': ps.loanEmiDeducted,
      'Total Deductions': ps.totalDeductions,
      'Net Pay (INR)': ps.netPay,
    };
  });
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'SalaryRegister');
  XLSX.writeFile(wb, `Salary_Register_${MONTH_NAMES[month - 1]}_${year}.xlsx`);
}

export function downloadForm16PDF(params: {
  employee: Employee;
  departmentName: string;
  designationTitle: string;
  settings: CollegeSettings;
  financialYear: string;
  annualGross: number;
  standardDeduction: number;
  annualPt: number;
  taxableIncome: number;
  annualTds: number;
}) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  doc.setFillColor(15, 42, 74);
  doc.rect(0, 0, pageWidth, 88, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text('FORM NO. 16 (PART B) — PROJECTED TDS SUMMARY', 40, 36);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(`${params.settings.collegeName} | ${params.settings.collegeAddress}`, 40, 54);
  doc.setTextColor(153, 246, 228);
  doc.text(`Financial Year: ${params.financialYear} | Assessment Year: 2027-28`, 40, 72);

  doc.setTextColor(15, 23, 42);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(40, 106, pageWidth - 80, 76, 6, 6);
  doc.setFontSize(9.5);
  doc.setFont('helvetica', 'bold');
  doc.text(`Employee:`, 56, 128);
  doc.setFont('helvetica', 'normal');
  doc.text(`${params.employee.fullName} (${params.employee.employeeCode})`, 132, 128);
  doc.setFont('helvetica', 'bold');
  doc.text(`PAN:`, 360, 128);
  doc.setFont('helvetica', 'normal');
  doc.text(params.employee.panNumber || 'NA', 400, 128);
  doc.setFont('helvetica', 'bold');
  doc.text(`Department:`, 56, 148);
  doc.setFont('helvetica', 'normal');
  doc.text(`${params.departmentName} — ${params.designationTitle}`, 132, 148);
  doc.setFont('helvetica', 'bold');
  doc.text(`Pay Scale:`, 56, 168);
  doc.setFont('helvetica', 'normal');
  doc.text(params.employee.ugcPayScale, 132, 168);

  const rows: Array<[string, string, boolean?]> = [
    ['1. Projected Gross Salary under section 17(1)', formatINR(Math.round(params.annualGross))],
    ['2. Less: Standard Deduction under section 16(ia)', formatINR(params.standardDeduction)],
    ['3. Less: Tax on Employment (Maharashtra PT) u/s 16(iii)', formatINR(Math.round(params.annualPt))],
    ['4. Net Taxable Salary Income', formatINR(Math.round(params.taxableIncome)), true],
    ['5. Estimated Annual TDS Deducted & Deposited', formatINR(Math.round(params.annualTds)), true],
  ];

  let y = 218;
  doc.setFillColor(241, 245, 249);
  doc.rect(40, y - 16, pageWidth - 80, 24, 'F');
  doc.setFont('helvetica', 'bold');
  doc.text('Particulars (Income Tax Act, 1961)', 52, y);
  doc.text('Amount (INR)', pageWidth - 52, y, { align: 'right' });

  y += 26;
  for (const [label, val, bold] of rows) {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.text(label, 52, y);
    doc.text(val, pageWidth - 52, y, { align: 'right' });
    doc.setDrawColor(241, 245, 249);
    doc.line(40, y + 8, pageWidth - 40, y + 8);
    y += 26;
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text(
    'Provisional annual salary & TDS certificate generated by CollegeHR Pro for tax planning.',
    40,
    y + 24
  );

  doc.save(`Form16_PartB_${params.employee.employeeCode}_${params.financialYear}.pdf`);
}

export async function parseEmployeeImportFile(file: File): Promise<Array<Record<string, string>>> {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array' });
  const sheetName = wb.SheetNames[0];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[sheetName]);
  return rows.map((r) => {
    const clean: Record<string, string> = {};
    for (const [k, v] of Object.entries(r)) {
      clean[k.trim()] = String(v ?? '').trim();
    }
    return clean;
  });
}

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
