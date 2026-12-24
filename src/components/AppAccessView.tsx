import { useEffect, useState } from 'react';
import {
  BadgeIndianRupee,
  Check,
  FileSpreadsheet,
  KeyRound,
  Landmark,
  Save,
  ShieldAlert,
  UserCheck,
} from 'lucide-react';
import type {
  AppAccessMap,
  UpdateUserInput,
  UserAccount,
} from '../utils/userAccess.ts';

interface AppAccessViewProps {
  users: UserAccount[];
  currentUser: UserAccount;
  onUpdateUser: (
    targetId: string,
    patch: UpdateUserInput,
  ) => { ok: true } | { ok: false; error: string };
}

/** Admin-only App Access screen: select a user, toggle PayTrack, GST Desk & LoanDesk ON/OFF, then Save. */
export function AppAccessView({
  users,
  currentUser,
  onUpdateUser,
}: AppAccessViewProps) {
  const [selectedUserId, setSelectedUserId] = useState<string>(
    () => users.find((u) => u.role !== 'admin')?.id ?? users[0]?.id ?? '',
  );
  const selectedUser =
    users.find((u) => u.id === selectedUserId) ?? users[0] ?? null;

  const [paytrackOn, setPaytrackOn] = useState<boolean>(
    () => selectedUser?.appAccess?.paytrack ?? true,
  );
  const [gstDeskOn, setGstDeskOn] = useState<boolean>(
    () => selectedUser?.appAccess?.gstDesk ?? false,
  );
  const [loanDeskOn, setLoanDeskOn] = useState<boolean>(
    () => selectedUser?.appAccess?.loanDesk ?? false,
  );
  const [feedback, setFeedback] = useState<{
    tone: 'ok' | 'err';
    text: string;
  } | null>(null);

  useEffect(() => {
    if (!selectedUser) return;
    setPaytrackOn(Boolean(selectedUser.appAccess?.paytrack));
    setGstDeskOn(Boolean(selectedUser.appAccess?.gstDesk));
    setLoanDeskOn(Boolean(selectedUser.appAccess?.loanDesk));
    setFeedback(null);
  }, [selectedUser?.id]);

  function handleSave() {
    if (!selectedUser) return;
    const nextAccess: AppAccessMap = {
      paytrack: paytrackOn,
      gstDesk: gstDeskOn,
      loanDesk: loanDeskOn,
    };
    const res = onUpdateUser(selectedUser.id, { appAccess: nextAccess });
    if ('error' in res) {
      setFeedback({ tone: 'err', text: res.error });
      return;
    }
    setFeedback({
      tone: 'ok',
      text: `Saved module access for ${selectedUser.userId}: PayTrack ${
        paytrackOn ? 'ON' : 'OFF'
      }, GST Desk ${gstDeskOn ? 'ON' : 'OFF'}, LoanDesk ${
        loanDeskOn ? 'ON' : 'OFF'
      }.`,
    });
  }

  return (
    <div className="animate-panel-in space-y-4">
      <section className="rounded-[6px] bg-[var(--panel)] border border-[var(--bd)] p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[var(--bd)]">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-[6px] bg-[#1e084f] text-[#f2c744] flex items-center justify-center shrink-0">
              <KeyRound className="w-4 h-4" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-[17px] font-extrabold text-[var(--ink)]">
                App Access
              </h2>
              <p className="text-[12px] text-[var(--mut)]">
                Select a user, turn PayTrack, GST Desk and LoanDesk ON or OFF, then Save.
              </p>
            </div>
          </div>
        </div>

        {/* User Selector */}
        <div className="mt-5 grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 space-y-2">
            <label
              htmlFor="app-access-user-select"
              className="block text-[11.5px] font-bold uppercase tracking-wider text-[var(--ink2)]"
            >
              Select User
            </label>
            <select
              id="app-access-user-select"
              value={selectedUser?.id ?? ''}
              onChange={(e) => setSelectedUserId(e.target.value)}
              className="w-full rounded-[4px] bg-[var(--surf)] border border-[var(--in-bd)] px-3 py-2.5 text-[13px] font-semibold text-[var(--ink)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
            >
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.userId} — {u.name} ({u.role === 'admin' ? 'Admin' : 'User'})
                </option>
              ))}
            </select>

            {selectedUser && (
              <div className="rounded-[4px] bg-[var(--surf)] border border-[var(--bd)] p-3.5 text-[12px] space-y-1">
                <div className="flex items-center gap-2 font-bold text-[var(--ink)]">
                  <UserCheck className="w-3.5 h-3.5 text-[var(--accent)]" aria-hidden="true" />
                  <span>{selectedUser.name}</span>
                  {selectedUser.id === currentUser.id && (
                    <span className="px-2 py-0.5 rounded-full bg-[var(--accent-soft)] text-[var(--accent-soft-fg)] text-[10px]">
                      You
                    </span>
                  )}
                </div>
                <div className="text-[var(--mut)]">
                  ID: {selectedUser.userId} • {selectedUser.designation}
                </div>
              </div>
            )}
          </div>

          {/* Module Toggles */}
          <div className="lg:col-span-7 space-y-3">
            <div className="text-[11.5px] font-bold uppercase tracking-wider text-[var(--ink2)]">
              Module Permissions
            </div>

            {/* PayTrack Toggle */}
            <div className="rounded-[6px] bg-[var(--surf)] border border-[var(--bd)] p-4 flex items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-[6px] bg-[#1e084f] text-[#f2c744] flex items-center justify-center shrink-0">
                  <BadgeIndianRupee className="w-4 h-4" aria-hidden="true" />
                </div>
                <div>
                  <div className="text-[14px] font-extrabold text-[var(--ink)]">
                    PayTrack
                  </div>
                  <div className="text-[12px] text-[var(--mut)]">
                    Payment Dashboard, Customer, Order &amp; Sales, BG &amp; FD, Payments &amp; Retention.
                  </div>
                </div>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={paytrackOn}
                aria-label="Toggle PayTrack access"
                onClick={() => {
                  setPaytrackOn((prev) => !prev);
                  setFeedback(null);
                }}
                className={`px-4 py-1.5 rounded-full text-[12px] font-extrabold transition-colors cursor-pointer shrink-0 ${
                  paytrackOn
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-300 dark:bg-slate-700 text-slate-800 dark:text-slate-200'
                }`}
              >
                {paytrackOn ? 'ON' : 'OFF'}
              </button>
            </div>

            {/* GST Desk Toggle */}
            <div className="rounded-[6px] bg-[var(--surf)] border border-[var(--bd)] p-4 flex items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-[6px] bg-[#1e084f] text-[#f2c744] flex items-center justify-center shrink-0">
                  <FileSpreadsheet className="w-4 h-4" aria-hidden="true" />
                </div>
                <div>
                  <div className="text-[14px] font-extrabold text-[var(--ink)]">
                    GST Desk
                  </div>
                  <div className="text-[12px] text-[var(--mut)]">
                    GST Dashboard, GST Working Steps, and GST Features &amp; Tools.
                  </div>
                </div>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={gstDeskOn}
                aria-label="Toggle GST Desk access"
                onClick={() => {
                  setGstDeskOn((prev) => !prev);
                  setFeedback(null);
                }}
                className={`px-4 py-1.5 rounded-full text-[12px] font-extrabold transition-colors cursor-pointer shrink-0 ${
                  gstDeskOn
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-300 dark:bg-slate-700 text-slate-800 dark:text-slate-200'
                }`}
              >
                {gstDeskOn ? 'ON' : 'OFF'}
              </button>
            </div>

            {/* LoanDesk Toggle */}
            <div className="rounded-[6px] bg-[var(--surf)] border border-[var(--bd)] p-4 flex items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-[6px] bg-[#1e084f] text-[#f2c744] flex items-center justify-center shrink-0">
                  <Landmark className="w-4 h-4" aria-hidden="true" />
                </div>
                <div>
                  <div className="text-[14px] font-extrabold text-[var(--ink)]">
                    LoanDesk
                  </div>
                  <div className="text-[12px] text-[var(--mut)]">
                    Loan Dashboard, All Loans, Company &amp; Bank-wise Loans, EMI Calendar, ECS &amp; Reports.
                  </div>
                </div>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={loanDeskOn}
                aria-label="Toggle LoanDesk access"
                onClick={() => {
                  setLoanDeskOn((prev) => !prev);
                  setFeedback(null);
                }}
                className={`px-4 py-1.5 rounded-full text-[12px] font-extrabold transition-colors cursor-pointer shrink-0 ${
                  loanDeskOn
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-300 dark:bg-slate-700 text-slate-800 dark:text-slate-200'
                }`}
              >
                {loanDeskOn ? 'ON' : 'OFF'}
              </button>
            </div>

            {feedback && (
              <div
                role="status"
                className={`px-3.5 py-2.5 rounded-[4px] border text-[12px] font-semibold flex items-center gap-2 ${
                  feedback.tone === 'err'
                    ? 'bg-rose-500/12 border-rose-500/30 text-rose-700 dark:text-rose-300'
                    : 'bg-emerald-500/12 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                }`}
              >
                {feedback.tone === 'err' ? (
                  <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
                ) : (
                  <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                )}
                <span>{feedback.text}</span>
              </div>
            )}

            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={handleSave}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-[4px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-[13px] font-bold shadow-xs transition-colors cursor-pointer"
              >
                <Save className="w-4 h-4" aria-hidden="true" />
                <span>Save</span>
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
