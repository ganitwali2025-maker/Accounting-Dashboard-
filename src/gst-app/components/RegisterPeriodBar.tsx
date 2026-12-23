import { ViewType } from '../types/gst';

interface RegisterPeriodBarProps {
  view: ViewType;
  fy?: string;
  setFy?: (fy: string) => void;
  month?: string;
  setMonth?: (month: string) => void;
  showToast?: (msg: string) => void;
}

const TITLES: Record<string, [string, string]> = {
  overview: ['Overview', 'Here is the summary of overall GST data, FY 2026-27'],
  itc: ['GST ITC vs GSTR-2B', 'Input tax credit available, GSTR-2B reconciliation & utilization'],
  liab: ['GST Liability', 'Output tax, ITC adjustment & net cash payable'],
  steps: [
    'GST Working Steps',
    'Systematic working where every figure is verified before filing FY 2026-27'
  ],
  g1: ['GSTR-1 Sales Register', 'Outward taxable supplies, B2B share & output tax analytics'],
  calendar: ['GST Calendar', 'Statutory GST return filing dates, QRMP schedules & penalty tracker'],
  laws: ['GST Updates', 'CGST Act provisions, ITC rules & latest compliance updates'],
  help: ['Help & Support', 'Workflow guide, Excel templates & troubleshooting help'],
  set: ['Settings', 'Business profile, filing aur alerts ki settings'],
  rcm: ['Reverse Charge Mechanism', 'RCM liability and eligible ITC tracking'],
  rec: ['ITC Reconciliation', 'GSTR-2B vs Books reconciliation statement']
};

export default function RegisterPeriodBar(_props: RegisterPeriodBarProps) {
  // Month & FY selectors are unified inside TopBar
  return null;
}
