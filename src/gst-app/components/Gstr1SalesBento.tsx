import { useMemo, useState } from 'react';
import { InvoiceRecord } from '../types/gst';
import { inr } from '../utils/gstFormat';

interface Gstr1SalesBentoProps {
  invoices: InvoiceRecord[];
  displayInvoices: InvoiceRecord[];
  selectedFy: string;
  selectedMonth: string;
  setMonth?: (m: string) => void;
  displayTaxable: string;
  displayIgst: string;
  displayCgst: string;
  displaySgst: string;
  displayTax: string;
  totalTaxable: number;
  totalIgst: number;
  totalCgst: number;
  totalSgst: number;
  totalTax: number;
}

const FY_MONTHS = ['Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec', 'Jan', 'Feb', 'Mar'];

function formatCompact(rupees: number): string {
  const abs = Math.abs(rupees);
  if (abs >= 10000000) return `${(rupees / 10000000).toFixed(1)}Cr`;
  if (abs >= 100000) return `${(rupees / 100000).toFixed(1)}L`;
  if (abs >= 1000) return `${Math.round(rupees / 1000)}k`;
  return `${Math.round(rupees)}`;
}

export default function Gstr1SalesBento({
  invoices,
  displayInvoices,
  selectedFy,
  selectedMonth,
  setMonth,
  displayTaxable,
  displayIgst,
  displayCgst,
  displaySgst,
  displayTax,
  totalTaxable,
  totalIgst,
  totalCgst,
  totalSgst,
  totalTax
}: Gstr1SalesBentoProps) {
  const [overviewMode, setOverviewMode] = useState<'Monthly' | 'Quarterly'>('Monthly');

  const fyInvoices = useMemo(() => {
    const cleanFy = selectedFy.replace(/[\s–-]/g, '').toLowerCase();
    return (invoices || []).filter((inv) => {
      if (!selectedFy || selectedFy === 'ALL') return true;
      return (inv.fy || '').replace(/[\s–-]/g, '').toLowerCase() === cleanFy;
    });
  }, [invoices, selectedFy]);

  const isFyFallback = displayInvoices.length === 0 && fyInvoices.length > 0;
  const scopedInvoices = isFyFallback ? fyInvoices : displayInvoices;

  const {
    effTaxable,
    effIgst,
    effCgst,
    effSgst,
    effTax,
    effDisplayTaxable,
    effDisplayIgst,
    effDisplayCgst,
    effDisplaySgst,
    effDisplayTax,
  } = useMemo(() => {
    if (!isFyFallback) {
      return {
        effTaxable: totalTaxable,
        effIgst: totalIgst,
        effCgst: totalCgst,
        effSgst: totalSgst,
        effTax: totalTax,
        effDisplayTaxable: displayTaxable,
        effDisplayIgst: displayIgst,
        effDisplayCgst: displayCgst,
        effDisplaySgst: displaySgst,
        effDisplayTax: displayTax,
      };
    }
    let t = 0;
    let i = 0;
    let c = 0;
    let s = 0;
    fyInvoices.forEach((inv) => {
      t += inv.t || 0;
      i += inv.i || 0;
      c += inv.c || 0;
      s += inv.s || 0;
    });
    const tx = i + c + s;
    return {
      effTaxable: t,
      effIgst: i,
      effCgst: c,
      effSgst: s,
      effTax: tx,
      effDisplayTaxable: inr(t / 100),
      effDisplayIgst: inr(i / 100),
      effDisplayCgst: inr(c / 100),
      effDisplaySgst: inr(s / 100),
      effDisplayTax: inr(tx / 100),
    };
  }, [
    isFyFallback,
    fyInvoices,
    totalTaxable,
    totalIgst,
    totalCgst,
    totalSgst,
    totalTax,
    displayTaxable,
    displayIgst,
    displayCgst,
    displaySgst,
    displayTax,
  ]);

  const monthSeries = useMemo(() => {
    const map = new Map<string, { taxable: number; tax: number; count: number }>();
    FY_MONTHS.forEach((m) => map.set(m, { taxable: 0, tax: 0, count: 0 }));

    fyInvoices.forEach((inv) => {
      const short = (inv.m || '').trim().slice(0, 3);
      const matchKey = FY_MONTHS.find((fm) => fm.toLowerCase() === short.toLowerCase());
      if (!matchKey) return;
      const cur = map.get(matchKey)!;
      cur.taxable += (inv.t || 0) / 100;
      cur.tax += ((inv.i || 0) + (inv.c || 0) + (inv.s || 0)) / 100;
      cur.count += 1;
    });

    return FY_MONTHS.map((m) => ({
      month: m,
      ...map.get(m)!
    }));
  }, [fyInvoices]);

  const chartBuckets = useMemo(() => {
    if (overviewMode === 'Monthly') {
      return monthSeries.map((item) => ({
        key: item.month,
        label: item.month,
        val: item.taxable,
        tax: item.tax,
        count: item.count,
        monthKey: item.month
      }));
    }
    const quarters = [
      { key: 'Q1', label: 'Q1 (Apr-Jun)', items: monthSeries.slice(0, 3) },
      { key: 'Q2', label: 'Q2 (Jul-Sep)', items: monthSeries.slice(3, 6) },
      { key: 'Q3', label: 'Q3 (Oct-Dec)', items: monthSeries.slice(6, 9) },
      { key: 'Q4', label: 'Q4 (Jan-Mar)', items: monthSeries.slice(9, 12) }
    ];
    return quarters.map((q) => ({
      key: q.key,
      label: q.key,
      val: q.items.reduce((s, x) => s + x.taxable, 0),
      tax: q.items.reduce((s, x) => s + x.tax, 0),
      count: q.items.reduce((s, x) => s + x.count, 0),
      monthKey: q.items.find((x) => x.count > 0)?.month || q.items[0].month
    }));
  }, [overviewMode, monthSeries]);

  const maxBucketVal = Math.max(...chartBuckets.map((b) => b.val), 1);
  const yTicks = [1, 0.75, 0.5, 0.25, 0].map((r) => formatCompact(maxBucketVal * r));

  const activeBucketKey = useMemo(() => {
    if (selectedMonth && selectedMonth !== 'ALL') {
      const mShort = selectedMonth.slice(0, 3).toLowerCase();
      if (overviewMode === 'Monthly') {
        const hit = chartBuckets.find((b) => b.key.toLowerCase() === mShort);
        if (hit) return hit.key;
      } else {
        const idx = FY_MONTHS.findIndex((m) => m.toLowerCase() === mShort);
        if (idx >= 0) return `Q${Math.floor(idx / 3) + 1}`;
      }
    }
    return chartBuckets.reduce((best, cur) => (cur.val > best.val ? cur : best), chartBuckets[0])?.key || '';
  }, [selectedMonth, overviewMode, chartBuckets]);

  const peakMonth = useMemo(
    () => monthSeries.reduce((best, cur) => (cur.taxable > best.taxable ? cur : best), monthSeries[0]),
    [monthSeries]
  );

  // Metrics from currently filtered (or FY fallback) invoices
  const billCount = scopedInvoices.length;
  const b2bCount = useMemo(
    () => scopedInvoices.filter((inv) => (inv.g || '').trim().length >= 10).length,
    [scopedInvoices]
  );
  const b2cCount = Math.max(0, billCount - b2bCount);
  const b2bPct = billCount > 0 ? Math.round((b2bCount / billCount) * 100) : 0;

  const { maxBillRupees, minBillRupees } = useMemo(() => {
    if (!scopedInvoices.length) return { maxBillRupees: 0, minBillRupees: 0 };
    let maxV = 0;
    let minV = Infinity;
    scopedInvoices.forEach((inv) => {
      const val = (inv.t || 0) / 100;
      if (val > maxV) maxV = val;
      if (val < minV) minV = val;
    });
    return { maxBillRupees: maxV, minBillRupees: minV === Infinity ? 0 : minV };
  }, [scopedInvoices]);

  const avgInvoiceRupees = billCount > 0 ? effTaxable / 100 / billCount : 0;
  const avgTaxPerBill = billCount > 0 ? effTax / 100 / billCount : 0;
  const grandInvoiceValue = (effTaxable + effTax) / 100;
  const effectiveGstRate = effTaxable > 0 ? Number(((effTax / effTaxable) * 100).toFixed(1)) : 0;

  const igstSharePct = effTax > 0 ? Math.round((effIgst / effTax) * 100) : 0;
  const cgstSharePct = effTax > 0 ? Math.round((effCgst / effTax) * 100) : 0;
  const sgstSharePct = effTax > 0 ? Math.max(0, 100 - igstSharePct - cgstSharePct) : 0;

  // 16-segment radial semi-circle gauge
  const totalSegments = 16;
  const filledSegments = Math.max(2, Math.round(((b2bPct || 65) / 100) * totalSegments));

  // Bottom-left 5-column striped trend centered around active / highest-sales month
  const fiveCols = useMemo(() => {
    const activeIdx = monthSeries.findIndex((m) => m.month === activeBucketKey);
    const highestIdx = monthSeries.reduce(
      (best, cur, idx, arr) => (cur.taxable > arr[best].taxable ? idx : best),
      0
    );
    const pivot = monthSeries[highestIdx]?.taxable > 0 ? highestIdx : Math.max(0, activeIdx);
    const start = Math.max(0, Math.min(monthSeries.length - 5, pivot - 2));
    const base = monthSeries.slice(start, start + 5);
    const maxV = Math.max(...base.map((x) => x.taxable), 1);
    return base.map((item) => {
      const isPeak = item.taxable > 0 && item.month === peakMonth?.month;
      const isSel = selectedMonth !== 'ALL' && item.month.toLowerCase() === selectedMonth.slice(0, 3).toLowerCase();
      return {
        ...item,
        fillPct: item.taxable > 0 ? Math.max(22, Math.round((item.taxable / maxV) * 100)) : 8,
        tone: isPeak ? 'purple' : isSel || item.taxable > 0 ? 'orange' : 'muted'
      };
    });
  }, [monthSeries, activeBucketKey, peakMonth, selectedMonth]);

  // Bottom-right 4 horizontal mix bars
  const mixMax = Math.max(effIgst, effCgst, effSgst, effTax * 0.25, 1);
  const mixRows = [
    {
      id: 'igst',
      badge: 'I',
      label: `IGST (${igstSharePct}%)`,
      valStr: effDisplayIgst,
      pct: Math.max(18, Math.min(96, Math.round((effIgst / mixMax) * 86))),
      tone: 'purple'
    },
    {
      id: 'cgst',
      badge: 'C',
      label: `CGST (${cgstSharePct}%)`,
      valStr: effDisplayCgst,
      pct: Math.max(18, Math.min(96, Math.round((effCgst / mixMax) * 86))),
      tone: 'orange'
    },
    {
      id: 'sgst',
      badge: 'S',
      label: `SGST (${sgstSharePct}%)`,
      valStr: effDisplaySgst,
      pct: Math.max(18, Math.min(96, Math.round((effSgst / mixMax) * 86))),
      tone: 'blue'
    },
    {
      id: 'b2b',
      badge: 'B',
      label: `B2B Share (${b2bPct}%)`,
      valStr: `${b2bCount} / ${billCount} Bills`,
      pct: Math.max(22, Math.min(96, b2bPct || 25)),
      tone: 'green'
    }
  ];

  return (
    <div className="g1-bento-wrap">
      {/* TOP ROW */}
      <div className="g1-bento-top">
        {/* 1. Sales Overview */}
        <div className="card g1-bento-card">
          <div className="g1-b-head">
            <h3>Sales Overview</h3>
            <div className="liab-seg-toggle">
              {(['Monthly', 'Quarterly'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  className={overviewMode === m ? 'is-active' : ''}
                  onClick={() => setOverviewMode(m)}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          <div className="g1-b-hero">
            <strong>{effDisplayTaxable}</strong>
            <span className="g1-mint-pill">{b2bPct}% B2B</span>
          </div>

          <div className="g1-b-subrow">
            <span>
              {isFyFallback
                ? `${selectedMonth}: 0 bills · Showing ${selectedFy === 'ALL' ? 'All FY' : selectedFy} Total`
                : `Outward taxable supplies (${selectedFy === 'ALL' ? 'All FY' : selectedFy})`}
            </span>
            <span className="g1-online-tag">
              <i /> {billCount} Invoices
            </span>
          </div>

          <div className="g1-lav-chart">
            <div className="g1-lav-y">
              {yTicks.map((t, idx) => (
                <span key={idx}>{t}</span>
              ))}
            </div>
            <div className="g1-lav-bars">
              {chartBuckets.map((b) => {
                const h = Math.max(10, Math.round((b.val / maxBucketVal) * 100));
                const isActive = b.key === activeBucketKey;
                return (
                  <button
                    key={b.key}
                    type="button"
                    className={`g1-lav-col ${isActive ? 'is-active' : ''}`}
                    onClick={() => setMonth?.(selectedMonth === b.monthKey ? 'ALL' : b.monthKey)}
                    title={`${b.label}: ${inr(b.val)} (${b.count} invoices)`}
                  >
                    <span className="g1-lav-track">
                      <span className="g1-lav-fill" style={{ height: `${h}%` }}>
                        {isActive && b.val > 0 && (
                          <span className="g1-lav-pin">
                            <i />
                            <b>{formatCompact(b.val)}</b>
                          </span>
                        )}
                      </span>
                    </span>
                    <span className="g1-lav-x">{b.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="g1-overview-foot">
            <span>
              Peak Month: <b>{peakMonth?.month}</b> ({formatCompact(peakMonth?.taxable || 0)})
            </span>
            <span>
              Gross Invoice Value: <b>{inr(grandInvoiceValue)}</b>
            </span>
          </div>
        </div>

        {/* 2. Total Output Tax + 16-segment Semi-circle Gauge */}
        <div className="card g1-bento-card">
          <div className="g1-b-head">
            <h3>Total Output Tax</h3>
            <span className="g1-pill-label">{effectiveGstRate}% Avg</span>
          </div>

          <div className="g1-b-hero">
            <strong>{effDisplayTax}</strong>
            <span className="g1-mint-pill">Sec 37</span>
          </div>

          <div className="g1-tax-split-row">
            <span>IGST: <b>{effDisplayIgst}</b></span>
            <span>C+SGST: <b>{inr((effCgst + effSgst) / 100)}</b></span>
          </div>

          <div className="g1-gauge-box">
            <svg viewBox="0 0 240 130" className="g1-gauge-svg" aria-hidden="true">
              {Array.from({ length: totalSegments }).map((_, idx) => {
                const deg = -180 + (idx + 0.5) * (180 / totalSegments);
                const rad = (deg * Math.PI) / 180;
                const cx = 120 + Math.cos(rad) * 90;
                const cy = 114 + Math.sin(rad) * 90;
                const active = idx < filledSegments;
                return (
                  <rect
                    key={idx}
                    x={-6.5}
                    y={-13}
                    width={13}
                    height={26}
                    rx={3.5}
                    className={active ? 'g1-gseg-on' : 'g1-gseg-off'}
                    transform={`translate(${cx.toFixed(1)}, ${cy.toFixed(1)}) rotate(${deg + 90})`}
                  />
                );
              })}
            </svg>
            <div className="g1-gauge-center">
              <strong>{billCount.toLocaleString('en-IN')}</strong>
              <span>Total Invoices</span>
            </div>
          </div>

          <div className="g1-gauge-foot-grid">
            <div>
              <small>Avg Tax / Bill</small>
              <b>{inr(avgTaxPerBill)}</b>
            </div>
            <div>
              <small>Inter vs Intra</small>
              <b>{igstSharePct}% / {100 - igstSharePct}%</b>
            </div>
          </div>
        </div>

        {/* 3. Right Stacked Metrics */}
        <div className="g1-bento-stack">
          <div className="card g1-bento-card g1-mini-metric">
            <div className="g1-b-head">
              <h3>Avg Invoice Value</h3>
              <span className="g1-pill-label">{billCount} Bills</span>
            </div>
            <div className="g1-stack-val">{inr(avgInvoiceRupees)}</div>
            <div className="g1-hatched-bar">
              <div className="g1-hatched-fill" style={{ width: `${Math.max(20, b2bPct || 58)}%` }} />
            </div>
            <div className="g1-stack-range">
              <span>Min: <b>{formatCompact(minBillRupees)}</b></span>
              <span>Max: <b>{formatCompact(maxBillRupees)}</b></span>
            </div>
          </div>

          <div className="card g1-bento-card g1-mini-metric g1-duration-card">
            <div className="g1-b-head">
              <h3>Effective GST Rate</h3>
              <span className="g1-pill-label">Slab Mix</span>
            </div>
            <div className="g1-dur-body">
              <div className="g1-rate-info">
                <div className="g1-stack-val" style={{ marginBottom: '6px' }}>{effectiveGstRate}%</div>
                <div className="g1-rate-meta">
                  <span>B2B: <b>{b2bCount}</b></span>
                  <span>B2C: <b>{b2cCount}</b></span>
                </div>
                <div className="g1-rate-meta" style={{ marginTop: '6px' }}>
                  <span>IGST: <b>{igstSharePct}%</b></span>
                  <span>C+S: <b>{100 - igstSharePct}%</b></span>
                </div>
              </div>
              <div className="g1-vert-bar-wrap">
                <div className="g1-vert-bar-track">
                  <div
                    className="g1-vert-bar-fill"
                    style={{ height: `${Math.max(22, Math.min(94, (effectiveGstRate / 28) * 100))}%` }}
                  />
                </div>
                <div className="g1-vert-ticks">
                  <span>28%</span>
                  <span>0%</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* BOTTOM ROW */}
      <div className="g1-bento-bottom">
        {/* 4. Monthly Supply Trend (5 Columns with Tax, Taxable & Mini Fill Bar) */}
        <div className="card g1-bento-card">
          <div className="g1-b-head">
            <h3>Monthly Supply Trend</h3>
            <span className="g1-pill-label">5-Month Window</span>
          </div>

          <div className="g1-b-hero" style={{ marginBottom: '12px' }}>
            <strong>{billCount}</strong>
            <span className="g1-mint-pill">{b2bPct}% B2B</span>
            <span className="g1-hero-muted">· {inr(grandInvoiceValue)} Gross Total</span>
          </div>

          <div className="g1-five-cols">
            {fiveCols.map((col) => (
              <button
                key={col.month}
                type="button"
                className={`g1-trend-col is-${col.tone}`}
                onClick={() => setMonth?.(selectedMonth === col.month ? 'ALL' : col.month)}
              >
                <div className="g1-trend-box">
                  <div className="g1-trend-top-row">
                    {col.taxable > 0 ? (
                      <span className={`g1-trend-badge is-${col.tone}`}>
                        {formatCompact(col.taxable)} ›
                      </span>
                    ) : (
                      <span className="g1-trend-empty-tag">Nil</span>
                    )}
                  </div>

                  <div className="g1-trend-meter">
                    <span style={{ height: `${col.fillPct}%` }} />
                  </div>

                  <div className="g1-trend-clean-stat">
                    <strong>{col.taxable > 0 ? formatCompact(col.taxable) : '₹0'}</strong>
                    <small>{col.count} Bills</small>
                    {col.tax > 0 && <span className="g1-trend-tax">Tax {formatCompact(col.tax)}</span>}
                  </div>
                </div>
                <span className="g1-trend-lbl">{col.month}</span>
              </button>
            ))}
          </div>
        </div>

        {/* 5. Supply & Tax Mix (4 Colored Pill Bars + Summary Strip) */}
        <div className="card g1-bento-card">
          <div className="g1-b-head">
            <h3>Supply &amp; Tax Mix</h3>
            <span className="g1-pill-label">
              {isFyFallback ? 'FY Total' : selectedMonth === 'ALL' ? 'FY Summary' : selectedMonth}
            </span>
          </div>

          <div className="g1-b-hero" style={{ marginBottom: '12px' }}>
            <strong>{effDisplayTax}</strong>
            <span className="g1-mint-pill">Output GST</span>
          </div>

          <div className="g1-mix-list">
            {mixRows.map((row) => (
              <div key={row.id} className="g1-mix-row">
                <span className={`g1-mix-icon is-${row.tone}`} title={row.label}>
                  {row.badge}
                </span>
                <div className="g1-mix-track">
                  <div className={`g1-mix-fill is-${row.tone}`} style={{ width: `${row.pct}%` }}>
                    <span className="g1-mix-name">{row.label}</span>
                  </div>
                  <span className="g1-mix-val">{row.valStr}</span>
                </div>
              </div>
            ))}
          </div>

          <div className="g1-mix-foot">
            <span>B2B Supplies: <b>{b2bCount}</b></span>
            <span>B2C / Others: <b>{b2cCount}</b></span>
            <span>Gross Value: <b>{inr(grandInvoiceValue)}</b></span>
          </div>
        </div>
      </div>
    </div>
  );
}
