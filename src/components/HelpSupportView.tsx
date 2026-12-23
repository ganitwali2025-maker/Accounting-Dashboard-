import { HelpCircle, KeyRound, ShieldCheck, UserCog } from 'lucide-react';
import type { NavTab } from './DashboardView.tsx';

interface HelpSupportViewProps {
  organizationName: string;
  onNavigate: (tab: NavTab) => void;
}

/** Admin Help & Support page under Settings -> General. */
export function HelpSupportView({
  organizationName,
  onNavigate,
}: HelpSupportViewProps) {
  return (
    <div className="animate-panel-in space-y-4">
      <section className="rounded-[6px] bg-[var(--panel)] border border-[var(--bd)] p-6 shadow-xs">
        <div className="flex items-center gap-3 pb-4 border-b border-[var(--bd)]">
          <div className="w-9 h-9 rounded-[6px] bg-[#1e084f] text-[#f2c744] flex items-center justify-center shrink-0">
            <HelpCircle className="w-4 h-4" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-[17px] font-extrabold text-[var(--ink)]">
              Help &amp; Support
            </h2>
            <p className="text-[12px] text-[var(--mut)]">
              DataOrbit Master Suite • {organizationName}
            </p>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="rounded-[6px] bg-[var(--surf)] border border-[var(--bd)] p-4">
            <UserCog className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
            <div className="mt-2 text-[13.5px] font-bold text-[var(--ink)]">
              Manage Staff IDs
            </div>
            <p className="mt-1 text-[12px] text-[var(--mut)]">
              Create User IDs, reset passwords, and assign PayTrack page permissions.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('users')}
              className="mt-3 text-[12px] font-bold text-[var(--accent)] hover:underline cursor-pointer"
            >
              Open ID Management →
            </button>
          </div>

          <div className="rounded-[6px] bg-[var(--surf)] border border-[var(--bd)] p-4">
            <KeyRound className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
            <div className="mt-2 text-[13.5px] font-bold text-[var(--ink)]">
              Module App Access
            </div>
            <p className="mt-1 text-[12px] text-[var(--mut)]">
              Turn PayTrack and GST Desk ON or OFF per user with backend route &amp; API blocking.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('app_access')}
              className="mt-3 text-[12px] font-bold text-[var(--accent)] hover:underline cursor-pointer"
            >
              Open App Access →
            </button>
          </div>

          <div className="rounded-[6px] bg-[var(--surf)] border border-[var(--bd)] p-4">
            <ShieldCheck className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
            <div className="mt-2 text-[13.5px] font-bold text-[var(--ink)]">
              Google Sheets &amp; Backups
            </div>
            <p className="mt-1 text-[12px] text-[var(--mut)]">
              Configure themes, GST/TDS defaults, and JSON workspace backups.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('settings')}
              className="mt-3 text-[12px] font-bold text-[var(--accent)] hover:underline cursor-pointer"
            >
              Open System Settings →
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
