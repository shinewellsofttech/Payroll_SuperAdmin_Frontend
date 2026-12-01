/**
 * Essential Modules & Login Permissions for the Payroll Software
 */
export const CORE_MODULES = [
  { key: "attendance", label: "Attendance Module", desc: "Monthly attendance, daily punch, biometrics & OT" },
  { key: "payroll", label: "Payroll & Salary", desc: "Salary calculation engine, PF (12%), ESI, payslips" },
  { key: "reports", label: "Statutory Reports", desc: "PF Challan, Forms 11/12/9, Wages register, Form 13" },
  { key: "labourCodes", label: "Labour Codes 2026", desc: "Rajasthan 16 statutory registers & appointment letter" },
  { key: "accounting", label: "Accounting Module", desc: "Ledgers, day book, cash/bank vouchers & balance sheet" },
];

export const LOGIN_PERMISSIONS = [
  { key: "allowEmployeeLogin", label: "Employee Login (ESS)", desc: "Employees can log in to view attendance & download payslips" },
  { key: "allowCustomerLogin", label: "Customer / Firm Login", desc: "Consultant's client firms get login to view their own firm's data", consultantOnly: true },
];

export const AMC_CYCLES = ["Monthly", "Quarterly", "Half-Yearly", "Annual"];
