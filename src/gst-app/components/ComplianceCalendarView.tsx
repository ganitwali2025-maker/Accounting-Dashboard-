import { useEffect, useMemo, useState } from 'react';
import { ViewType } from '../types/gst';
import { MN } from '../utils/gstFormat';

interface ComplianceCalendarViewProps {
  fy: string;
  month: string;
  setView: (v: ViewType) => void;
}

type DueKind = 'monthly' | 'critical' | 'itc';

interface CalendarDeadline {
  id: string;
  dayNum: number;
  dayLabel: string;
  form: string;
  title: string;
  section: string;
  tone: 'lavender' | 'peach' | 'coral' | 'mint' | 'yellow' | 'sky';
  dueKind: DueKind;
  targetView: ViewType;
  description: string;
}

const FULL_MONTHS = [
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
  'December'
];

const WEEKDAYS_MON = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const SCHEDULE_ITEMS: CalendarDeadline[] = [
  {
    id: 'gstr7-8',
    dayNum: 10,
    dayLabel: '10th',
    form: 'GSTR-7 / GSTR-8',
    title: 'GST TDS & TCS Statements',
    section: 'Sec 51 & 52',
    tone: 'lavender',
    dueKind: 'monthly',
    targetView: 'steps',
    description: 'TDS & TCS e-commerce deduction statements.'
  },
  {
    id: 'gstr1',
    dayNum: 11,
    dayLabel: '11th',
    form: 'GSTR-1 Outward',
    title: 'Sales & Outward Supplies',
    section: 'Sec 37 · Rule 59',
    tone: 'peach',
    dueKind: 'critical',
    targetView: 'g1',
    description: 'Declare B2B, B2C, Exports & Credit Notes.'
  },
  {
    id: 'iff',
    dayNum: 13,
    dayLabel: '13th',
    form: 'IFF / GSTR-1A',
    title: 'QRMP Invoice Furnishing',
    section: 'Rule 59(2)',
    tone: 'coral',
    dueKind: 'monthly',
    targetView: 'g1',
    description: 'Optional B2B invoice upload for QRMP M1/M2.'
  },
  {
    id: 'gstr2b',
    dayNum: 14,
    dayLabel: '14th',
    form: 'GSTR-2B Statement',
    title: 'Auto-Drafted ITC Credit',
    section: 'Rule 60 · 36(4)',
    tone: 'mint',
    dueKind: 'itc',
    targetView: 'itc',
    description: 'Reconcile supplier credits vs Purchase Books.'
  },
  {
    id: 'gstr3b',
    dayNum: 20,
    dayLabel: '20th',
    form: 'GSTR-3B Return',
    title: 'ITC Offset & Cash Payment',
    section: 'Sec 39 · Rule 88A',
    tone: 'yellow',
    dueKind: 'critical',
    targetView: 'liab',
    description: 'Monthly tax discharge via ITC & Cash Ledger.'
  },
  {
    id: 'qrmp-3b',
    dayNum: 22,
    dayLabel: '22/24',
    form: 'GSTR-3B (QRMP)',
    title: 'Quarterly Return Filing',
    section: 'Category X / Y States',
    tone: 'sky',
    dueKind: 'monthly',
    targetView: 'liab',
    description: 'Quarterly summary filing after quarter-end.'
  },
  {
    id: 'pmt06',
    dayNum: 25,
    dayLabel: '25th',
    form: 'PMT-06 Challan',
    title: 'QRMP Monthly Tax Deposit',
    section: 'Rule 61(3)',
    tone: 'lavender',
    dueKind: 'monthly',
    targetView: 'liab',
    description: 'Monthly fixed-sum / self-assessed challan.'
  },
  {
    id: 'gstr9',
    dayNum: 31,
    dayLabel: '31 Dec',
    form: 'GSTR-9 / 9C',
    title: 'Annual Return & Recon',
    section: 'Sec 44 · Rule 80',
    tone: 'mint',
    dueKind: 'itc',
    targetView: 'steps',
    description: 'Annual turnover, HSN & ITC tie-out filing.'
  }
];

function resolveMonthYear(fy: string, month: string): { monthIdx: number; year: number } {
  const startYear = Number((fy || '').match(/\d{4}/)?.[0]) || 2026;
  const short = (month || '').trim().slice(0, 3).toLowerCase();
  const foundIdx = MN.findIndex((m) => m.toLowerCase() === short);
  const monthIdx = foundIdx >= 0 ? foundIdx : 10;
  const year = monthIdx >= 3 ? startYear : startYear + 1;
  return { monthIdx, year };
}

export default function ComplianceCalendarView({ fy, month, setView }: ComplianceCalendarViewProps) {
  const initial = useMemo(() => resolveMonthYear(fy, month), [fy, month]);
  const [calMonth, setCalMonth] = useState<number>(initial.monthIdx);
  const [calYear, setCalYear] = useState<number>(initial.year);
  const [selectedDay, setSelectedDay] = useState<number>(11);
  const [milestoneIdx, setMilestoneIdx] = useState<number>(1); // Default GSTR-1 (11th)

  useEffect(() => {
    setCalMonth(initial.monthIdx);
    setCalYear(initial.year);
  }, [initial.monthIdx, initial.year]);

  const activeMilestone = SCHEDULE_ITEMS[milestoneIdx % SCHEDULE_ITEMS.length];

  // Build Mon..Sun calendar cells
  const calendarCells = useMemo(() => {
    const jsDow = new Date(calYear, calMonth, 1).getDay(); // 0 Sun..6 Sat
    const monOffset = (jsDow + 6) % 7; // Convert to 0 Mon..6 Sun
    const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
    const prevMonthDays = new Date(calYear, calMonth, 0).getDate();

    const kindMap = new Map<number, DueKind>();
    SCHEDULE_ITEMS.forEach((item) => {
      if (item.id === 'gstr9' && calMonth !== 11) return;
      kindMap.set(item.dayNum, item.dueKind);
    });

    const cells: { day: number; inMonth: boolean; dueKind?: DueKind }[] = [];
    for (let i = monOffset - 1; i >= 0; i--) {
      cells.push({ day: prevMonthDays - i, inMonth: false });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({ day: d, inMonth: true, dueKind: kindMap.get(d) });
    }
    const rem = cells.length % 7 === 0 ? 0 : 7 - (cells.length % 7);
    for (let d = 1; d <= rem; d++) {
      cells.push({ day: d, inMonth: false });
    }
    return cells;
  }, [calYear, calMonth]);

  const shiftMonth = (delta: number) => {
    const dt = new Date(calYear, calMonth + delta, 1);
    setCalMonth(dt.getMonth());
    setCalYear(dt.getFullYear());
  };

  const handleSelectDay = (day: number) => {
    setSelectedDay(day);
    const matchIdx = SCHEDULE_ITEMS.findIndex((item) => item.dayNum === day);
    if (matchIdx >= 0) {
      setMilestoneIdx(matchIdx);
    }
  };

  const cycleMilestone = (delta: number) => {
    const nextIdx = (milestoneIdx + delta + SCHEDULE_ITEMS.length) % SCHEDULE_ITEMS.length;
    setMilestoneIdx(nextIdx);
    setSelectedDay(SCHEDULE_ITEMS[nextIdx].dayNum);
  };

  // Right ring gauge math (270 deg open arc from 135 deg to 405 deg)
  const daysTo3B = selectedDay <= 20 ? 20 - selectedDay : Math.max(0, 30 - selectedDay + 20);
  const progressPct = Math.max(8, Math.min(100, Math.round(((30 - daysTo3B) / 30) * 100)));
  const ringR = 54;
  const ringCircumference = 2 * Math.PI * ringR;
  const arcSpan = ringCircumference * 0.75; // 270 deg open arc
  const arcFilled = (progressPct / 100) * arcSpan;

  return (
    <section className="cal3-page">
      <div className="cal3-shell">
        {/* 1. LEFT COLUMN: Timetable / Vertical Scrollable GST Schedule */}
        <div className="card cal3-timeline-card">
          <div className="cal3-timeline-head">
            <div>
              <h3>Filing Schedule</h3>
              <p>
                {selectedDay} {FULL_MONTHS[calMonth]} {calYear} · Statutory Milestones
              </p>
            </div>
            <span className="cal3-date-chip">
              <span>
                {String(selectedDay).padStart(2, '0')}-{MN[calMonth]}-{calYear}
              </span>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="3" y="4" width="18" height="18" rx="2" />
                <line x1="16" y1="2" x2="16" y2="6" />
                <line x1="8" y1="2" x2="8" y2="6" />
                <line x1="3" y1="10" x2="21" y2="10" />
              </svg>
            </span>
          </div>

          <div className="cal3-timeline-scroll">
            {SCHEDULE_ITEMS.map((item, idx) => {
              const isSelected = selectedDay === item.dayNum;
              return (
                <div key={item.id} className="cal3-slot-row">
                  <span className="cal3-slot-time">{item.dayLabel}</span>
                  <div className="cal3-slot-track">
                    <button
                      type="button"
                      className={`cal3-pill-card tone-${item.tone} ${isSelected ? 'is-selected' : ''}`}
                      onClick={() => {
                        setSelectedDay(item.dayNum);
                        setMilestoneIdx(idx);
                      }}
                    >
                      <span className="cal3-pill-icon" aria-hidden="true">
                        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                          <polyline points="14 2 14 8 20 8" />
                        </svg>
                      </span>
                      <span className="cal3-pill-text">
                        <strong>{item.form}</strong>
                        <small>
                          {item.title} · {item.section}
                        </small>
                      </span>
                      <span className="cal3-pill-due">{item.dayLabel}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* 2. MIDDLE COLUMN: Top Key Return Dates + Bottom Monthly Calendar */}
        <div className="cal3-mid-col">
          {/* Top: Highlighted Due Milestone Stepper */}
          <div className="card cal3-marks-card">
            <div className="cal3-mid-head">
              <div>
                <h3>Key Return Dates</h3>
                <p>
                  {FULL_MONTHS[calMonth]} {calYear} · {fy}
                </p>
              </div>
              <button
                type="button"
                className="itc-details-link"
                onClick={() => setView(activeMilestone.targetView)}
              >
                Open Module ↗
              </button>
            </div>

            <div className="cal3-orbit-row">
              <button
                type="button"
                className="cal3-orbit-arrow"
                onClick={() => cycleMilestone(-1)}
                aria-label="Previous Return"
              >
                ←
              </button>

              <div className="cal3-orbit-dots">
                <button
                  type="button"
                  className="cal3-hero-circle"
                  onClick={() => setView(activeMilestone.targetView)}
                  title={`Open ${activeMilestone.form}`}
                >
                  {activeMilestone.dayNum}
                </button>
                {[1, 2, 3].map((offset) => {
                  const nextIdx = (milestoneIdx + offset) % SCHEDULE_ITEMS.length;
                  const nextItem = SCHEDULE_ITEMS[nextIdx];
                  return (
                    <button
                      key={nextItem.id}
                      type="button"
                      className="cal3-sub-circle"
                      onClick={() => {
                        setMilestoneIdx(nextIdx);
                        setSelectedDay(nextItem.dayNum);
                      }}
                      title={nextItem.form}
                    >
                      {nextItem.dayNum}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                className="cal3-orbit-arrow"
                onClick={() => cycleMilestone(1)}
                aria-label="Next Return"
              >
                →
              </button>
            </div>

            <div className="cal3-orbit-caption">
              <strong>{activeMilestone.form}</strong>
              <span>{activeMilestone.description}</span>
            </div>
          </div>

          {/* Bottom: Monthly Due Calendar Grid */}
          <div className="card cal3-grid-card">
            <div className="cal3-mid-head">
              <div>
                <h3>Monthly Due Dates</h3>
                <p>
                  {FULL_MONTHS[calMonth]} {calYear}
                </p>
              </div>
              <div className="cal-month-arrows">
                <button type="button" onClick={() => shiftMonth(-1)} aria-label="Previous Month">
                  ‹
                </button>
                <button type="button" onClick={() => shiftMonth(1)} aria-label="Next Month">
                  ›
                </button>
              </div>
            </div>

            <div className="cal3-weekdays">
              {WEEKDAYS_MON.map((wd) => (
                <span key={wd}>{wd}</span>
              ))}
            </div>

            <div className="cal3-days">
              {calendarCells.map((cell, idx) => {
                const isSelected = cell.inMonth && cell.day === selectedDay;
                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={!cell.inMonth}
                    onClick={() => cell.inMonth && handleSelectDay(cell.day)}
                    className={`cal3-day ${!cell.inMonth ? 'is-muted' : ''} ${
                      cell.dueKind ? `is-${cell.dueKind}` : ''
                    } ${isSelected ? 'is-active' : ''}`}
                  >
                    <span>{cell.day}</span>
                  </button>
                );
              })}
            </div>

            <div className="cal3-legend">
              <span>
                <i className="is-monthly" /> Monthly
              </span>
              <span>
                <i className="is-critical" /> Critical Return
              </span>
              <span>
                <i className="is-itc" /> ITC / Annual
              </span>
            </div>
          </div>
        </div>

        {/* 3. RIGHT COLUMN: Entity Summary + Countdown Gauge */}
        <aside className="card cal3-side-card">
          <div className="cal3-side-head">
            <h3>GST Compliance</h3>
            <span>{fy} · Return Desk</span>
          </div>

          <div className="cal3-stat-cards">
            <div className="cal3-stat-box">
              <div>
                <small>Next Due Day</small>
                <strong className="is-orange">{activeMilestone.dayLabel}</strong>
              </div>
              <span className="cal3-stat-badge is-orange">3B / R1</span>
            </div>

            <div className="cal3-stat-box">
              <div>
                <small>Late Fee (Sec 47)</small>
                <strong className="is-navy">₹50/day</strong>
              </div>
              <span className="cal3-stat-badge is-navy">₹20 Nil</span>
            </div>

            <div className="cal3-stat-box">
              <div>
                <small>Interest (Sec 50)</small>
                <strong className="is-orange">18% p.a.</strong>
              </div>
              <span className="cal3-stat-badge is-green">Sec 16(4)</span>
            </div>
          </div>

          <div className="cal3-ring-wrap">
            <span className="cal3-ring-lbl is-top">50</span>
            <span className="cal3-ring-lbl is-left">25</span>
            <span className="cal3-ring-lbl is-right">75</span>
            <span className="cal3-ring-lbl is-bl">0</span>
            <span className="cal3-ring-lbl is-br">100</span>

            <svg viewBox="0 0 140 140" className="cal3-ring-svg" aria-hidden="true">
              <circle
                cx="70"
                cy="70"
                r={ringR}
                fill="none"
                stroke="#F1F5F9"
                strokeWidth="9"
                strokeLinecap="round"
                strokeDasharray={`${arcSpan} ${ringCircumference}`}
                transform="rotate(135 70 70)"
              />
              <circle
                cx="70"
                cy="70"
                r={ringR}
                fill="none"
                className="cal3-ring-arc"
                strokeWidth="9"
                strokeLinecap="round"
                strokeDasharray={`${arcFilled} ${ringCircumference}`}
                transform="rotate(135 70 70)"
              />
            </svg>

            <div className="cal3-ring-center">
              <small>Until GSTR-3B</small>
              <strong>{daysTo3B} days</strong>
            </div>
          </div>

          <button type="button" className="cal3-side-foot" onClick={() => setView('steps')}>
            <span>Open Working Steps</span>
            <span className="cal3-foot-icon" aria-hidden="true">→</span>
          </button>
        </aside>
      </div>
    </section>
  );
}
