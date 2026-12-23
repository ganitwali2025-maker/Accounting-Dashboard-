import React, { useState, useMemo, useEffect } from 'react';
import {
  syncOldItcPool,
  OldItcItem
} from '../services/oldItcService';
import { isWorkingMonthLocked, GST_LOCK_CHANGED_EVENT } from '../services/lockService';

interface OldItcDetailSheetProps {
  onBack: () => void;
  showToast: (msg: string) => void;
  workingMonth?: string;
}

function formatInr(val: number): string {
  if (val === null || val === undefined || isNaN(val)) return '0.00';
  return val.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

function renderAmountCell(val: number, isTotal = false) {
  const isZero = Math.abs(val) < 0.005;
  const isNegative = val < -0.005;
  const formatted = Math.abs(val).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
  let displayStr = isZero ? '0.00' : formatted;
  if (isNegative) displayStr = `-${formatted}`;

  let className = 'amt-cell';
  if (isZero) className += ' amt-cell-zero';
  if (isNegative) className += ' amt-cell-neg';

  return (
    <span className={className} style={isTotal ? { fontWeight: 800, fontSize: '14px' } : undefined}>
      {displayStr}
    </span>
  );
}

export default function OldItcDetailSheet({
  onBack,
  showToast,
  workingMonth = 'Oct-2026'
}: OldItcDetailSheetProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [poolVersion, setPoolVersion] = useState(0);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const [isLocked, setIsLocked] = useState<boolean>(() => isWorkingMonthLocked(workingMonth));

  useEffect(() => {
    setIsLocked(isWorkingMonthLocked(workingMonth));
    const handleLockEvt = () => setIsLocked(isWorkingMonthLocked(workingMonth));
    window.addEventListener(GST_LOCK_CHANGED_EVENT, handleLockEvt);
    return () => window.removeEventListener(GST_LOCK_CHANGED_EVENT, handleLockEvt);
  }, [workingMonth]);

  // Sync Old ITC pool
  const syncResult = useMemo(() => {
    return syncOldItcPool(workingMonth);
  }, [workingMonth, poolVersion]);

  // Listen to old-itc-updated events
  useEffect(() => {
    const handleUpdate = () => setPoolVersion((v) => v + 1);
    window.addEventListener('old-itc-updated', handleUpdate);
    return () => window.removeEventListener('old-itc-updated', handleUpdate);
  }, []);

  // Step 1: Items scoped by active Working Month (before search)
  const monthScopedItems = useMemo<OldItcItem[]>(() => {
    const allMatched = syncResult.matchedClaimItems || [];
    if (!workingMonth || workingMonth.toUpperCase() === 'ALL') {
      return allMatched;
    }
    return allMatched.filter((i) => (i.claimMonth || i.month2b) === workingMonth);
  }, [syncResult.matchedClaimItems, workingMonth]);

  // Step 2: Search within the dropdown-filtered items
  const filteredItems = useMemo<OldItcItem[]>(() => {
    if (!searchTerm.trim()) {
      return monthScopedItems;
    }
    const q = searchTerm.toLowerCase().trim();
    return monthScopedItems.filter(
      (i) =>
        (i.invNo && i.invNo.toLowerCase().includes(q)) ||
        (i.supplierName && i.supplierName.toLowerCase().includes(q)) ||
        (i.gstin && i.gstin.toLowerCase().includes(q))
    );
  }, [monthScopedItems, searchTerm]);

  // Totals of filtered items (Books amounts)
  const summaryValues = useMemo(() => {
    let taxable = 0;
    let igst = 0;
    let cgst = 0;
    let sgst = 0;
    let grandTotal = 0;
    filteredItems.forEach((r) => {
      taxable += r.bTaxable || 0;
      igst += r.bIgst || 0;
      cgst += r.bCgst || 0;
      sgst += r.bSgst || 0;
      grandTotal += r.bTotal || 0;
    });
    const totalTax = igst + cgst + sgst;
    return {
      taxable: Math.round(taxable * 100) / 100,
      igst: Math.round(igst * 100) / 100,
      cgst: Math.round(cgst * 100) / 100,
      sgst: Math.round(sgst * 100) / 100,
      totalTax: Math.round(totalTax * 100) / 100,
      grandTotal: Math.round(grandTotal * 100) / 100
    };
  }, [filteredItems]);

  // Top Metrics calculations (reflect active Working Month & search filter)
  const categoryCount = filteredItems.length;
  const totalInvoicesContext =
    (!workingMonth || workingMonth.toUpperCase() === 'ALL') && !searchTerm.trim()
      ? (syncResult.oldItcItems.length > 0 ? syncResult.oldItcItems.length : filteredItems.length)
      : filteredItems.length;
  const matchPercentage =
    totalInvoicesContext > 0 ? ((categoryCount / totalInvoicesContext) * 100).toFixed(1) : '0.0';

  // Manual Refresh Handler
  const handleRefresh = async () => {
    if (isRefreshing) return;
    setIsRefreshing(true);
    try {
      setPoolVersion((v) => v + 1);
      await new Promise((resolve) => setTimeout(resolve, 400));
      showToast('Old ITC data re-synced successfully.');
    } catch {
      showToast('Failed to refresh data.');
    } finally {
      setIsRefreshing(false);
    }
  };

  // Export to Excel
  const handleExportExcel = async () => {
    try {
      const XLSX = await import('xlsx');
      const exportData = filteredItems.map((r, i) => ({
        'S.No': i + 1,
        'Status': 'Verified',
        '2B Month': r.month2b || r.claimMonth || workingMonth,
        'Book Month': r.originalMonth,
        'Date': r.date,
        'Invoice No.': r.invNo,
        'Supplier GSTIN': r.gstin,
        'Supplier Name': r.supplierName,
        'Taxable (₹)': r.bTaxable,
        'IGST (₹)': r.bIgst,
        'CGST (₹)': r.bCgst,
        'SGST (₹)': r.bSgst,
        'Total (₹)': r.bTotal
      }));

      const ws = XLSX.utils.json_to_sheet(exportData);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Old_ITC_Carried_Forward');
      XLSX.writeFile(wb, `Old_ITC_Carried_Forward_${workingMonth}_${new Date().toISOString().slice(0, 10)}.xlsx`);
      showToast('Old ITC Excel downloaded successfully!');
    } catch (e) {
      console.error(e);
      showToast('Failed to export Excel.');
    }
  };

  return (
    <section className="detail-sheet-page" style={{ padding: '4px 0 24px 0' }}>
      {/* 1. Total Card Box (with left colored border & 4 metrics) */}
      <div
        style={{
          background: 'var(--panel)',
          border: '1.5px solid var(--border)',
          borderLeft: '5px solid #16a34a',
          padding: '16px 20px',
          marginBottom: '14px',
          borderRadius: 0,
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
          gap: '16px'
        }}
      >
        <div>
          <div style={{ fontSize: '11.5px', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
            TOTAL OLD ITC INVOICES
          </div>
          <div style={{ fontSize: '24px', fontWeight: 800, color: '#241a3d', marginTop: '4px' }}>
            {totalInvoicesContext}
          </div>
        </div>

        <div>
          <div style={{ fontSize: '11.5px', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
            MATCHED &amp; VERIFIED
          </div>
          <div style={{ fontSize: '24px', fontWeight: 800, color: '#16a34a', marginTop: '4px' }}>
            {categoryCount}
          </div>
        </div>

        <div>
          <div style={{ fontSize: '11.5px', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
            MATCH PERCENTAGE
          </div>
          <div style={{ fontSize: '24px', fontWeight: 800, color: '#241a3d', marginTop: '4px' }}>
            {matchPercentage}%
          </div>
        </div>

        <div>
          <div style={{ fontSize: '11.5px', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
            Total Taxable Value
          </div>
          <div style={{ fontSize: '20px', fontWeight: 800, color: 'var(--brand)', marginTop: '6px' }}>
            ₹{formatInr(summaryValues.taxable)}
          </div>
        </div>
      </div>

      {/* 2. 5 Summary Metric Boxes */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
          gap: '10px',
          marginBottom: '16px'
        }}
      >
        <div style={{ background: 'var(--panel)', border: '1.5px solid var(--border)', padding: '10px 14px', borderRadius: 0 }}>
          <div style={{ fontSize: '11.5px', fontWeight: 700, color: '#64748b' }}>Taxable Value</div>
          <div style={{ fontSize: '16px', fontWeight: 800, color: '#241a3d', marginTop: '4px' }}>
            ₹{formatInr(summaryValues.taxable)}
          </div>
        </div>

        <div style={{ background: 'var(--panel)', border: '1.5px solid var(--border)', padding: '10px 14px', borderRadius: 0 }}>
          <div style={{ fontSize: '11.5px', fontWeight: 700, color: '#64748b' }}>IGST</div>
          <div style={{ fontSize: '16px', fontWeight: 800, color: '#241a3d', marginTop: '4px' }}>
            ₹{formatInr(summaryValues.igst)}
          </div>
        </div>

        <div style={{ background: 'var(--panel)', border: '1.5px solid var(--border)', padding: '10px 14px', borderRadius: 0 }}>
          <div style={{ fontSize: '11.5px', fontWeight: 700, color: '#64748b' }}>CGST</div>
          <div style={{ fontSize: '16px', fontWeight: 800, color: '#241a3d', marginTop: '4px' }}>
            ₹{formatInr(summaryValues.cgst)}
          </div>
        </div>

        <div style={{ background: 'var(--panel)', border: '1.5px solid var(--border)', padding: '10px 14px', borderRadius: 0 }}>
          <div style={{ fontSize: '11.5px', fontWeight: 700, color: '#64748b' }}>SGST</div>
          <div style={{ fontSize: '16px', fontWeight: 800, color: '#241a3d', marginTop: '4px' }}>
            ₹{formatInr(summaryValues.sgst)}
          </div>
        </div>

        <div style={{ background: 'var(--panel)', border: '1.5px solid var(--border)', padding: '10px 14px', borderRadius: 0 }}>
          <div style={{ fontSize: '11.5px', fontWeight: 700, color: '#64748b' }}>Total Tax Amount</div>
          <div style={{ fontSize: '16px', fontWeight: 800, color: 'var(--brand)', marginTop: '4px' }}>
            ₹{formatInr(summaryValues.totalTax)}
          </div>
        </div>
      </div>

      {/* 3. Main Category Table Card Container with Controls & Table */}
      <div className="card gstr1-card" style={{ width: '100%', background: 'var(--panel)', border: '1px solid var(--line)', padding: '20px', borderRadius: 0, boxShadow: '0 1px 3px rgba(0, 0, 0, 0.05)', boxSizing: 'border-box' }}>
        {/* Controls: Search Input, Claim Month Filter, Refresh & Excel Export */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '12px',
            marginBottom: '16px',
            flexWrap: 'wrap'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flex: 1, minWidth: '240px', flexWrap: 'wrap' }}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#64748b" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="11" cy="11" r="8"></circle>
              <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
            </svg>
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search Supplier Name, GSTIN, Invoice No..."
              style={{
                width: '100%',
                maxWidth: '300px',
                border: '1px solid #cbd5e1',
                padding: '6px 12px',
                fontSize: '12.5px',
                outline: 'none',
                borderRadius: 0
              }}
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                style={{
                  border: 'none',
                  background: 'transparent',
                  cursor: 'pointer',
                  color: '#64748b',
                  fontSize: '13px'
                }}
              >
                ✕ Clear
              </button>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <span style={{ fontSize: '12px', color: '#64748b', fontWeight: 600 }}>
              Showing {filteredItems.length} of {monthScopedItems.length} records
            </span>
            <button
              type="button"
              className="btn-gstr1 btn-refresh"
              onClick={handleRefresh}
              disabled={isRefreshing || isLocked}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '6px 14px',
                fontSize: '12px',
                fontWeight: 700,
                cursor: isRefreshing || isLocked ? 'not-allowed' : 'pointer',
                opacity: isLocked ? 0.6 : 1
              }}
              title={isLocked ? 'Month is locked - refresh disabled' : 'Reload latest reconciliation data'}
            >
              <svg
                width="15"
                height="15"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className={isRefreshing ? 'spin-icon' : ''}
              >
                <path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67"></path>
              </svg>
              <span>{isRefreshing ? 'Refreshing...' : 'Refresh'}</span>
            </button>
            <button
              type="button"
              onClick={handleExportExcel}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                background: '#15803d',
                color: '#ffffff',
                border: 'none',
                padding: '6px 14px',
                fontSize: '12px',
                fontWeight: 700,
                cursor: 'pointer',
                borderRadius: 0
              }}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <polyline points="7 10 12 15 17 10" />
                <line x1="12" y1="15" x2="12" y2="3" />
              </svg>
              Export Excel
            </button>
          </div>
        </div>

        {/* 4. Standard Clean Table matching Matched Invoices Sheet */}
        <div className="detail-sheet-table-wrapper" style={{ overflowX: 'auto', border: '1px solid var(--border)', background: 'var(--panel)', width: '100%' }}>
          <table className="detail-sheet-table">
            <thead>
              <tr>
                <th style={{ width: '45px', minWidth: '45px', textAlign: 'center' }}>#</th>
                <th style={{ width: '120px', minWidth: '120px', textAlign: 'center' }}>STATUS</th>
                <th style={{ width: '100px', minWidth: '100px', textAlign: 'center' }}>2B MONTH</th>
                <th style={{ width: '100px', minWidth: '100px', textAlign: 'center' }}>BOOK MONTH</th>
                <th style={{ width: '110px', minWidth: '110px', textAlign: 'center' }}>DATE</th>
                <th style={{ width: '165px', minWidth: '165px', textAlign: 'center' }}>INVOICE NO.</th>
                <th style={{ width: '160px', minWidth: '160px', textAlign: 'center' }}>SUPPLIER GSTIN</th>
                <th style={{ width: '250px', minWidth: '250px', textAlign: 'center' }}>SUPPLIER NAME</th>
                <th style={{ width: '135px', minWidth: '135px', textAlign: 'center' }}>TAXABLE (₹)</th>
                <th style={{ width: '115px', minWidth: '115px', textAlign: 'center' }}>IGST (₹)</th>
                <th style={{ width: '115px', minWidth: '115px', textAlign: 'center' }}>CGST (₹)</th>
                <th style={{ width: '115px', minWidth: '115px', textAlign: 'center' }}>SGST (₹)</th>
                <th style={{ width: '135px', minWidth: '135px', textAlign: 'center' }}>TOTAL (₹)</th>
              </tr>
            </thead>
            <tbody>
              {filteredItems.length === 0 ? (
                <tr>
                  <td colSpan={13} style={{ padding: '42px 16px', textAlign: 'center', color: '#6B6690', fontSize: '14px', fontWeight: 600 }}>
                    No data
                  </td>
                </tr>
              ) : (
                filteredItems.map((row, idx) => (
                  <tr key={row.id || idx}>
                    <td style={{ width: '45px', minWidth: '45px', textAlign: 'center', fontWeight: 700, color: '#1E1747' }}>
                      {idx + 1}
                    </td>
                    <td style={{ width: '120px', minWidth: '120px', textAlign: 'center', whiteSpace: 'nowrap' }}>
                      <span
                        style={{
                          display: 'inline-block',
                          padding: '4px 9px',
                          fontSize: '11.5px',
                          fontWeight: 700,
                          background: '#dcfce7',
                          color: '#15803d',
                          border: '1.5px solid #86efac',
                          borderRadius: 0,
                          whiteSpace: 'nowrap'
                        }}
                      >
                        Verified
                      </span>
                    </td>
                    <td style={{ width: '100px', minWidth: '100px', textAlign: 'center', color: '#1E1747', fontWeight: 600 }}>
                      {row.month2b || row.claimMonth || workingMonth}
                    </td>
                    <td style={{ width: '100px', minWidth: '100px', textAlign: 'center', color: '#64748b', fontWeight: 600 }}>
                      {row.originalMonth}
                    </td>
                    <td style={{ width: '110px', minWidth: '110px', color: '#1E1747', whiteSpace: 'nowrap', fontWeight: 500 }}>
                      {row.date}
                    </td>
                    <td style={{ width: '165px', minWidth: '165px', textAlign: 'left', fontWeight: 700, color: '#1E1747', fontSize: '14px' }}>
                      {row.invNo}
                    </td>
                    <td style={{ width: '160px', minWidth: '160px', fontFamily: 'monospace, monospace', fontSize: '12.5px', color: '#1E1747', fontWeight: 600 }}>
                      {row.gstin}
                    </td>
                    <td style={{ width: '250px', minWidth: '250px', textAlign: 'left', fontWeight: 600, color: '#1E1747', wordBreak: 'break-word', whiteSpace: 'normal' }}>
                      {row.supplierName}
                    </td>
                    <td className="amt-cell" style={{ width: '135px', minWidth: '135px' }}>
                      {renderAmountCell(row.bTaxable)}
                    </td>
                    <td className="amt-cell" style={{ width: '115px', minWidth: '115px' }}>
                      {renderAmountCell(row.bIgst)}
                    </td>
                    <td className="amt-cell" style={{ width: '115px', minWidth: '115px' }}>
                      {renderAmountCell(row.bCgst)}
                    </td>
                    <td className="amt-cell" style={{ width: '115px', minWidth: '115px' }}>
                      {renderAmountCell(row.bSgst)}
                    </td>
                    <td className="amt-cell" style={{ width: '135px', minWidth: '135px' }}>
                      {renderAmountCell(row.bTotal, true)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
