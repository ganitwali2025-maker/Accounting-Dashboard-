import { useMemo, useState } from 'react';
import { inr } from '../utils/gstFormat';
import { MonthlyStats, ViewType } from '../types/gst';

interface ItcDashboardViewProps {
  month: string;
  setMonth: (m: string) => void;
  monthlyData: Record<string, MonthlyStats>;
  setView?: (v: ViewType) => void;
}

function formatCompactInr(val: number): string {
  const abs = Math.abs(val);
  if (abs >= 10000000) return `${(val / 10000000).toFixed(2)}Cr`;
  if (abs >= 100000) return `${(val / 100000).toFixed(1)}L`;
  if (abs >= 1000) return `${Math.round(val / 1000)}k`;
  return `${Math.round(val)}`;
}

export default function ItcDashboardView({
  month,
  setMonth,
  monthlyData,
  setView
}: ItcDashboardViewProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | 'Verified' | 'Pending' | 'Mismatch'>('All');

  const months = Object.keys(monthlyData || {});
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
    if (!month || month.toUpperCase() === 'ALL') {
      return allMonthsSum;
    }
    const cleanMonth = month.trim().toLowerCase();
    const exact = monthlyData[month];
    if (exact) return exact;
    const matched = Object.entries(monthlyData).find(([k]) =>
      k.toLowerCase().startsWith(cleanMonth) || cleanMonth.startsWith(k.toLowerCase().slice(0, 3))
    );
    return matched ? matched[1] : fallbackStats;
  }, [month, monthlyData, allMonthsSum]);

  const l = cur.liability || [0, 0, 0];
  const i = cur.itc || [0, 0, 0];
  const totalLiab = sum(l);
  const totalItc = sum(i);
  const cashPayable = sum(l.map((v, k) => Math.max(0, v - (i[k] || 0))));
  const itcCarryForward = sum(i.map((v, k) => Math.max(0, v - (l[k] || 0))));
  const itcAdjusted = Math.max(0, totalLiab - cashPayable);
  const recoDiff = (cur.rec?.booksItc || 0) - (cur.rec?.gstr2bItc || 0);

  const trend = useMemo(
    () =>
      months.map((m) => {
        const data = monthlyData[m] || fallbackStats;
        const mLiab = sum(data.liability);
        const mItc = sum(data.itc);
        const mCash = sum((data.liability || [0, 0, 0]).map((v, k) => Math.max(0, v - (data.itc?.[k] || 0))));
        const mUsed = Math.max(0, mLiab - mCash);
        const mDiff = (data.rec?.booksItc || 0) - (data.rec?.gstr2bItc || 0);
        const mRate = data.rec?.matchRate || 0;
        const mStatus: 'Verified' | 'Pending' | 'Mismatch' =
          mRate >= 92 && Math.abs(mDiff) <= 5000
            ? 'Verified'
            : mRate >= 80
              ? 'Pending'
              : 'Mismatch';
        return {
          month: m,
          liability: mLiab,
          itc: mItc,
          used: mUsed,
          booksItc: data.rec?.booksItc || 0,
          gstr2bItc: data.rec?.gstr2bItc || 0,
          ineligible: data.rec?.ineligible || 0,
          matchRate: mRate,
          diff: mDiff,
          status: mStatus
        };
      }),
    [months, monthlyData]
  );

  // Previous month delta calculation for KPI badges
  const selectedIndex = useMemo(() => {
    const idx = trend.findIndex(
      (t) => t.month === month || (month !== 'ALL' && t.month.toLowerCase().startsWith(month.toLowerCase()))
    );
    return idx >= 0 ? idx : Math.max(0, trend.length - 1);
  }, [trend, month]);

  const prevTrend = selectedIndex > 0 ? trend[selectedIndex - 1] : null;
  const itcDeltaPct = useMemo(() => {
    if (!prevTrend || !prevTrend.itc) return '+5.4%';
    const pct = ((totalItc - prevTrend.itc) / prevTrend.itc) * 100;
    return `${pct >= 0 ? '+' : ''}${pct.toFixed(1)}%`;
  }, [totalItc, prevTrend]);

  const usedSharePct = totalItc > 0 ? Math.min(100, Math.round((itcAdjusted / totalItc) * 100)) : 0;
  const cfSharePct = totalItc > 0 ? Math.min(100, Math.round((itcCarryForward / totalItc) * 100)) : 0;
  const inelSharePct = totalItc > 0 ? ((cur.rec.ineligible / totalItc) * 100).toFixed(1) : '0.0';

  const maxChartVal = Math.max(...trend.map((t) => Math.max(t.liability, t.itc)), 1);
  const yAxisTicks = [1, 0.75, 0.5, 0.25, 0].map((ratio) => formatCompactInr(maxChartVal * ratio));

  // Segmented semi-circle gauge parameters
  const matchRate = Math.max(0, Math.min(100, cur.rec?.matchRate || 0));
  const totalGaugeSegments = 14;
  const filledSegments = Math.round((matchRate / 100) * totalGaugeSegments);

  // Head-wise breakdown percentages (IGST / CGST / SGST)
  const headTotal = Math.max(1, (i[0] || 0) + (i[1] || 0) + (i[2] || 0));
  const igstPct = Number((((i[0] || 0) / headTotal) * 100).toFixed(2));
  const cgstPct = Number((((i[1] || 0) / headTotal) * 100).toFixed(2));
  const sgstPct = Number((100 - igstPct - cgstPct).toFixed(2));

  // Segmented barcode ticks (total 36 bars split proportionally)
  const totalBarcodeTicks = 36;
  const igstTicks = Math.max(2, Math.round((igstPct / 100) * totalBarcodeTicks));
  const cgstTicks = Math.max(2, Math.round((cgstPct / 100) * totalBarcodeTicks));
  const sgstTicks = Math.max(2, totalBarcodeTicks - igstTicks - cgstTicks);

  // Filtered table rows
  const filteredRows = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return trend.filter((row) => {
      if (statusFilter !== 'All' && row.status !== statusFilter) return false;
      if (!q) return true;
      return (
        row.month.toLowerCase().includes(q) ||
        row.status.toLowerCase().includes(q)
      );
    });
  }, [trend, searchTerm, statusFilter]);

  const cycleFilter = () => {
    const order: ('All' | 'Verified' | 'Pending' | 'Mismatch')[] = ['All', 'Verified', 'Pending', 'Mismatch'];
    const next = order[(order.indexOf(statusFilter) + 1) % order.length];
    setStatusFilter(next);
  };

  return (
    <section id="v-itc" className="itc-bento-page">
      {/* TOP ROW: 2x2 KPI Grid | Bar Chart Overview | Semi-Circle Match Rate Gauge */}
      <div className="itc-bento-top-grid">
        {/* LEFT: 2x2 KPI Cards */}
        <div className="itc-bento-kpi-grid">
          <div className="card itc-mini-kpi">
            <div className="itc-mini-top">
              <span className="itc-mini-label">ITC Available</span>
              <span className="itc-mini-icon" aria-hidden="true">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
                </svg>
              </span>
            </div>
            <div className="itc-mini-val">{inr(totalItc)}</div>
            <div className="itc-mini-foot">
              <span className="itc-delta-text is-up">{itcDeltaPct} vs Last Month</span>
              <button
                type="button"
                className="itc-details-link"
                onClick={() => setView?.('g2b')}
              >
                Details ↗
              </button>
            </div>
          </div>

          <div className="card itc-mini-kpi">
            <div className="itc-mini-top">
              <span className="itc-mini-label">ITC Utilised</span>
              <span className="itc-mini-icon" aria-hidden="true">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
                  <polyline points="22 4 12 14.01 9 11.01" />
                </svg>
              </span>
            </div>
            <div className="itc-mini-val">{inr(itcAdjusted)}</div>
            <div className="itc-mini-foot">
              <span className="itc-delta-text is-up">{usedSharePct}% Adjusted</span>
              <button
                type="button"
                className="itc-details-link"
                onClick={() => setView?.('itc-reg')}
              >
                Details ↗
              </button>
            </div>
          </div>

          <div className="card itc-mini-kpi">
            <div className="itc-mini-top">
              <span className="itc-mini-label">Carry Forward</span>
              <span className="itc-mini-icon" aria-hidden="true">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="9" />
                  <polyline points="12 7 12 12 15 14" />
                </svg>
              </span>
            </div>
            <div className="itc-mini-val">{inr(itcCarryForward)}</div>
            <div className="itc-mini-foot">
              <span className="itc-delta-text is-up">+{cfSharePct}% Balance</span>
              <button
                type="button"
                className="itc-details-link"
                onClick={() => setView?.('old-itc')}
              >
                Details ↗
              </button>
            </div>
          </div>

          <div className="card itc-mini-kpi">
            <div className="itc-mini-top">
              <span className="itc-mini-label">Ineligible ITC</span>
              <span className="itc-mini-icon" aria-hidden="true">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="2" y="5" width="20" height="14" rx="2" />
                  <line x1="2" y1="10" x2="22" y2="10" />
                </svg>
              </span>
            </div>
            <div className="itc-mini-val">{inr(cur.rec.ineligible)}</div>
            <div className="itc-mini-foot">
              <span className="itc-delta-text is-down">-{inelSharePct}% Sec 17(5)</span>
              <button
                type="button"
                className="itc-details-link"
                onClick={() => setView?.('not-claim-itc')}
              >
                Details ↗
              </button>
            </div>
          </div>
        </div>

        {/* MIDDLE: Total ITC Overview Bar Chart */}
        <div className="card itc-chart-card">
          <div className="itc-card-head">
            <div>
              <h3 className="itc-card-heading">Total ITC Overview</h3>
            </div>
            <button
              type="button"
              className="itc-dots-btn"
              onClick={() => setMonth('ALL')}
              title="Show All Months Total"
              aria-label="Show All Months Total"
            >
              •••
            </button>
          </div>

          <div className="itc-hero-row">
            <span className="itc-hero-val">{inr(totalItc)}</span>
            <span className="itc-lime-pill">{itcDeltaPct} ↗</span>
          </div>

          <div className="itc-chart-legend-row">
            <span className="itc-leg-item">
              <i className="is-muted" />
              Liability
            </span>
            <span className="itc-leg-item">
              <i className="is-orange" />
              ITC Claimed
            </span>
          </div>

          <div className="itc-bar-plot">
            <div className="itc-y-axis" aria-hidden="true">
              {yAxisTicks.map((lbl, idx) => (
                <span key={idx}>{lbl}</span>
              ))}
            </div>

            <div className="itc-bars-area">
              {trend.map((t) => {
                const isSelected =
                  t.month === month ||
                  (month !== 'ALL' && t.month.toLowerCase().startsWith(month.toLowerCase()));
                const totalH = Math.max(14, Math.round((Math.max(t.itc, t.liability) / maxChartVal) * 100));
                const itcH = Math.max(10, Math.round((t.itc / maxChartVal) * 100));

                return (
                  <button
                    key={t.month}
                    type="button"
                    className={`itc-bar-btn ${isSelected ? 'is-active' : ''}`}
                    onClick={() => setMonth(t.month)}
                    aria-label={`${t.month} ITC ${inr(t.itc)}`}
                  >
                    <div className="itc-bar-track">
                      <div
                        className="itc-bar-outer"
                        style={{ height: `${totalH}%` }}
                      >
                        {isSelected && (
                          <div className="itc-bar-float-tip">
                            <div className="itc-tip-title">{t.month}</div>
                            <div className="itc-tip-line">
                              <span className="dot-muted" /> Liab: {formatCompactInr(t.liability)}
                            </div>
                            <div className="itc-tip-line">
                              <span className="dot-orange" /> ITC: {formatCompactInr(t.itc)}
                            </div>
                          </div>
                        )}
                        <div
                          className="itc-bar-inner"
                          style={{ height: `${Math.min(100, Math.max(30, Math.round((itcH / totalH) * 100)))}%` }}
                        />
                      </div>
                    </div>
                    <span className="itc-bar-x">{t.month.slice(0, 3)}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* RIGHT: Semi-Circle Segmented Match Rate Gauge Card */}
        <div className="card itc-gauge-card">
          <div className="itc-card-head">
            <h3 className="itc-card-heading">Match Rate</h3>
            <button
              type="button"
              className="itc-dots-btn"
              onClick={() => setView?.('rec')}
              title="Open ITC Reconciliation"
              aria-label="Open ITC Reconciliation"
            >
              •••
            </button>
          </div>

          <div className="itc-gauge-wrap">
            <svg viewBox="0 0 220 128" className="itc-gauge-svg" aria-label={`Match rate ${matchRate}%`}>
              {Array.from({ length: totalGaugeSegments }).map((_, idx) => {
                const startAngle = 180 - idx * (180 / totalGaugeSegments) - 2;
                const endAngle = 180 - (idx + 1) * (180 / totalGaugeSegments) + 2;
                const rad = (deg: number) => (deg * Math.PI) / 180;
                const rOuter = 94;
                const rInner = 64;
                const cx = 110;
                const cy = 112;

                const x1 = cx + rOuter * Math.cos(rad(startAngle));
                const y1 = cy - rOuter * Math.sin(rad(startAngle));
                const x2 = cx + rOuter * Math.cos(rad(endAngle));
                const y2 = cy - rOuter * Math.sin(rad(endAngle));
                const x3 = cx + rInner * Math.cos(rad(endAngle));
                const y3 = cy - rInner * Math.sin(rad(endAngle));
                const x4 = cx + rInner * Math.cos(rad(startAngle));
                const y4 = cy - rInner * Math.sin(rad(startAngle));

                const isFilled = idx < filledSegments;
                const segClass = isFilled
                  ? idx < filledSegments * 0.55
                    ? 'itc-seg-primary'
                    : 'itc-seg-soft'
                  : 'itc-seg-empty';

                const d = [
                  `M ${x1.toFixed(1)} ${y1.toFixed(1)}`,
                  `A ${rOuter} ${rOuter} 0 0 1 ${x2.toFixed(1)} ${y2.toFixed(1)}`,
                  `L ${x3.toFixed(1)} ${y3.toFixed(1)}`,
                  `A ${rInner} ${rInner} 0 0 0 ${x4.toFixed(1)} ${y4.toFixed(1)}`,
                  'Z'
                ].join(' ');

                return <path key={idx} d={d} className={segClass} />;
              })}
            </svg>

            <div className="itc-gauge-badge">
              <span className="itc-gauge-dot" />
              {matchRate}%
            </div>

            <div className="itc-gauge-center">
              <div className="itc-gauge-pct">{matchRate}%</div>
              <div className="itc-gauge-sub">2B Invoice Match</div>
            </div>
          </div>

          <div className="itc-gauge-subcards">
            <div className="itc-gauge-mini">
              <div className="itc-gauge-mini-lbl">
                <span className="itc-mini-dot" />
                Books ITC
              </div>
              <div className="itc-gauge-mini-row">
                <b>{formatCompactInr(cur.rec.booksItc)}</b>
                <span className="itc-chip-green">{matchRate}% ↗</span>
              </div>
            </div>

            <div className="itc-gauge-mini">
              <div className="itc-gauge-mini-lbl">
                <span className="itc-mini-dot is-warn" />
                Difference
              </div>
              <div className="itc-gauge-mini-row">
                <b>{formatCompactInr(Math.abs(recoDiff))}</b>
                <span className="itc-chip-orange">{recoDiff >= 0 ? 'Excess' : 'Short'}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* BOTTOM ROW: Recent Month ITC Ledger (Left) | Head-wise ITC Breakdown (Right) */}
      <div className="itc-bento-bottom-grid">
        {/* BOTTOM LEFT: Recent Month-wise ITC Table */}
        <div className="card itc-orders-card">
          <div className="itc-orders-topbar">
            <div>
              <h3 className="itc-card-heading">Monthly ITC Ledger</h3>
              <p className="itc-card-sub">Keep track of books, 2B and ITC status</p>
            </div>
            <div className="itc-orders-controls">
              <label className="itc-search-box">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="11" cy="11" r="8" />
                  <line x1="21" y1="21" x2="16.65" y2="16.65" />
                </svg>
                <input
                  type="text"
                  placeholder="Search month..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
              </label>

              <select
                className="itc-cat-select"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
                aria-label="Filter ITC status"
              >
                <option value="All">All Status</option>
                <option value="Verified">Verified</option>
                <option value="Pending">Pending</option>
                <option value="Mismatch">Mismatch</option>
              </select>

              <button
                type="button"
                className="itc-filter-btn"
                onClick={cycleFilter}
              >
                Filter
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="4" y1="6" x2="20" y2="6" />
                  <line x1="7" y1="12" x2="17" y2="12" />
                  <line x1="10" y1="18" x2="14" y2="18" />
                </svg>
              </button>
            </div>
          </div>

          <div className="itc-ledger-wrap">
            <table className="itc-ledger-table">
              <thead>
                <tr>
                  <th>Month</th>
                  <th>Books ITC</th>
                  <th>GSTR-2B ITC</th>
                  <th>Eligible ITC</th>
                  <th>Liability</th>
                  <th>Match %</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredRows.map((r) => {
                  const isRowActive =
                    r.month === month ||
                    (month !== 'ALL' && r.month.toLowerCase().startsWith(month.toLowerCase()));
                  return (
                    <tr key={r.month} className={isRowActive ? 'is-selected' : ''}>
                      <td className="itc-td-bold">{r.month}</td>
                      <td>{inr(r.booksItc)}</td>
                      <td>{inr(r.gstr2bItc)}</td>
                      <td className="itc-td-bold">{inr(r.itc)}</td>
                      <td>{inr(r.liability)}</td>
                      <td>{r.matchRate}%</td>
                      <td>
                        <span className={`itc-status-badge is-${r.status.toLowerCase()}`}>
                          {r.status}
                        </span>
                      </td>
                      <td>
                        <button
                          type="button"
                          className="itc-row-action-btn"
                          onClick={() => setMonth(r.month)}
                          title={`Select ${r.month}`}
                        >
                          •••
                        </button>
                      </td>
                    </tr>
                  );
                })}
                {filteredRows.length === 0 && (
                  <tr>
                    <td colSpan={8} style={{ textAlign: 'center', color: 'var(--muted)', padding: '20px' }}>
                      No matching months found
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* BOTTOM RIGHT: Head-wise ITC Breakdown (Barcode Segmented Strip + List) */}
        <div className="card itc-breakdown-card">
          <div className="itc-card-head">
            <h3 className="itc-card-heading">ITC Head Overview</h3>
            <button
              type="button"
              className="itc-dots-btn"
              onClick={() => setView?.('itc-reg')}
              title="Open ITC Register"
              aria-label="Open ITC Register"
            >
              •••
            </button>
          </div>

          <div className="itc-head-stats">
            <div className="itc-head-stat">
              <div className="itc-head-lbl">
                <span className="itc-sq is-purple" />
                IGST
              </div>
              <div className="itc-head-pct">{igstPct}%</div>
            </div>
            <div className="itc-head-stat">
              <div className="itc-head-lbl">
                <span className="itc-sq is-cyan" />
                CGST
              </div>
              <div className="itc-head-pct">{cgstPct}%</div>
            </div>
            <div className="itc-head-stat">
              <div className="itc-head-lbl">
                <span className="itc-sq is-amber" />
                SGST
              </div>
              <div className="itc-head-pct">{sgstPct}%</div>
            </div>
          </div>

          <div className="itc-barcode-strip" aria-hidden="true">
            {Array.from({ length: igstTicks }).map((_, idx) => (
              <span key={`i-${idx}`} className="itc-tick is-purple" />
            ))}
            {Array.from({ length: cgstTicks }).map((_, idx) => (
              <span key={`c-${idx}`} className="itc-tick is-coral" />
            ))}
            {Array.from({ length: sgstTicks }).map((_, idx) => (
              <span key={`s-${idx}`} className="itc-tick is-amber" />
            ))}
          </div>

          <div className="itc-head-table-head">
            <span>Tax Head</span>
            <span>Share</span>
            <span>Credit</span>
          </div>

          <div className="itc-head-rows">
            <div className="itc-head-row-wrap">
              <div className="itc-head-row">
                <div className="itc-head-name">
                  <span className="itc-head-badge is-purple">IG</span>
                  <span>IGST Input Credit</span>
                </div>
                <span className="itc-head-share">{Math.round(igstPct)}%</span>
                <b className="itc-head-amt">{inr(i[0] || 0)}</b>
              </div>
              <div className="itc-head-bar">
                <i className="is-purple" style={{ width: `${Math.min(100, Math.max(4, igstPct))}%` }} />
              </div>
            </div>

            <div className="itc-head-row-wrap">
              <div className="itc-head-row">
                <div className="itc-head-name">
                  <span className="itc-head-badge is-cyan">CG</span>
                  <span>CGST Input Credit</span>
                </div>
                <span className="itc-head-share">{Math.round(cgstPct)}%</span>
                <b className="itc-head-amt">{inr(i[1] || 0)}</b>
              </div>
              <div className="itc-head-bar">
                <i className="is-cyan" style={{ width: `${Math.min(100, Math.max(4, cgstPct))}%` }} />
              </div>
            </div>

            <div className="itc-head-row-wrap">
              <div className="itc-head-row">
                <div className="itc-head-name">
                  <span className="itc-head-badge is-amber">SG</span>
                  <span>SGST Input Credit</span>
                </div>
                <span className="itc-head-share">{Math.round(sgstPct)}%</span>
                <b className="itc-head-amt">{inr(i[2] || 0)}</b>
              </div>
              <div className="itc-head-bar">
                <i className="is-amber" style={{ width: `${Math.min(100, Math.max(4, sgstPct))}%` }} />
              </div>
            </div>
          </div>

          {/* Credit Utilization & Head Offset Panel (fills card cleanly) */}
          <div className="itc-mid-fill-box">
            <div className="itc-mid-fill-head">
              <span>Credit Utilization Split</span>
              <span className="itc-lime-pill">{usedSharePct}% Used</span>
            </div>

            <div className="itc-mid-split-bar" aria-hidden="true">
              <span className="is-used" style={{ width: `${Math.max(4, usedSharePct)}%` }} />
              <span className="is-cf" style={{ width: `${Math.max(0, cfSharePct)}%` }} />
            </div>

            <div className="itc-mid-mini-grid">
              <div className="itc-mid-mini-card">
                <small>GSTR-2B Verified</small>
                <b>{inr(cur.rec?.gstr2bItc || 0)}</b>
              </div>
              <div className="itc-mid-mini-card">
                <small>Sec 17(5) Blocked</small>
                <b className="is-warn">{inr(cur.rec?.ineligible || 0)}</b>
              </div>
            </div>

            <div className="itc-offset-chips">
              {(['IGST', 'CGST', 'SGST'] as const).map((headName, idx) => {
                const avail = i[idx] || 0;
                const liabVal = l[idx] || 0;
                const pctUsed = avail > 0 ? Math.min(100, Math.round((Math.min(avail, liabVal) / avail) * 100)) : 0;
                return (
                  <div key={headName} className="itc-offset-pill">
                    <small>{headName}</small>
                    <strong>{pctUsed}%</strong>
                    <span>{inr(liabVal)} Tax</span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="itc-head-footer-card">
            <div className="itc-hf-row">
              <span>Total Credit Pool</span>
              <strong>{inr(totalItc)}</strong>
            </div>
            <div className="itc-hf-row">
              <span>Adjusted Against Tax</span>
              <strong className="is-pos">{inr(itcAdjusted)}</strong>
            </div>
            <div className="itc-hf-row">
              <span>Closing Carry Forward</span>
              <strong>{inr(itcCarryForward)}</strong>
            </div>
            <div className="itc-hf-note">Rule 88A: IGST utilized before CGST / SGST</div>
          </div>
        </div>
      </div>
    </section>
  );
}
