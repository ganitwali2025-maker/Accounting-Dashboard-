import { useMemo, useState } from 'react';
import { InvoiceRecord, MonthlyStats, ViewType } from '../types/gst';
import { dmy, fm, inr } from '../utils/gstFormat';
import { updateQueryParams } from '../utils/router';

interface DashboardOverviewViewProps {
  fy: string;
  setFy: (fy: string) => void;
  month: string;
  setMonth: (month: string) => void;
  monthlyData?: Record<string, MonthlyStats>;
  invoices?: InvoiceRecord[];
  setView: (view: ViewType) => void;
  showToast?: (msg: string) => void;
}

const FY_MONTHS = ['Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec', 'Jan', 'Feb', 'Mar'];
const AVATAR_TONES = ['sage', 'rose', 'honey', 'blue'] as const;

type LogFilter = 'all' | 'b2b' | 'synced' | 'pending';

function formatCompactInr(val: number): string {
  const abs = Math.abs(val);
  if (abs >= 10000000) return `₹${(val / 10000000).toFixed(1)}Cr`;
  if (abs >= 100000) return `₹${(val / 100000).toFixed(1)}L`;
  if (abs >= 1000) return `₹${Math.round(val / 1000)}k`;
  return `₹${Math.round(val)}`;
}

function partyInitials(name: string): string {
  const parts = (name || 'GS').trim().split(/\s+/).filter(Boolean);
  return (parts.slice(0, 2).map((p) => p[0]?.toUpperCase() || '').join('') || 'GS');
}

export default function DashboardOverviewView({
  fy,
  setFy,
  month,
  setMonth,
  monthlyData = {},
  invoices = [],
  setView,
  showToast
}: DashboardOverviewViewProps) {
  const [hoveredMonth, setHoveredMonth] = useState<string | null>(null);
  const [chartScope, setChartScope] = useState<'mo' | 'yr'>('mo');
  const [logFilter, setLogFilter] = useState<LogFilter>('all');
  const [activeInvoice, setActiveInvoice] = useState<InvoiceRecord | null>(null);

  const fallbackStats: MonthlyStats = {
    liability: [0, 0, 0],
    itc: [0, 0, 0],
    rec: { matchRate: 0, booksItc: 0, gstr2bItc: 0, ineligible: 0 }
  };

  const sum = (a: number[]) => (a || []).reduce((x, y) => x + y, 0);

  const allMonthsSum: MonthlyStats = useMemo(() => {
    const list = Object.values(monthlyData || {});
    if (!list.length) return fallbackStats;
    const l0 = list.reduce((acc, x) => acc + (x.liability?.[0] || 0), 0);
    const l1 = list.reduce((acc, x) => acc + (x.liability?.[1] || 0), 0);
    const l2 = list.reduce((acc, x) => acc + (x.liability?.[2] || 0), 0);
    const i0 = list.reduce((acc, x) => acc + (x.itc?.[0] || 0), 0);
    const i1 = list.reduce((acc, x) => acc + (x.itc?.[1] || 0), 0);
    const i2 = list.reduce((acc, x) => acc + (x.itc?.[2] || 0), 0);
    const bItc = list.reduce((acc, x) => acc + (x.rec?.booksItc || 0), 0);
    const gItc = list.reduce((acc, x) => acc + (x.rec?.gstr2bItc || 0), 0);
    const inel = list.reduce((acc, x) => acc + (x.rec?.ineligible || 0), 0);
    const avgMatch = Math.round(list.reduce((acc, x) => acc + (x.rec?.matchRate || 0), 0) / list.length);
    return {
      liability: [l0, l1, l2],
      itc: [i0, i1, i2],
      rec: { matchRate: avgMatch, booksItc: bItc, gstr2bItc: gItc, ineligible: inel }
    };
  }, [monthlyData]);

  const cur = useMemo(() => {
    if (!monthlyData) return fallbackStats;
    if (!month || month.toUpperCase() === 'ALL') return allMonthsSum;
    const cleanMonth = month.trim().toLowerCase();
    const exact = monthlyData[month];
    if (exact) return exact;
    const matched = Object.entries(monthlyData).find(
      ([k]) => k.toLowerCase().startsWith(cleanMonth) || cleanMonth.startsWith(k.toLowerCase().slice(0, 3))
    );
    return matched ? matched[1] : fallbackStats;
  }, [month, monthlyData, allMonthsSum]);

  const l = cur.liability || [0, 0, 0];
  const i = cur.itc || [0, 0, 0];
  const totalLiab = sum(l);
  const totalItc = sum(i);
  const cashPayable = sum(l.map((v, k) => Math.max(0, v - (i[k] || 0))));
  const itcAdjusted = Math.max(0, totalLiab - cashPayable);
  const matchRate = Math.round(cur.rec?.matchRate || 0);
  const coveragePct = totalLiab > 0 ? Math.min(100, Math.round((totalItc / totalLiab) * 100)) : 0;

  // Row 2A: 4-Segment Donut Breakdown
  const donutSegments = useMemo(() => {
    const raw = [
      { key: 'igst', label: 'IGST Tax', val: l[0] || 0, colorVar: 'var(--chart-sage)' },
      { key: 'cgst', label: 'CGST Tax', val: l[1] || 0, colorVar: 'var(--chart-honey)' },
      { key: 'sgst', label: 'SGST Tax', val: l[2] || 0, colorVar: 'var(--chart-blue)' },
      { key: 'cash', label: 'Cash Payable', val: cashPayable, colorVar: 'var(--chart-rose)' }
    ];
    const total = raw.reduce((acc, s) => acc + s.val, 0) || 1;
    let offset = 0;
    const r = 42;
    const c = 2 * Math.PI * r;
    return raw.map((seg) => {
      const pct = Math.round((seg.val / total) * 100);
      const len = (seg.val / total) * c;
      const strokeDasharray = `${len} ${Math.max(0, c - len)}`;
      const strokeDashoffset = -offset;
      offset += len;
      return { ...seg, pct, strokeDasharray, strokeDashoffset };
    });
  }, [l, cashPayable]);

  // Row 2B: 12-Month Paired Column Chart (Liability vs Eligible ITC)
  const monthlySeries = useMemo(() => {
    return FY_MONTHS.map((mKey) => {
      const entry = Object.entries(monthlyData || {}).find(([k]) =>
        k.toLowerCase().startsWith(mKey.toLowerCase())
      );
      const data = entry?.[1] || fallbackStats;
      const liabVal = sum(data.liability || [0, 0, 0]);
      const itcVal = sum(data.itc || [0, 0, 0]);
      return {
        month: mKey,
        fullKey: entry?.[0] || mKey,
        liabVal,
        itcVal
      };
    });
  }, [monthlyData]);

  const maxColVal = Math.max(
    ...monthlySeries.map((m) => Math.max(m.liabVal, m.itcVal)),
    1
  );

  // Row 2C: Head Breakdown
  const headRows = useMemo(() => {
    const items = [
      { key: 'IGST Pool', val: l[0] || 0, tone: 'sage' },
      { key: 'CGST Pool', val: l[1] || 0, tone: 'honey' },
      { key: 'SGST Pool', val: l[2] || 0, tone: 'blue' },
      { key: 'Cash Outflow', val: cashPayable, tone: 'rose' }
    ];
    const maxHead = Math.max(...items.map((x) => x.val), 1);
    return items.map((x) => ({
      ...x,
      pct: Math.round((x.val / maxHead) * 100)
    }));
  }, [l, cashPayable]);

  // Row 3: Live GSTR-1 Invoice Log
  const recentInvoices = useMemo(() => {
    const fyFiltered = (invoices || []).filter((inv) => {
      if (!fy || inv.fy === fy) return true;
      return false;
    });
    const byStatus = fyFiltered.filter((inv) => {
      if (logFilter === 'b2b') return Boolean(inv.g && inv.g.trim().length >= 10);
      if (logFilter === 'synced') return Boolean(inv.sheetSynced);
      if (logFilter === 'pending') return !inv.sheetSynced;
      return true;
    });
    return byStatus.slice(0, 6);
  }, [invoices, fy, logFilter]);

  return (
    <section id="v-overview" className="wf-ov-page">
      {/* Row 1: 4 Pastel-Header KPI Cards */}
      <div className="wf-kpi-grid">
        <button type="button" className="wf-kpi-card" onClick={() => setView('liab')}>
          <div className="wf-kpi-head is-sage">
            <span>Output Liability</span>
            <span className="wf-kpi-dot is-sage" />
          </div>
          <div className="wf-kpi-body">
            <strong>{inr(totalLiab)}</strong>
            <small>{matchRate}% 2B match · {month === 'ALL' ? fy : month}</small>
          </div>
        </button>

        <button type="button" className="wf-kpi-card" onClick={() => setView('liab')}>
          <div className="wf-kpi-head is-rose">
            <span>Net Cash Payable</span>
            <span className="wf-kpi-dot is-rose" />
          </div>
          <div className="wf-kpi-body">
            <strong>{inr(cashPayable)}</strong>
            <small>After eligible ITC offset</small>
          </div>
        </button>

        <button type="button" className="wf-kpi-card" onClick={() => setView('itc')}>
          <div className="wf-kpi-head is-honey">
            <span>Eligible Input ITC</span>
            <span className="wf-kpi-dot is-honey" />
          </div>
          <div className="wf-kpi-body">
            <strong>{inr(totalItc)}</strong>
            <small>Books &amp; GSTR-2B credit</small>
          </div>
        </button>

        <button type="button" className="wf-kpi-card" onClick={() => setView('steps')}>
          <div className="wf-kpi-head is-blue">
            <span>ITC Utilised</span>
            <span className="wf-kpi-dot is-blue" />
          </div>
          <div className="wf-kpi-body">
            <strong>{inr(itcAdjusted)}</strong>
            <small>{coveragePct}% liability coverage</small>
          </div>
        </button>
      </div>

      {/* Row 2: 3 Pastel Chart Panels */}
      <div className="wf-charts-grid">
        {/* Panel 1: 4-Segment SVG Donut Chart */}
        <div className="wf-panel-card">
          <div className="wf-panel-head">
            <div>
              <h3>Tax &amp; Credit Mix</h3>
              <small>{month === 'ALL' ? fy : `${month} · ${fy}`}</small>
            </div>
            <button type="button" className="wf-panel-link" onClick={() => setView('liab')}>
              Liability ↗
            </button>
          </div>

          <div className="wf-donut-wrap">
            <svg viewBox="0 0 110 110" className="wf-donut-svg" aria-label="Tax and cash mix chart">
              <circle cx="55" cy="55" r="42" fill="none" stroke="var(--th-surface)" strokeWidth="14" />
              {donutSegments.map((seg) => (
                <circle
                  key={seg.key}
                  cx="55"
                  cy="55"
                  r="42"
                  fill="none"
                  stroke={seg.colorVar}
                  strokeWidth="14"
                  strokeDasharray={seg.strokeDasharray}
                  strokeDashoffset={seg.strokeDashoffset}
                  transform="rotate(-90 55 55)"
                />
              ))}
            </svg>
            <div className="wf-donut-center">
              <strong>{matchRate}%</strong>
              <span>2B Match</span>
            </div>
          </div>

          <div className="wf-donut-legend">
            {donutSegments.map((seg) => (
              <div key={seg.key} className="wf-donut-leg-item">
                <span className="wf-leg-left">
                  <i style={{ background: seg.colorVar }} />
                  {seg.label}
                </span>
                <strong>{seg.pct}%</strong>
              </div>
            ))}
          </div>
        </div>

        {/* Panel 2: Paired Pastel Vertical Column Chart */}
        <div className="wf-panel-card wf-panel-wide">
          <div className="wf-panel-head">
            <div>
              <h3>Liability vs Eligible ITC</h3>
              <small>Monthly comparison ({fy})</small>
            </div>
            <div className="wf-seg-toggle" role="group" aria-label="Chart mode">
              <button
                type="button"
                className={chartScope === 'mo' ? 'is-active' : ''}
                onClick={() => setChartScope('mo')}
              >
                Mo
              </button>
              <button
                type="button"
                className={chartScope === 'yr' ? 'is-active' : ''}
                onClick={() => {
                  setChartScope('yr');
                  setMonth('ALL');
                }}
              >
                Yr
              </button>
            </div>
          </div>

          <div className="wf-paired-chart">
            <div className="wf-grid-lines" aria-hidden="true">
              <span>{formatCompactInr(maxColVal)}</span>
              <span>{formatCompactInr(maxColVal * 0.66)}</span>
              <span>{formatCompactInr(maxColVal * 0.33)}</span>
              <span>₹0</span>
            </div>

            <div className="wf-col-bars">
              {monthlySeries.map((m) => {
                const isSelected =
                  month !== 'ALL' && m.month.toLowerCase() === month.slice(0, 3).toLowerCase();
                const isHovered = hoveredMonth === m.month;
                const liabH = m.liabVal > 0 ? Math.max(8, Math.round((m.liabVal / maxColVal) * 100)) : 3;
                const itcH = m.itcVal > 0 ? Math.max(8, Math.round((m.itcVal / maxColVal) * 100)) : 3;

                return (
                  <button
                    key={m.month}
                    type="button"
                    className={`wf-pair-col ${isSelected ? 'is-selected' : ''}`}
                    onMouseEnter={() => setHoveredMonth(m.month)}
                    onMouseLeave={() => setHoveredMonth(null)}
                    onClick={() => {
                      setChartScope('mo');
                      setMonth(isSelected ? 'ALL' : m.fullKey);
                    }}
                    title={`${m.month}: Liability ${inr(m.liabVal)} · ITC ${inr(m.itcVal)}`}
                  >
                    {(isHovered || isSelected) && (
                      <span className="wf-pair-tip">
                        {m.month}: {formatCompactInr(m.liabVal)}
                      </span>
                    )}
                    <span className="wf-pair-bars">
                      <span className="wf-bar is-liab" style={{ height: `${liabH}%` }} />
                      <span className="wf-bar is-itc" style={{ height: `${itcH}%` }} />
                    </span>
                    <span className="wf-pair-x">{m.month}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="wf-paired-legend">
            <span><i className="is-liab" /> Output Liability</span>
            <span><i className="is-itc" /> Eligible ITC</span>
          </div>
        </div>

        {/* Panel 3: Tax Head Breakdown + Overall ITC Coverage */}
        <div className="wf-panel-card">
          <div className="wf-panel-head">
            <div>
              <h3>Head Breakdown</h3>
              <small>CGST · SGST · IGST · Cash</small>
            </div>
            <button type="button" className="wf-panel-link" onClick={() => setView('itc')}>
              2B Sheet ↗
            </button>
          </div>

          <div className="wf-prog-list">
            {headRows.map((row) => (
              <div key={row.key} className="wf-prog-item">
                <div className="wf-prog-meta">
                  <span>{row.key}</span>
                  <strong>{inr(row.val)}</strong>
                </div>
                <div className="wf-prog-track">
                  <div className={`wf-prog-fill is-${row.tone}`} style={{ width: `${row.pct}%` }} />
                </div>
              </div>
            ))}
          </div>

          <div className="wf-overall-box">
            <div className="wf-prog-meta">
              <span>Overall ITC Offset Ratio</span>
              <strong>{coveragePct}%</strong>
            </div>
            <div className="wf-prog-track is-overall">
              <div className="wf-prog-fill is-accent" style={{ width: `${coveragePct}%` }} />
            </div>
          </div>
        </div>
      </div>

      {/* Row 3: Recent GSTR-1 Invoice Transaction Log */}
      <div className="wf-table-card">
        <div className="wf-table-headbar">
          <div>
            <h3>Recent GSTR-1 Invoices ({fy})</h3>
            <small>Showing latest outward supply entries from GST Sales Register</small>
          </div>

          <div className="wf-table-controls">
            <div className="wf-filter-pills" role="group" aria-label="Invoice filter">
              {(['all', 'b2b', 'synced', 'pending'] as LogFilter[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  className={logFilter === key ? 'is-active' : ''}
                  onClick={() => setLogFilter(key)}
                >
                  {key === 'all' ? 'All' : key === 'b2b' ? 'B2B' : key === 'synced' ? 'Synced' : 'Draft'}
                </button>
              ))}
            </div>
            <button type="button" className="wf-panel-link" onClick={() => setView('g1')}>
              Open Sales Register ↗
            </button>
          </div>
        </div>

        <div className="wf-table-scroll">
          <table className="wf-log-table">
            <thead>
              <tr>
                <th>Party / Customer</th>
                <th>Invoice No.</th>
                <th>Date</th>
                <th>Taxable Value</th>
                <th>GST Tax</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {recentInvoices.length === 0 ? (
                <tr>
                  <td colSpan={6} className="wf-empty-row">
                    No matching GSTR-1 invoices found for {fy}.
                  </td>
                </tr>
              ) : (
                recentInvoices.map((inv, idx) => {
                  const tone = AVATAR_TONES[idx % AVATAR_TONES.length];
                  const gstTax = (inv.i || 0) + (inv.c || 0) + (inv.s || 0);
                  const isSynced = Boolean(inv.sheetSynced);
                  return (
                    <tr key={inv.id} onClick={() => setActiveInvoice(inv)}>
                      <td>
                        <div className="wf-party-cell">
                          <span className={`wf-party-avatar is-${tone}`}>
                            {partyInitials(inv.p)}
                          </span>
                          <div>
                            <strong>{inv.p || 'Cash / Counter Sale'}</strong>
                            <small>{inv.g || 'Unregistered B2C'}</small>
                          </div>
                        </div>
                      </td>
                      <td className="wf-mono-num">{inv.n || '—'}</td>
                      <td>{inv.d ? dmy(inv.d) : inv.m}</td>
                      <td className="wf-mono-num">{fm(inv.t || 0)}</td>
                      <td className="wf-mono-num">{fm(gstTax)}</td>
                      <td>
                        <span className={`wf-status-badge ${isSynced ? 'is-sage' : 'is-honey'}`}>
                          {isSynced ? 'Synced' : 'In Register'}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Invoice Quick Preview Modal */}
      {activeInvoice && (
        <div className="wf-modal-backdrop" onClick={() => setActiveInvoice(null)}>
          <div className="wf-modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="wf-modal-head">
              <div>
                <h4>{activeInvoice.p || 'Invoice Detail'}</h4>
                <small>{activeInvoice.n} · {activeInvoice.d ? dmy(activeInvoice.d) : activeInvoice.m}</small>
              </div>
              <button type="button" className="wf-inline-close" onClick={() => setActiveInvoice(null)} aria-label="Close modal">
                ×
              </button>
            </div>
            <div className="wf-modal-grid">
              <div><span>GSTIN</span><strong>{activeInvoice.g || 'B2C'}</strong></div>
              <div><span>Period</span><strong>{activeInvoice.m} · {activeInvoice.fy}</strong></div>
              <div><span>Taxable</span><strong>{fm(activeInvoice.t || 0)}</strong></div>
              <div><span>IGST / CGST / SGST</span><strong>{fm((activeInvoice.i || 0) + (activeInvoice.c || 0) + (activeInvoice.s || 0))}</strong></div>
            </div>
            <div className="wf-modal-foot">
              <button type="button" className="wf-btn-outline" onClick={() => setActiveInvoice(null)}>
                Close
              </button>
              <button
                type="button"
                className="wf-btn-primary"
                onClick={() => {
                  setActiveInvoice(null);
                  setView('g1');
                }}
              >
                Edit in GSTR-1 Register
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
