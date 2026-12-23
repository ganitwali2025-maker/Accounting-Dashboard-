import { useMemo, useState } from 'react';
import { inr } from '../utils/gstFormat';
import { MonthlyStats, ViewType } from '../types/gst';

interface LiabilityDashboardViewProps {
  month: string;
  setMonth?: (m: string) => void;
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

function buildSmoothPath(points: { x: number; y: number }[]): string {
  if (!points.length) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  let d = `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i];
    const p1 = points[i + 1];
    const cx = (p0.x + p1.x) / 2;
    d += ` C ${cx.toFixed(2)} ${p0.y.toFixed(2)}, ${cx.toFixed(2)} ${p1.y.toFixed(2)}, ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`;
  }
  return d;
}

export default function LiabilityDashboardView({
  month,
  setMonth,
  monthlyData,
  setView
}: LiabilityDashboardViewProps) {
  const [analyticsMode, setAnalyticsMode] = useState<'Monthly' | 'Quarterly'>('Monthly');
  const [targetMode, setTargetMode] = useState<'ITC' | 'Cash'>('ITC');
  const [cashflowMode, setCashflowMode] = useState<'Cash' | 'ITC'>('Cash');
  const [tableTab, setTableTab] = useState<'All' | 'IGST' | 'CGST' | 'SGST'>('All');
  const [reportsTab, setReportsTab] = useState<'Dues' | 'Alerts'>('Dues');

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
  const itcAdjusted = Math.max(0, totalLiab - cashPayable);
  const itcCarryForward = sum(i.map((v, k) => Math.max(0, v - (l[k] || 0))));

  const itcCoverPct = totalLiab > 0 ? Math.round((itcAdjusted / totalLiab) * 100) : 0;
  const cashPct = totalLiab > 0 ? Math.max(0, 100 - itcCoverPct) : 0;
  const displayGaugePct = targetMode === 'ITC' ? itcCoverPct : cashPct;

  const trend = useMemo(
    () =>
      months.map((m) => {
        const d = monthlyData[m] || fallbackStats;
        const mL = d.liability || [0, 0, 0];
        const mI = d.itc || [0, 0, 0];
        const mLiab = sum(mL);
        const mItc = sum(mI);
        const mCash = sum(mL.map((v, k) => Math.max(0, v - (mI[k] || 0))));
        const mAdj = Math.max(0, mLiab - mCash);
        const mCf = sum(mI.map((v, k) => Math.max(0, v - (mL[k] || 0))));
        return {
          month: m,
          short: m.slice(0, 3),
          liability: mLiab,
          itc: mItc,
          itcAdjusted: mAdj,
          cashPayable: mCash,
          carryForward: mCf,
          l: mL,
          i: mI
        };
      }),
    [months, monthlyData]
  );

  const selectedIndex = useMemo(() => {
    const idx = trend.findIndex(
      (t) => t.month === month || (month !== 'ALL' && t.month.toLowerCase().startsWith(month.toLowerCase()))
    );
    return idx >= 0 ? idx : Math.max(0, trend.length - 1);
  }, [trend, month]);

  const prevTrend = selectedIndex > 0 ? trend[selectedIndex - 1] : null;
  const liabDelta = useMemo(() => {
    if (!prevTrend || !prevTrend.liability) return { label: '+4.8%', up: true };
    const pct = ((totalLiab - prevTrend.liability) / prevTrend.liability) * 100;
    return { label: `${pct >= 0 ? '+' : ''}${pct.toFixed(1)}%`, up: pct >= 0 };
  }, [totalLiab, prevTrend]);

  const cashDelta = useMemo(() => {
    if (!prevTrend || !prevTrend.cashPayable) return { label: '-6.2%', up: false };
    const pct = ((cashPayable - prevTrend.cashPayable) / prevTrend.cashPayable) * 100;
    return { label: `${pct >= 0 ? '+' : ''}${pct.toFixed(1)}%`, up: pct <= 0 };
  }, [cashPayable, prevTrend]);

  // Analytics bars (Monthly or Quarterly buckets)
  const analyticsBars = useMemo(() => {
    if (analyticsMode === 'Monthly') {
      return trend.map((t, idx) => ({
        key: t.month,
        label: t.short,
        primary: t.liability,
        secondary: t.cashPayable,
        isActive: idx === selectedIndex,
        monthKey: t.month
      }));
    }
    const groups = [
      { key: 'Q1', label: 'Q1', items: trend.slice(0, 3) },
      { key: 'Q2', label: 'Q2', items: trend.slice(3, 6) },
      { key: 'Q3', label: 'Q3', items: trend.slice(6, 9) },
      { key: 'Q4', label: 'Q4', items: trend.slice(9, 12) }
    ].filter((g) => g.items.length > 0);
    return groups.map((g, idx) => ({
      key: g.key,
      label: g.label,
      primary: g.items.reduce((s, x) => s + x.liability, 0),
      secondary: g.items.reduce((s, x) => s + x.cashPayable, 0),
      isActive: Math.floor(selectedIndex / 3) === idx,
      monthKey: g.items[0]?.month
    }));
  }, [analyticsMode, trend, selectedIndex]);

  const maxBarVal = Math.max(
    ...analyticsBars.map((b) => Math.max(b.primary, b.secondary)),
    1
  );
  const barYTicks = [1, 0.75, 0.5, 0.25, 0].map((r) => formatCompactInr(maxBarVal * r));

  // 20-segment radial block semi-circle gauge
  const totalBlocks = 20;
  const filledBlocks = Math.round((displayGaugePct / 100) * totalBlocks);

  // Dark Cashflow SVG spline chart
  const cashflowSeries = useMemo(() => {
    const svgW = 300;
    const svgH = 128;
    const padX = 14;
    const padTop = 18;
    const padBot = 16;
    const usableW = svgW - padX * 2;
    const usableH = svgH - padTop - padBot;

    const vals = trend.map((t) => (cashflowMode === 'Cash' ? t.cashPayable : t.itcAdjusted));
    const maxV = Math.max(...vals, 1);

    const pts = trend.map((t, idx) => {
      const val = vals[idx];
      const x = trend.length > 1 ? padX + (idx / (trend.length - 1)) * usableW : svgW / 2;
      const y = padTop + usableH - (val / maxV) * usableH;
      return { x, y, val, label: t.short, month: t.month };
    });

    return {
      svgW,
      svgH,
      pts,
      path: buildSmoothPath(pts),
      maxV,
      active: pts[Math.min(selectedIndex, Math.max(0, pts.length - 1))]
    };
  }, [trend, cashflowMode, selectedIndex]);

  // Bottom table rows based on filter tab
  const heads: Array<'IGST' | 'CGST' | 'SGST'> = ['IGST', 'CGST', 'SGST'];
  const headRows = useMemo(() => {
    const list = heads
      .filter((h) => tableTab === 'All' || tableTab === h)
      .map((h, originalIdx) => {
        const idx = heads.indexOf(h);
        const liabVal = l[idx] || 0;
        const itcVal = i[idx] || 0;
        const cashVal = Math.max(0, liabVal - itcVal);
        const cfVal = Math.max(0, itcVal - liabVal);
        const status: 'Settled' | 'Cash Due' = cashVal === 0 ? 'Settled' : 'Cash Due';
        return {
          id: `#TAX-0${originalIdx + 1}`,
          name: `${h} Ledger`,
          scope: month === 'ALL' ? 'All Months' : month,
          rateLabel: h === 'IGST' ? '18% Inter-State' : '9% Intra-State',
          liability: liabVal,
          itc: itcVal,
          cash: cashVal,
          carryForward: cfVal,
          status,
          badgeTone: h === 'IGST' ? 'purple' : h === 'CGST' ? 'orange' : 'blue'
        };
      });
    return list;
  }, [l, i, month, tableTab]);

  // Right bottom statutory dues & actionable alerts
  const dueItems = [
    {
      day: '11',
      mon: 'Nov',
      title: 'GSTR-1 Outward',
      meta: 'Portal Return',
      pill: 'Upcoming',
      desc: 'Verify sales & B2B invoices before filing GSTR-1.',
      target: 'g1' as ViewType
    },
    {
      day: '13',
      mon: 'Nov',
      title: 'IFF / GSTR-2B',
      meta: 'ITC Auto-Draft',
      pill: 'Active',
      desc: 'Reconcile supplier credits against Books purchase register.',
      target: 'g2b' as ViewType
    },
    {
      day: '20',
      mon: 'Nov',
      title: 'GSTR-3B Offset',
      meta: `Cash ${inr(cashPayable)}`,
      pill: cashPayable > 0 ? 'Due Soon' : 'Covered',
      desc: 'Settle net cash tax liability after ITC utilization rules.',
      target: 'itc' as ViewType
    },
    {
      day: '25',
      mon: 'Nov',
      title: 'PMT-06 Challan',
      meta: 'RCM & Monthly',
      pill: 'Scheduled',
      desc: 'Check RCM liability and electronic cash ledger balance.',
      target: 'rcm' as ViewType
    }
  ];

  const alertItems = [
    {
      day: 'IGST',
      mon: 'Head',
      title: 'IGST Set-Off Pool',
      meta: `${inr(i[0] || 0)} ITC`,
      pill: l[0] > i[0] ? 'Cash Due' : 'Optimal',
      desc: 'IGST credit must be exhausted before CGST/SGST utilization.',
      target: 'itc-reg' as ViewType
    },
    {
      day: 'RCM',
      mon: 'Tax',
      title: 'Reverse Charge Cash',
      meta: 'Sec 9(3) / 9(4)',
      pill: 'Mandatory',
      desc: 'RCM tax liability is payable strictly via Electronic Cash Ledger.',
      target: 'rcm' as ViewType
    },
    {
      day: '2B',
      mon: 'Reco',
      title: 'GSTR-2B Variance',
      meta: `${cur.rec?.matchRate || 0}% Match`,
      pill: (cur.rec?.matchRate || 0) >= 90 ? 'Synced' : 'Review',
      desc: 'Review unmatched bills before claiming GSTR-3B Table 4 ITC.',
      target: 'rec' as ViewType
    },
    {
      day: 'WF',
      mon: 'Audit',
      title: 'Period Close Checklist',
      meta: 'Compliance',
      pill: 'Ready',
      desc: 'Complete tie-out and lock return filing summary.',
      target: 'steps' as ViewType
    }
  ];

  const activeRightList = reportsTab === 'Dues' ? dueItems : alertItems;

  return (
    <section id="v-liab" className="liab-bento-page">
      <div className="liab-bento-shell">
        {/* LEFT MAIN COLUMN */}
        <div className="liab-bento-main">
          {/* 1. Four Compact KPI Cards */}
          <div className="liab-bento-kpis">
            <div className="card liab-mini-kpi">
              <div className="liab-mini-head">
                <span className="liab-mini-icon" aria-hidden="true">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
                  </svg>
                </span>
                <span className="liab-mini-title">Output Liability</span>
              </div>
              <b className="liab-mini-val">{inr(totalLiab)}</b>
              <div className="liab-mini-foot">
                <span className={`liab-delta-pill ${liabDelta.up ? 'is-up' : 'is-down'}`}>
                  {liabDelta.up ? '▲' : '▼'} {liabDelta.label}
                </span>
                <span className="liab-mini-sub">vs last month</span>
              </div>
            </div>

            <div className="card liab-mini-kpi">
              <div className="liab-mini-head">
                <span className="liab-mini-icon" aria-hidden="true">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
                    <polyline points="22 4 12 14.01 9 11.01" />
                  </svg>
                </span>
                <span className="liab-mini-title">ITC Adjusted</span>
              </div>
              <b className="liab-mini-val">{inr(itcAdjusted)}</b>
              <div className="liab-mini-foot">
                <span className="liab-delta-pill is-up">▲ {itcCoverPct}%</span>
                <span className="liab-mini-sub">covered by credit</span>
              </div>
            </div>

            <div className="card liab-mini-kpi">
              <div className="liab-mini-head">
                <span className="liab-mini-icon" aria-hidden="true">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <rect x="2" y="5" width="20" height="14" rx="2" />
                    <line x1="2" y1="10" x2="22" y2="10" />
                  </svg>
                </span>
                <span className="liab-mini-title">Cash Payable</span>
              </div>
              <b className="liab-mini-val">{inr(cashPayable)}</b>
              <div className="liab-mini-foot">
                <span className={`liab-delta-pill ${cashDelta.up ? 'is-up' : 'is-down'}`}>
                  {cashPayable === 0 ? '▲ 0%' : `${cashDelta.up ? '▼' : '▲'} ${cashDelta.label}`}
                </span>
                <span className="liab-mini-sub">challan payable</span>
              </div>
            </div>

            <div className="card liab-mini-kpi">
              <div className="liab-mini-head">
                <span className="liab-mini-icon" aria-hidden="true">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M3 3v18h18" />
                    <path d="m19 9-5 5-4-4-3 3" />
                  </svg>
                </span>
                <span className="liab-mini-title">Carry Forward</span>
              </div>
              <b className="liab-mini-val">{inr(itcCarryForward)}</b>
              <div className="liab-mini-foot">
                <span className={`liab-delta-pill ${itcCarryForward > 0 ? 'is-up' : 'is-down'}`}>
                  {itcCarryForward > 0 ? '▲ Surplus' : '● Nil'}
                </span>
                <span className="liab-mini-sub">closing balance</span>
              </div>
            </div>
          </div>

          {/* 2. Middle Two Charts: Liability Analytics + Coverage Target */}
          <div className="liab-bento-mid">
            {/* Left: Liability Analytics Bar Chart */}
            <div className="card liab-analytics-card">
              <div className="liab-card-top">
                <h3 className="liab-card-title">Liability Analytics</h3>
                <div className="liab-seg-toggle">
                  {(['Monthly', 'Quarterly'] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      className={analyticsMode === mode ? 'is-active' : ''}
                      onClick={() => setAnalyticsMode(mode)}
                    >
                      {mode}
                    </button>
                  ))}
                </div>
              </div>

              <div className="liab-substat">
                <span>Total ITC Adjusted</span>
                <div>
                  <strong>{inr(itcAdjusted)}</strong>
                  <small> / {inr(totalLiab)}</small>
                </div>
              </div>

              <div className="liab-chart-well">
                <div className="liab-well-legend">
                  <span>
                    <i className="dot-orange" /> Output Tax
                  </span>
                  <span>
                    <i className="dot-amber" /> Cash Payable
                  </span>
                </div>

                <div className="liab-bar-grid">
                  <div className="liab-y-col">
                    {barYTicks.map((tick, idx) => (
                      <span key={idx}>{tick}</span>
                    ))}
                  </div>
                  <div className="liab-bars-col">
                    {analyticsBars.map((b) => {
                      const h1 = Math.max(10, Math.round((b.primary / maxBarVal) * 100));
                      const h2 = Math.max(8, Math.round((b.secondary / maxBarVal) * 100));
                      return (
                        <button
                          key={b.key}
                          type="button"
                          className={`liab-bar-group ${b.isActive ? 'is-active' : ''}`}
                          onClick={() => b.monthKey && setMonth?.(b.monthKey)}
                          title={`${b.key}: Output ${inr(b.primary)} • Cash ${inr(b.secondary)}`}
                        >
                          <span className="liab-bar-pair">
                            <span className="liab-b1" style={{ height: `${h1}%` }} />
                            <span className="liab-b2" style={{ height: `${h2}%` }} />
                          </span>
                          <span className="liab-bar-lbl">{b.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            {/* Right: Tax Coverage Segmented Gauge */}
            <div className="card liab-target-card">
              <div className="liab-card-top">
                <h3 className="liab-card-title">Tax Coverage</h3>
                <div className="liab-seg-toggle">
                  {(['ITC', 'Cash'] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      className={targetMode === mode ? 'is-active' : ''}
                      onClick={() => setTargetMode(mode)}
                    >
                      {mode}
                    </button>
                  ))}
                </div>
              </div>

              <div className="liab-target-legend">
                <span>
                  <i className="dot-amber" /> ITC Utilized ({itcCoverPct}%)
                </span>
                <span>
                  <i className="dot-orange" /> Cash Paid ({cashPct}%)
                </span>
              </div>

              <div className="liab-block-gauge-wrap">
                <svg viewBox="0 0 240 135" className="liab-block-gauge-svg" aria-hidden="true">
                  {Array.from({ length: totalBlocks }).map((_, idx) => {
                    const deg = -180 + (idx + 0.5) * (180 / totalBlocks);
                    const rad = (deg * Math.PI) / 180;
                    const cx = 120 + Math.cos(rad) * 90;
                    const cy = 118 + Math.sin(rad) * 90;
                    const isPrimary = idx < filledBlocks;
                    const isSecondary = idx >= filledBlocks && idx < filledBlocks + 5;
                    const segClass = isPrimary
                      ? 'liab-gseg-primary'
                      : isSecondary
                        ? 'liab-gseg-soft'
                        : 'liab-gseg-empty';
                    return (
                      <rect
                        key={idx}
                        x={-6}
                        y={-13}
                        width={12}
                        height={26}
                        rx={3.5}
                        className={segClass}
                        transform={`translate(${cx.toFixed(1)}, ${cy.toFixed(1)}) rotate(${deg + 90})`}
                      />
                    );
                  })}
                </svg>

                <div className="liab-block-gauge-center">
                  <strong>{displayGaugePct}%</strong>
                  <span>{targetMode === 'ITC' ? 'ITC Covered' : 'Cash Share'}</span>
                </div>
              </div>
            </div>
          </div>

          {/* 3. Bottom Wide Card: Liability Overview Table */}
          <div className="card liab-overview-card">
            <div className="liab-card-top">
              <h3 className="liab-card-title">Liability Overview</h3>
              <div className="liab-pill-filters">
                {(['All', 'IGST', 'CGST', 'SGST'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    className={tableTab === tab ? 'is-active' : ''}
                    onClick={() => setTableTab(tab)}
                  >
                    {tab}
                  </button>
                ))}
              </div>
            </div>

            <div className="liab-table-scroll">
              <table className="liab-overview-table">
                <thead>
                  <tr>
                    <th>Head ID</th>
                    <th>Tax Component</th>
                    <th>Period</th>
                    <th>Output Tax</th>
                    <th>ITC Offset</th>
                    <th>Cash Payable</th>
                    <th>Carry Fwd</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {headRows.map((row) => (
                    <tr key={row.id}>
                      <td className="is-id">{row.id}</td>
                      <td>
                        <div className="liab-head-cell">
                          <span className={`liab-head-chip is-${row.badgeTone}`}>
                            {row.name.slice(0, 1)}
                          </span>
                          <div>
                            <strong>{row.name}</strong>
                            <small>{row.rateLabel}</small>
                          </div>
                        </div>
                      </td>
                      <td>{row.scope}</td>
                      <td className="is-num">{inr(row.liability)}</td>
                      <td className="is-num">{inr(row.itc)}</td>
                      <td className="is-num is-strong">{inr(row.cash)}</td>
                      <td className="is-num">{inr(row.carryForward)}</td>
                      <td>
                        <span className={`liab-status-pill ${row.status === 'Settled' ? 'is-settled' : 'is-due'}`}>
                          {row.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <td colSpan={3}>Total Net Position ({month === 'ALL' ? 'FY Total' : month})</td>
                    <td className="is-num">{inr(totalLiab)}</td>
                    <td className="is-num">{inr(totalItc)}</td>
                    <td className="is-num is-strong">{inr(cashPayable)}</td>
                    <td className="is-num">{inr(itcCarryForward)}</td>
                    <td>
                      <span className={`liab-status-pill ${cashPayable === 0 ? 'is-settled' : 'is-due'}`}>
                        {cashPayable === 0 ? 'Nil Cash' : 'Payable'}
                      </span>
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        </div>

        {/* RIGHT SIDEBAR COLUMN */}
        <aside className="liab-bento-side">
          {/* Top Dark Cashflow Card */}
          <div className="liab-cashflow-dark">
            <div className="liab-dark-head">
              <h3>Cashflow</h3>
              <div className="liab-dark-toggle">
                {(['Cash', 'ITC'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    className={cashflowMode === m ? 'is-active' : ''}
                    onClick={() => setCashflowMode(m)}
                  >
                    {m === 'Cash' ? 'Cash Due' : 'ITC Offset'}
                  </button>
                ))}
              </div>
            </div>

            <div className="liab-spline-wrap">
              <svg
                viewBox={`0 0 ${cashflowSeries.svgW} ${cashflowSeries.svgH}`}
                className="liab-spline-svg"
                preserveAspectRatio="none"
              >
                <defs>
                  <linearGradient id="liabLineGrad" x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" style={{ stopColor: 'var(--dash-soft)' }} />
                    <stop offset="55%" style={{ stopColor: 'var(--dash-accent)' }} />
                    <stop offset="100%" style={{ stopColor: 'var(--dash-accent)' }} />
                  </linearGradient>
                  <linearGradient id="liabAreaGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" style={{ stopColor: 'var(--dash-accent)', stopOpacity: 0.34 }} />
                    <stop offset="100%" style={{ stopColor: 'var(--dash-accent)', stopOpacity: 0 }} />
                  </linearGradient>
                </defs>

                {[28, 62, 96].map((yPos) => (
                  <line
                    key={yPos}
                    x1="12"
                    y1={yPos}
                    x2={cashflowSeries.svgW - 12}
                    y2={yPos}
                    stroke="rgba(255,255,255,0.07)"
                    strokeDasharray="3 3"
                  />
                ))}

                {cashflowSeries.pts.length > 1 && (
                  <path
                    d={`${cashflowSeries.path} L ${cashflowSeries.pts[cashflowSeries.pts.length - 1].x} ${cashflowSeries.svgH - 10} L ${cashflowSeries.pts[0].x} ${cashflowSeries.svgH - 10} Z`}
                    fill="url(#liabAreaGrad)"
                  />
                )}

                <path
                  d={cashflowSeries.path}
                  fill="none"
                  stroke="url(#liabLineGrad)"
                  strokeWidth="2.6"
                  strokeLinecap="round"
                />

                {cashflowSeries.active && (
                  <>
                    <line
                      x1={cashflowSeries.active.x}
                      y1={cashflowSeries.active.y}
                      x2={cashflowSeries.active.x}
                      y2={cashflowSeries.svgH - 12}
                      stroke="rgba(255,255,255,0.3)"
                      strokeWidth="1"
                      strokeDasharray="3 3"
                    />
                    <circle
                      cx={cashflowSeries.active.x}
                      cy={cashflowSeries.active.y}
                      r="7"
                      style={{ fill: 'var(--dash-glow)' }}
                    />
                    <circle
                      cx={cashflowSeries.active.x}
                      cy={cashflowSeries.active.y}
                      r="4"
                      style={{ fill: 'var(--dash-accent)' }}
                      stroke="#FFFFFF"
                      strokeWidth="1.5"
                    />
                  </>
                )}
              </svg>

              {cashflowSeries.active && (
                <div className="liab-dark-callout">
                  <small>{cashflowMode === 'Cash' ? 'Net Cash Payable' : 'ITC Utilized'}</small>
                  <b>{inr(cashflowSeries.active.val)}</b>
                </div>
              )}

              <div className="liab-dark-x">
                {trend.map((t, idx) => (
                  <button
                    key={t.month}
                    type="button"
                    className={idx === selectedIndex ? 'is-active' : ''}
                    onClick={() => setMonth?.(t.month)}
                  >
                    {t.short}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Bottom Statutory Dues & Alerts Card */}
          <div className="card liab-reports-card">
            <div className="liab-card-top">
              <h3 className="liab-card-title">Due Dates &amp; Alerts</h3>
              <div className="liab-seg-toggle">
                {(['Dues', 'Alerts'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    className={reportsTab === tab ? 'is-active' : ''}
                    onClick={() => setReportsTab(tab)}
                  >
                    {tab}
                  </button>
                ))}
              </div>
            </div>

            <div className="liab-report-list">
              {activeRightList.map((item, idx) => (
                <div key={idx} className="liab-report-item">
                  <div className="liab-report-top">
                    <div className="liab-report-thumb">
                      <b>{item.day}</b>
                      <small>{item.mon}</small>
                    </div>
                    <div className="liab-report-meta">
                      <strong>{item.title}</strong>
                      <span>{item.meta}</span>
                    </div>
                    <span className="liab-report-pill">{item.pill}</span>
                  </div>
                  <button
                    type="button"
                    className="liab-report-foot"
                    onClick={() => setView?.(item.target)}
                  >
                    <span>{item.desc}</span>
                    <span className="liab-report-arrow" aria-hidden="true">↗</span>
                  </button>
                </div>
              ))}
            </div>

            <button
              type="button"
              className="liab-view-all-btn"
              onClick={() => setView?.('steps')}
            >
              Open Filing Workflow ↗
            </button>
          </div>
        </aside>
      </div>
    </section>
  );
}
