import { useEffect, useMemo, useState } from 'react';
import {
  BellRing,
  Check,
  ChevronLeft,
  ChevronRight,
  MoreHorizontal,
  Plus,
  Send,
  Trash2,
} from 'lucide-react';
import type { InvoiceRecord } from '../data/invoicesData.ts';
import {
  filterInvoices,
  formatDateIN,
  formatFYShort,
  formatINR,
  formatInvoiceNo,
  getCompanyName,
  getInvoiceStatus,
  getLiveDueDays,
  getOutstandingForInvoice,
} from '../utils/invoiceMetrics.ts';
import type { NavTab } from './DashboardView.tsx';

interface DashboardCalendarSectionProps {
  invoices: InvoiceRecord[];
  selectedFY: string;
  searchQuery: string;
  dueCount: number;
  totalOutstanding: number;
  onNavigate: (tab: NavTab) => void;
  onSelectInvoice: (invoice: InvoiceRecord) => void;
}

interface CustomTask {
  id: string;
  date: string;
  title: string;
  meta: string;
  done: boolean;
}

interface FollowupNote {
  id: string;
  text: string;
  createdAt: string;
}

const TASKS_STORAGE_KEY = 'rashmiSupplyCalendarTasksV1';
const CHECKED_BILLS_KEY = 'rashmiSupplyCheckedScheduleV1';
const NOTES_STORAGE_KEY = 'rashmiSupplyFollowupNotesV1';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

function parseIsoDate(iso: string): { year: number; monthIndex: number; day: number } {
  const [yStr, mStr, dStr] = iso.split('-');
  const year = Number(yStr) || 2026;
  const monthIndex = Math.max(0, Math.min(11, (Number(mStr) || 1) - 1));
  const day = Math.max(1, Math.min(31, Number(dStr) || 1));
  return { year, monthIndex, day };
}

function toIsoDate(year: number, monthIndex: number, day: number): string {
  return `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function toMonthKey(year: number, monthIndex: number): string {
  return `${year}-${String(monthIndex + 1).padStart(2, '0')}`;
}

function buildCalendarCells(
  year: number,
  monthIndex: number,
): Array<{ iso: string; day: number; inCurrentMonth: boolean }> {
  const firstWeekday = new Date(year, monthIndex, 1).getDay();
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const daysInPrevMonth = new Date(year, monthIndex, 0).getDate();
  const totalCells = firstWeekday + daysInMonth > 35 ? 42 : 35;

  const prevMonthDate = new Date(year, monthIndex - 1, 1);
  const nextMonthDate = new Date(year, monthIndex + 1, 1);

  const cells: Array<{ iso: string; day: number; inCurrentMonth: boolean }> = [];
  for (let i = 0; i < totalCells; i++) {
    if (i < firstWeekday) {
      const day = daysInPrevMonth - firstWeekday + i + 1;
      cells.push({
        iso: toIsoDate(prevMonthDate.getFullYear(), prevMonthDate.getMonth(), day),
        day,
        inCurrentMonth: false,
      });
    } else if (i < firstWeekday + daysInMonth) {
      const day = i - firstWeekday + 1;
      cells.push({
        iso: toIsoDate(year, monthIndex, day),
        day,
        inCurrentMonth: true,
      });
    } else {
      const day = i - (firstWeekday + daysInMonth) + 1;
      cells.push({
        iso: toIsoDate(nextMonthDate.getFullYear(), nextMonthDate.getMonth(), day),
        day,
        inCurrentMonth: false,
      });
    }
  }
  return cells;
}

function loadJsonState<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function saveJsonState<T>(key: string, value: T): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage errors
  }
}

export function DashboardCalendarSection({
  invoices,
  selectedFY,
  searchQuery,
  dueCount,
  totalOutstanding,
  onNavigate,
  onSelectInvoice,
}: DashboardCalendarSectionProps) {
  const scopedInvoices = useMemo(
    () => filterInvoices(invoices, { fy: selectedFY, query: searchQuery }),
    [invoices, selectedFY, searchQuery],
  );

  const invoicesByDate = useMemo(() => {
    const map = new Map<string, InvoiceRecord[]>();
    for (const inv of scopedInvoices) {
      const existing = map.get(inv.date);
      if (existing) existing.push(inv);
      else map.set(inv.date, [inv]);
    }
    return map;
  }, [scopedInvoices]);

  const latestIsoDate = useMemo(() => {
    if (scopedInvoices.length === 0) return new Date().toISOString().slice(0, 10);
    return scopedInvoices.reduce(
      (max, inv) => (inv.date > max ? inv.date : max),
      scopedInvoices[0].date,
    );
  }, [scopedInvoices]);

  const [selectedDate, setSelectedDate] = useState<string>(() => latestIsoDate);
  const [viewMonth, setViewMonth] = useState<{ year: number; monthIndex: number }>(() => {
    const { year, monthIndex } = parseIsoDate(latestIsoDate);
    return { year, monthIndex };
  });

  const [customTasks, setCustomTasks] = useState<CustomTask[]>(() =>
    loadJsonState<CustomTask[]>(TASKS_STORAGE_KEY, []),
  );
  const [checkedBillIds, setCheckedBillIds] = useState<string[]>(() =>
    loadJsonState<string[]>(CHECKED_BILLS_KEY, []),
  );
  const [followupNotes, setFollowupNotes] = useState<FollowupNote[]>(() =>
    loadJsonState<FollowupNote[]>(NOTES_STORAGE_KEY, []),
  );

  const [addingTask, setAddingTask] = useState(false);
  const [taskTitle, setTaskTitle] = useState('');
  const [taskMeta, setTaskMeta] = useState('');
  const [noteInput, setNoteInput] = useState('');

  // Keep calendar synced when FY filter moves outside the currently visible month
  useEffect(() => {
    const hasBillsInView = scopedInvoices.some((inv) =>
      inv.date.startsWith(toMonthKey(viewMonth.year, viewMonth.monthIndex)),
    );
    if (!hasBillsInView && scopedInvoices.length > 0) {
      const parsed = parseIsoDate(latestIsoDate);
      setViewMonth({ year: parsed.year, monthIndex: parsed.monthIndex });
      setSelectedDate(latestIsoDate);
    }
  }, [latestIsoDate, scopedInvoices, viewMonth.monthIndex, viewMonth.year]);

  const activeMonthKeys = useMemo(() => {
    const keys = new Set<string>();
    for (const inv of scopedInvoices) {
      keys.add(inv.date.slice(0, 7));
    }
    keys.add(toMonthKey(viewMonth.year, viewMonth.monthIndex));
    return [...keys].sort((a, b) => b.localeCompare(a));
  }, [scopedInvoices, viewMonth.monthIndex, viewMonth.year]);

  const calendarCells = useMemo(
    () => buildCalendarCells(viewMonth.year, viewMonth.monthIndex),
    [viewMonth.year, viewMonth.monthIndex],
  );

  const selectedDayInvoices = useMemo(
    () => invoicesByDate.get(selectedDate) ?? [],
    [invoicesByDate, selectedDate],
  );

  const fallbackPendingInvoices = useMemo(() => {
    if (selectedDayInvoices.length > 0) return [];
    return [...scopedInvoices]
      .filter((inv) => inv.isDue || inv.paymentReceived === null)
      .sort((a, b) => getLiveDueDays(b) - getLiveDueDays(a))
      .slice(0, 3);
  }, [scopedInvoices, selectedDayInvoices.length]);

  const displayScheduleBills =
    selectedDayInvoices.length > 0 ? selectedDayInvoices.slice(0, 4) : fallbackPendingInvoices;

  const dayTasks = useMemo(
    () => customTasks.filter((t) => t.date === selectedDate),
    [customTasks, selectedDate],
  );

  const totalScheduleCount = dayTasks.length + displayScheduleBills.length;

  const recentFeedInvoices = useMemo(() => {
    const dueFirst = [...scopedInvoices].sort((a, b) => {
      if (a.isDue !== b.isDue) return a.isDue ? -1 : 1;
      return b.date.localeCompare(a.date);
    });
    return dueFirst.slice(0, 2);
  }, [scopedInvoices]);

  function handleSelectCell(cell: { iso: string; inCurrentMonth: boolean }) {
    setSelectedDate(cell.iso);
    if (!cell.inCurrentMonth) {
      const parsed = parseIsoDate(cell.iso);
      setViewMonth({ year: parsed.year, monthIndex: parsed.monthIndex });
    }
  }

  function handleStepMonth(delta: number) {
    const d = new Date(viewMonth.year, viewMonth.monthIndex + delta, 1);
    setViewMonth({ year: d.getFullYear(), monthIndex: d.getMonth() });
  }

  function handleJumpToLatest() {
    const parsed = parseIsoDate(latestIsoDate);
    setViewMonth({ year: parsed.year, monthIndex: parsed.monthIndex });
    setSelectedDate(latestIsoDate);
  }

  function toggleBillChecked(id: string) {
    setCheckedBillIds((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      saveJsonState(CHECKED_BILLS_KEY, next);
      return next;
    });
  }

  function handleCreateTask(e: React.FormEvent) {
    e.preventDefault();
    const title = taskTitle.trim();
    if (!title) return;
    const next: CustomTask = {
      id: `task-${Date.now()}`,
      date: selectedDate,
      title,
      meta: taskMeta.trim() || 'Follow-up',
      done: false,
    };
    setCustomTasks((prev) => {
      const updated = [next, ...prev];
      saveJsonState(TASKS_STORAGE_KEY, updated);
      return updated;
    });
    setTaskTitle('');
    setTaskMeta('');
    setAddingTask(false);
  }

  function toggleCustomTask(id: string) {
    setCustomTasks((prev) => {
      const updated = prev.map((t) => (t.id === id ? { ...t, done: !t.done } : t));
      saveJsonState(TASKS_STORAGE_KEY, updated);
      return updated;
    });
  }

  function removeCustomTask(id: string) {
    setCustomTasks((prev) => {
      const updated = prev.filter((t) => t.id !== id);
      saveJsonState(TASKS_STORAGE_KEY, updated);
      return updated;
    });
  }

  function handleAddNote(e: React.FormEvent) {
    e.preventDefault();
    const text = noteInput.trim();
    if (!text) return;
    const timeStr = new Date().toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
    });
    const entry: FollowupNote = {
      id: `note-${Date.now()}`,
      text,
      createdAt: timeStr,
    };
    setFollowupNotes((prev) => {
      const updated = [...prev.slice(-3), entry];
      saveJsonState(NOTES_STORAGE_KEY, updated);
      return updated;
    });
    setNoteInput('');
  }

  const currentMonthKey = toMonthKey(viewMonth.year, viewMonth.monthIndex);

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch min-w-0">
      {/* Left Card: Monthly Calendar + Selected Day Tasks / Bills */}
      <section
        aria-label="Invoice schedule calendar and daily tasks"
        className="xl:col-span-5 bg-[var(--panel)] border border-[var(--bd)] rounded-[4px] p-4 sm:p-5 flex flex-col justify-between gap-4 shadow-xs min-w-0"
      >
        <div>
          {/* Calendar Header */}
          <div className="flex items-center justify-between gap-2 mb-3.5">
            <select
              aria-label="Select calendar month"
              value={currentMonthKey}
              onChange={(e) => {
                const [yStr, mStr] = e.target.value.split('-');
                const yr = Number(yStr);
                const mo = (Number(mStr) || 1) - 1;
                setViewMonth({ year: yr, monthIndex: mo });
              }}
              className="bg-transparent text-[16px] sm:text-[17px] font-bold tracking-tight text-[var(--ink)] cursor-pointer pr-1 py-0.5 rounded-[4px] hover:bg-[var(--hov)]"
            >
              {activeMonthKeys.map((key) => {
                const [yStr, mStr] = key.split('-');
                const yr = Number(yStr);
                const mo = (Number(mStr) || 1) - 1;
                return (
                  <option key={key} value={key} className="bg-[var(--panel)] text-[var(--ink)]">
                    {MONTH_NAMES[mo]}, {yr}
                  </option>
                );
              })}
            </select>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => handleStepMonth(-1)}
                aria-label="Previous month"
                className="p-1.5 rounded-[4px] hover:bg-[var(--hov)] text-[var(--mut)] hover:text-[var(--ink)] transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => handleStepMonth(1)}
                aria-label="Next month"
                className="p-1.5 rounded-[4px] hover:bg-[var(--hov)] text-[var(--mut)] hover:text-[var(--ink)] transition-colors cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={handleJumpToLatest}
                title="Jump to latest invoice date"
                aria-label="Jump to latest invoice date"
                className="p-1.5 rounded-[4px] hover:bg-[var(--hov)] text-[var(--mut)] hover:text-[var(--ink)] transition-colors cursor-pointer"
              >
                <MoreHorizontal className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Weekday Labels */}
          <div className="grid grid-cols-7 text-center text-[11px] font-semibold text-[var(--ink2)] mb-1.5">
            {WEEKDAYS.map((day) => (
              <div key={day} className="py-1">
                {day}
              </div>
            ))}
          </div>

          {/* Calendar Grid */}
          <div className="grid grid-cols-7 gap-y-1 text-center">
            {calendarCells.map((cell) => {
              const bills = invoicesByDate.get(cell.iso) ?? [];
              const hasDue = bills.some((b) => getInvoiceStatus(b) !== 'Paid');
              const hasBills = bills.length > 0;
              const isSelected = selectedDate === cell.iso;
              const dayTotal = bills.reduce((sum, b) => sum + b.grossValue, 0);

              return (
                <div key={cell.iso} className="flex flex-col items-center">
                  <button
                    type="button"
                    onClick={() => handleSelectCell(cell)}
                    title={
                      hasBills
                        ? `${formatDateIN(cell.iso)}: ${bills.length} bill(s) · ${formatINR(dayTotal)}`
                        : formatDateIN(cell.iso)
                    }
                    aria-pressed={isSelected}
                    className={`w-8 h-8 rounded-full text-[12px] font-num flex items-center justify-center transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#f2c744] text-[#1d2140] font-bold shadow-xs'
                        : cell.inCurrentMonth
                          ? 'text-[var(--ink)] hover:bg-[var(--hov)] font-medium'
                          : 'text-[var(--mut)]/50 hover:bg-[var(--hov)]'
                    }`}
                  >
                    {cell.day}
                  </button>
                  <span
                    aria-hidden="true"
                    className={`w-1.5 h-1.5 rounded-full mt-0.5 ${
                      hasBills
                        ? hasDue
                          ? 'bg-[#e85a6b]'
                          : 'bg-[var(--b1)]'
                        : 'bg-transparent'
                    }`}
                  />
                </div>
              );
            })}
          </div>
        </div>

        {/* To-Do List / Selected Date Schedule */}
        <div className="pt-3 border-t border-[var(--bd)] flex flex-col gap-2.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[13.5px] font-bold text-[var(--ink)]">
              To-Do List{' '}
              <span className="text-[11.5px] font-semibold text-[var(--mut)]">
                · {formatDateIN(selectedDate)}
              </span>{' '}
              <span className="text-[var(--mut)] font-num font-semibold">
                ({totalScheduleCount})
              </span>
            </h3>
            <button
              type="button"
              onClick={() => setAddingTask((prev) => !prev)}
              aria-label="Add to-do item"
              title="Add to-do item"
              className="w-7 h-7 rounded-[4px] bg-[var(--in)] hover:bg-[var(--hov)] border border-[var(--bd)] grid place-items-center text-[var(--ink)] transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          {addingTask && (
            <form
              onSubmit={handleCreateTask}
              className="rounded-xl bg-[var(--in)] border border-[var(--bd)] p-2.5 flex flex-col gap-2"
            >
              <input
                type="text"
                value={taskTitle}
                onChange={(e) => setTaskTitle(e.target.value)}
                placeholder={`To-do for ${formatDateIN(selectedDate)}...`}
                className="w-full bg-[var(--panel)] border border-[var(--bd)] rounded-[4px] px-2.5 py-1.5 text-[12px] text-[var(--ink)]"
              />
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={taskMeta}
                  onChange={(e) => setTaskMeta(e.target.value)}
                  placeholder="Time or note (e.g. 11:00 AM)"
                  className="flex-1 min-w-0 bg-[var(--panel)] border border-[var(--bd)] rounded-[4px] px-2.5 py-1.5 text-[11.5px] text-[var(--ink)]"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 rounded-[4px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-[11.5px] font-bold cursor-pointer shrink-0"
                >
                  Add
                </button>
              </div>
            </form>
          )}

          <div className="flex flex-col gap-2 max-h-[210px] overflow-y-auto pr-0.5">
            {dayTasks.map((task) => (
              <div
                key={task.id}
                className="rounded-xl bg-[var(--in)] border border-[var(--bd)] px-3 py-2 flex items-center justify-between gap-2"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => toggleCustomTask(task.id)}
                    aria-label={task.done ? 'Mark task incomplete' : 'Mark task complete'}
                    className={`w-4 h-4 rounded-sm border grid place-items-center shrink-0 transition-colors cursor-pointer ${
                      task.done
                        ? 'bg-[var(--accent)] border-[var(--accent)] text-[var(--accent-fg)]'
                        : 'border-[var(--mut)]/50 bg-[var(--panel)]'
                    }`}
                  >
                    {task.done && <Check className="w-3 h-3" aria-hidden="true" />}
                  </button>
                  <span
                    className={`text-[12px] font-medium truncate ${
                      task.done ? 'line-through text-[var(--mut)]' : 'text-[var(--ink)]'
                    }`}
                  >
                    {task.title}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="text-[10.5px] font-semibold font-num text-[var(--accent-soft-fg)]">
                    {task.meta}
                  </span>
                  <button
                    type="button"
                    onClick={() => removeCustomTask(task.id)}
                    aria-label="Delete task"
                    className="p-0.5 text-[var(--mut)] hover:text-rose-500 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" aria-hidden="true" />
                  </button>
                </div>
              </div>
            ))}

            {displayScheduleBills.length === 0 && dayTasks.length === 0 ? (
              <div className="rounded-xl bg-[var(--in)] border border-[var(--bd)] py-5 text-center text-[11.5px] text-[var(--mut)]">
                No scheduled bills for this date. Click + to add a reminder.
              </div>
            ) : (
              displayScheduleBills.map((inv) => {
                const status = getInvoiceStatus(inv);
                const checked = checkedBillIds.includes(inv.id) || status === 'Paid';
                const amt = status === 'Paid' ? inv.grossValue : getOutstandingForInvoice(inv);
                return (
                  <div
                    key={inv.id}
                    className="rounded-xl bg-[var(--in)] hover:bg-[var(--hov)] border border-[var(--bd)] px-3 py-2 flex items-center justify-between gap-2.5 transition-colors"
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => toggleBillChecked(inv.id)}
                        aria-label={`Toggle check for ${formatInvoiceNo(inv.invoiceNo)}`}
                        className={`w-4 h-4 rounded-sm border grid place-items-center shrink-0 transition-colors cursor-pointer ${
                          checked
                            ? 'bg-[var(--accent)] border-[var(--accent)] text-[var(--accent-fg)]'
                            : 'border-[var(--mut)]/50 bg-[var(--panel)]'
                        }`}
                      >
                        {checked && <Check className="w-3 h-3" aria-hidden="true" />}
                      </button>

                      <button
                        type="button"
                        onClick={() => onSelectInvoice(inv)}
                        className="text-left min-w-0 flex-1 cursor-pointer"
                      >
                        <div className="text-[12px] font-semibold text-[var(--ink)] truncate">
                          {formatInvoiceNo(inv.invoiceNo)}
                        </div>
                        <div className="text-[10.5px] text-[var(--mut)] truncate">
                          {getCompanyName(inv.companyIndex)}
                        </div>
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => onSelectInvoice(inv)}
                      className={`text-[11px] font-bold font-num shrink-0 cursor-pointer ${
                        status === 'Due'
                          ? 'text-rose-600 dark:text-rose-300'
                          : status === 'Paid'
                            ? 'text-emerald-700 dark:text-emerald-300'
                            : 'text-[var(--accent-soft-fg)]'
                      }`}
                    >
                      {formatINR(amt)}
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </section>

      {/* Right Column: Notification Banner + Client Follow-ups */}
      <div className="xl:col-span-7 flex flex-col gap-4 min-w-0">
        {/* Top Card: Notification Alert Banner */}
        <section
          aria-label="Payment notifications"
          className="bg-[var(--panel)] border border-[var(--bd)] rounded-[4px] p-4 sm:p-5 flex flex-col gap-3 shadow-xs"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[15px] font-bold text-[var(--ink)]">Notification</h2>
            <button
              type="button"
              onClick={() => onNavigate('payments')}
              className="text-[11.5px] font-semibold text-[var(--accent-soft-fg)] hover:underline cursor-pointer"
            >
              View all
            </button>
          </div>

          <div className="relative overflow-hidden rounded-[4px] p-4 bg-gradient-to-br from-[var(--navy)] via-[var(--navy2)] to-[var(--navy-deep)] text-white flex flex-wrap items-center justify-between gap-3">
            {/* Decorative rings */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-5 -bottom-7 w-24 h-24 rounded-full border border-white/15"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-1 -bottom-3 w-14 h-14 rounded-full border border-white/15"
            />

            <div className="relative z-10 flex items-center gap-3 min-w-0 flex-1">
              <span className="w-11 h-11 rounded-[4px] bg-white/15 border border-white/15 grid place-items-center shrink-0">
                <BellRing className="w-5 h-5 text-[#f2c744]" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <div className="text-[14px] font-bold leading-snug text-white">
                  {dueCount > 0
                    ? `${dueCount} overdue bills need payment follow-up`
                    : `All ${formatFYShort(selectedFY)} invoices are on track`}
                </div>
                <div className="text-[11.5px] text-white/75 mt-0.5 font-num">
                  {dueCount > 0
                    ? `${formatINR(totalOutstanding)} total receivable · Latest ${formatDateIN(latestIsoDate)}`
                    : `Latest entry · ${formatDateIN(latestIsoDate)}`}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onNavigate(dueCount > 0 ? 'payments' : 'invoices')}
              className="relative z-10 px-4 py-2 rounded-[4px] bg-[#f2c744] hover:bg-[#eab322] text-[#1d2140] text-[11.5px] font-bold shadow-xs transition-colors cursor-pointer shrink-0"
            >
              {dueCount > 0 ? 'Review Due Bills' : 'Open Ledger'}
            </button>
          </div>
        </section>

        {/* Bottom Card: Client Follow-ups & Quick Notes */}
        <section
          aria-label="Client payment follow-up notes"
          className="flex-1 bg-[var(--panel)] border border-[var(--bd)] rounded-[4px] p-4 sm:p-5 flex flex-col justify-between gap-3 shadow-xs min-w-0"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-[15px] font-bold text-[var(--ink)]">
              Client Follow-ups
            </h2>

            <button
              type="button"
              onClick={() => onNavigate('clients')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[4px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-[11.5px] font-semibold transition-colors cursor-pointer"
            >
              Open Clients
            </button>
          </div>

          <div className="flex-1 rounded-[4px] bg-[var(--in)] border border-[var(--bd)] p-3 flex flex-col justify-between gap-3">
            <div className="flex flex-col gap-2.5">
              {recentFeedInvoices.map((inv) => {
                const status = getInvoiceStatus(inv);
                const val = status === 'Paid' ? inv.grossValue : getOutstandingForInvoice(inv);
                return (
                  <button
                    key={inv.id}
                    type="button"
                    onClick={() => onSelectInvoice(inv)}
                    className="w-full text-left rounded-[4px] bg-[var(--panel)] hover:bg-[var(--hov)] border border-[var(--bd)] px-3 py-2 shadow-2xs transition-colors cursor-pointer"
                  >
                    <div className="text-[12px] font-medium text-[var(--ink)]">
                      <strong className="font-num">{formatInvoiceNo(inv.invoiceNo)}</strong> ·{' '}
                      <span className="font-num font-bold">{formatINR(val)}</span> ({status})
                    </div>
                    <div className="text-[10px] text-[var(--mut)] mt-0.5">
                      {getCompanyName(inv.companyIndex)} · {formatDateIN(inv.date)}
                    </div>
                  </button>
                );
              })}

              {followupNotes.length === 0 ? (
                <div className="flex justify-end">
                  <div className="rounded-xl bg-[var(--accent-soft)] text-[var(--accent-soft-fg)] px-3 py-2 text-[11.5px] font-medium max-w-[85%]">
                    Tracking {dueCount} pending payment follow-ups for {formatFYShort(selectedFY)}.
                  </div>
                </div>
              ) : (
                followupNotes.slice(-2).map((note) => (
                  <div key={note.id} className="flex justify-end">
                    <div className="rounded-xl bg-[var(--accent-soft)] text-[var(--accent-soft-fg)] px-3 py-2 text-[11.5px] font-medium max-w-[85%]">
                      <div>{note.text}</div>
                      <div className="text-[9.5px] opacity-75 text-right mt-0.5">
                        {note.createdAt}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>

            <form
              onSubmit={handleAddNote}
              className="flex items-center gap-2 bg-[var(--panel)] border border-[var(--bd)] rounded-[4px] px-3 py-1.5"
            >
              <input
                type="text"
                value={noteInput}
                onChange={(e) => setNoteInput(e.target.value)}
                placeholder="Write a payment follow-up note..."
                aria-label="Write a payment follow-up note"
                className="flex-1 min-w-0 bg-transparent text-[12px] text-[var(--ink)] placeholder:text-[var(--mut)] focus:outline-none"
              />
              <button
                type="submit"
                aria-label="Add follow-up note"
                className="p-1.5 rounded-[4px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] transition-colors cursor-pointer shrink-0"
              >
                <Send className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </form>
          </div>
        </section>
      </div>
    </div>
  );
}
