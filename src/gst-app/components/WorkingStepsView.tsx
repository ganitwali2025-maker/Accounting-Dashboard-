import React, { useMemo, useState, useEffect, useCallback, lazy, Suspense } from 'react';
import { StepItem, ViewType, BusinessSettings } from '../types/gst';
import { updateQueryParams } from '../utils/router';
import { useLiveReconciliation } from '../services/recoSyncService';
import { parseWorkingMonth } from '../services/lockService';
import { syncOldItcPool } from '../services/oldItcService';

// Group Sheets (lazy-loaded on demand)
const VarianceSheet = lazy(() => import('./groups/VarianceSheet'));
const DebitNotesSheet = lazy(() => import('./groups/DebitNotesSheet'));
const TimeLimitSheet = lazy(() => import('./groups/TimeLimitSheet'));
const ReversalReviewSheet = lazy(() => import('./groups/ReversalReviewSheet'));
const TieOutSheet = lazy(() => import('./groups/TieOutSheet'));
const ExposureSheet = lazy(() => import('./groups/ExposureSheet'));
const NetLiabilitySheet = lazy(() => import('./groups/NetLiabilitySheet'));
const UtilisationSheet = lazy(() => import('./groups/UtilisationSheet'));
const FilingTrackerSheet = lazy(() => import('./groups/FilingTrackerSheet'));
const PeriodLockSheet = lazy(() => import('./groups/PeriodLockSheet'));
const AuditTrailSheet = lazy(() => import('./groups/AuditTrailSheet'));

interface WorkingStepsViewProps {
  steps: StepItem[];
  toggleStepDone?: (id: number) => void;
  setView: (view: ViewType) => void;
  showToast: (msg: string) => void;
  fy?: string;
  setFy?: (fy: string) => void;
  month?: string;
  setMonth?: (month: string) => void;
  settings?: BusinessSettings;
}

function formatInr(val: number): string {
  if (val === null || val === undefined || isNaN(val)) return '0.00';
  return val.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

function StepArrowTrail() {
  return (
    <span className="step-arrow-trail" aria-hidden="true">
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <svg
          key={i}
          className="step-arrow-chevron"
          style={{ ['--chevron-i' as string]: i }}
          width="11"
          height="14"
          viewBox="0 0 12 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <polyline points="3 2 9 8 3 14" />
        </svg>
      ))}
    </span>
  );
}

type GroupId = 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | null;
type SheetId =
  | 'variance'
  | 'debit-notes'
  | 'time-limit'
  | 'reversal'
  | 'tie-out'
  | 'exposure'
  | 'net-liability'
  | 'utilisation'
  | 'filing-tracker'
  | 'period-lock'
  | 'audit-trail'
  | null;

export default function WorkingStepsView({
  steps,
  setView,
  showToast,
  fy = 'FY 2026–27',
  setFy,
  month,
  setMonth,
  settings
}: WorkingStepsViewProps) {
  const [activeSheet, setActiveSheet] = useState<SheetId>(() => {
    if (typeof window !== 'undefined') {
      const hash = window.location.hash.toLowerCase();
      if (hash.startsWith('#sheet-')) {
        return hash.replace('#sheet-', '') as SheetId;
      }
    }
    return null;
  });
  const [version, setVersion] = useState(0);
  const [stepsTab, setStepsTab] = useState<'steps' | 'reconciliation' | 'tax-liability' | 'reports'>(() => {
    if (typeof window !== 'undefined') {
      const hash = window.location.hash.toLowerCase();
      if (['#group-b', '#group-c', '#/gst/itc-reconciliation', '#sheet-variance', '#sheet-debit-notes'].includes(hash)) return 'reconciliation';
      if (['#group-e', '#/gst/gstr-3b-liability', '#sheet-net-liability', '#sheet-utilisation'].includes(hash)) return 'tax-liability';
      if (['#group-d', '#group-f', '#/gst/reports-audit-trail', '#sheet-time-limit', '#sheet-reversal', '#sheet-tie-out', '#sheet-exposure', '#sheet-filing-tracker', '#sheet-period-lock', '#sheet-audit-trail'].includes(hash)) return 'reports';
      if (hash === '#group-a' || hash === '#/gst/workflow') return 'steps';
      try {
        const saved = (localStorage.getItem('gst_active_group') || '').toUpperCase();
        if (saved === 'B' || saved === 'C') return 'reconciliation';
        if (saved === 'E') return 'tax-liability';
        if (saved === 'D' || saved === 'F') return 'reports';
      } catch { }
    }
    return 'steps';
  });
  const [isLowZoom, setIsLowZoom] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.outerWidth || !window.innerWidth) return false;
    return window.outerWidth / window.innerWidth <= 0.85;
  });

  useEffect(() => {
    const checkZoom = () => {
      if (!window.outerWidth || !window.innerWidth) return;
      setIsLowZoom(window.outerWidth / window.innerWidth <= 0.85);
    };
    checkZoom();
    window.addEventListener('resize', checkZoom);
    return () => window.removeEventListener('resize', checkZoom);
  }, []);

  useEffect(() => {
    const bump = () => setVersion((v) => v + 1);
    window.addEventListener('old-itc-updated', bump);
    window.addEventListener('register-synced', bump);
    window.addEventListener('storage', bump);
    return () => {
      window.removeEventListener('old-itc-updated', bump);
      window.removeEventListener('register-synced', bump);
      window.removeEventListener('storage', bump);
    };
  }, []);

  const workingMonth = useMemo(() => {
    return parseWorkingMonth(month, fy);
  }, [fy, month]);

  const displayFy = useMemo(() => {
    const rawFy = (fy || 'FY 2026–27').trim();
    return rawFy.startsWith('FY') ? rawFy : `FY ${rawFy}`;
  }, [fy]);

  const dateRangeText = useMemo(() => {
    const parts = (workingMonth || 'Oct-2026').split('-');
    const mon = parts[0] || 'Oct';
    const yr = parseInt(parts[1], 10) || 2026;
    const MONTH_DAYS: Record<string, number> = {
      Jan: 31, Feb: (yr % 4 === 0 && yr % 100 !== 0) || (yr % 400 === 0) ? 29 : 28,
      Mar: 31, Apr: 30, May: 31, Jun: 30,
      Jul: 31, Aug: 31, Sep: 30, Oct: 31,
      Nov: 30, Dec: 31
    };
    const days = MONTH_DAYS[mon] || 31;
    return `01–${days} ${mon} ${yr}`;
  }, [workingMonth]);

  // Live one-way sync with Reco sheet engine
  const recoData = useLiveReconciliation(workingMonth);

  // Sync hash routing on mount, hashchange, popstate, and custom event
  const syncFromHash = useCallback(() => {
    let hash = window.location.hash.toLowerCase();

    // If no hash in URL, restore from localStorage if user was viewing a group
    if (!hash) {
      try {
        const savedGroup = localStorage.getItem('gst_active_group');
        if (savedGroup) {
          hash = `#group-${savedGroup.toLowerCase()}`;
        }
      } catch { }
    }

    if (hash === '#group-a' || hash === '#/gst/workflow') {
      setStepsTab('steps');
      setActiveSheet(null);
    } else if (hash === '#group-b' || hash === '#group-c' || hash === '#/gst/itc-reconciliation') {
      setStepsTab('reconciliation');
      setActiveSheet(null);
    } else if (hash === '#group-e' || hash === '#/gst/gstr-3b-liability') {
      setStepsTab('tax-liability');
      setActiveSheet(null);
    } else if (hash === '#group-d' || hash === '#group-f' || hash === '#/gst/reports-audit-trail') {
      setStepsTab('reports');
      setActiveSheet(null);
    } else if (hash === '#sheet-variance') {
      setStepsTab('reconciliation');
      setActiveSheet('variance');
    } else if (hash === '#sheet-debit-notes') {
      setStepsTab('reconciliation');
      setActiveSheet('debit-notes');
    } else if (hash === '#sheet-time-limit') {
      setStepsTab('reports');
      setActiveSheet('time-limit');
    } else if (hash === '#sheet-reversal') {
      setStepsTab('reports');
      setActiveSheet('reversal');
    } else if (hash === '#sheet-tie-out') {
      setStepsTab('reports');
      setActiveSheet('tie-out');
    } else if (hash === '#sheet-exposure') {
      setStepsTab('reports');
      setActiveSheet('exposure');
    } else if (hash === '#sheet-net-liability') {
      setStepsTab('tax-liability');
      setActiveSheet('net-liability');
    } else if (hash === '#sheet-utilisation') {
      setStepsTab('tax-liability');
      setActiveSheet('utilisation');
    } else if (hash === '#sheet-filing-tracker') {
      setStepsTab('reports');
      setActiveSheet('filing-tracker');
    } else if (hash === '#sheet-period-lock') {
      setStepsTab('reports');
      setActiveSheet('period-lock');
    } else if (hash === '#sheet-audit-trail') {
      setStepsTab('reports');
      setActiveSheet('audit-trail');
    } else {
      setActiveSheet(null);
    }
  }, []);

  useEffect(() => {
    const handleSync = () => syncFromHash();
    window.addEventListener('hashchange', handleSync);
    window.addEventListener('popstate', handleSync);
    window.addEventListener('gst_active_group_changed', handleSync);
    return () => {
      window.removeEventListener('hashchange', handleSync);
      window.removeEventListener('popstate', handleSync);
      window.removeEventListener('gst_active_group_changed', handleSync);
    };
  }, [syncFromHash]);

  const navigateToSheet = (sheetId: SheetId, parentGroup: GroupId) => {
    if (sheetId) {
      if (parentGroup) {
        try {
          localStorage.setItem('gst_active_group', parentGroup);
        } catch { }
      }
      window.location.hash = `#sheet-${sheetId}`;
      setActiveSheet(sheetId);
    } else if (parentGroup) {
      try {
        localStorage.setItem('gst_active_group', parentGroup);
      } catch { }
      window.location.hash = `#group-${parentGroup.toLowerCase()}`;
      if (parentGroup === 'B' || parentGroup === 'C') setStepsTab('reconciliation');
      else if (parentGroup === 'D' || parentGroup === 'E' || parentGroup === 'F') setStepsTab('reports');
      else setStepsTab('steps');
      setActiveSheet(null);
    } else {
      window.location.hash = '';
      setActiveSheet(null);
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('gst_active_group_changed', { detail: parentGroup }));
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    }
  };

  // Old ITC Data sync (only invoices claimed in the selected workingMonth, or all when ALL)
  const isAllMonths = !month || month.toUpperCase() === 'ALL';
  const oldItcSyncMonth = useMemo(() => {
    return isAllMonths ? parseWorkingMonth('Mar', fy) : workingMonth;
  }, [isAllMonths, fy, workingMonth]);

  const oldItcData = useMemo(() => {
    return syncOldItcPool(oldItcSyncMonth);
  }, [oldItcSyncMonth, version]);

  const workingMonthOldItcCount = useMemo(() => {
    if (isAllMonths) {
      return oldItcData.matchedClaimItems.length;
    }
    return oldItcData.matchedClaimItems.filter(
      (i) => (i.claimMonth || i.month2b) === workingMonth
    ).length;
  }, [oldItcData.matchedClaimItems, workingMonth, isAllMonths]);

  const primarySteps = (steps || []).slice(0, 4);

  const getStepIcon = (index: number) => {
    switch (index) {
      case 0:
        return (
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
            <polyline points="14 2 14 8 20 8" />
            <line x1="16" y1="13" x2="8" y2="13" />
            <line x1="16" y1="17" x2="8" y2="17" />
          </svg>
        );
      case 1:
        return (
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" />
            <line x1="3" y1="6" x2="21" y2="6" />
            <path d="M16 10a4 4 0 0 1-8 0" />
          </svg>
        );
      case 2:
        return (
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="17 1 21 5 17 9" />
            <path d="M3 11V9a4 4 0 0 1 4-4h14" />
            <polyline points="7 23 3 19 7 15" />
            <path d="M21 13v2a4 4 0 0 1-4 4H3" />
          </svg>
        );
      case 3:
      default:
        return (
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
            <polyline points="14 2 14 8 20 8" />
            <polyline points="9 15 11 17 15 12" />
          </svg>
        );
    }
  };

  const handleOpenModule = (index: number, stepTitle: string) => {
    try {
      localStorage.setItem('gst_active_group', 'A');
    } catch { }
    window.location.hash = '#group-a';
    if (index === 0) setView('g1-sheet');
    else if (index === 1) setView('itc-reg');
    else if (index === 2) setView('rcm');
    else if (index === 3) setView('g2b');
    else showToast(`${stepTitle} module opened.`);
  };

  // -----------------------------------------------------------------
  // RENDER ACTIVE SHEET IF OPEN
  // -----------------------------------------------------------------
  if (activeSheet) {
    return (
      <>
        <div style={{ padding: '4px 0 24px 0', flex: '1 0 auto' }}>
          <Suspense fallback={<div style={{ padding: '24px', color: 'var(--muted)', fontSize: '13.5px', fontWeight: 500 }}>Loading sheet...</div>}>
            {activeSheet === 'variance' && (
              <VarianceSheet
                workingMonth={workingMonth}
                onBack={() => navigateToSheet(null, 'B')}
                showToast={showToast}
              />
            )}
            {activeSheet === 'debit-notes' && (
              <DebitNotesSheet
                workingMonth={workingMonth}
                onBack={() => navigateToSheet(null, 'B')}
                showToast={showToast}
              />
            )}
            {activeSheet === 'time-limit' && (
              <TimeLimitSheet
                workingMonth={workingMonth}
                fy={fy}
                onBack={() => navigateToSheet(null, 'D')}
                showToast={showToast}
              />
            )}
            {activeSheet === 'reversal' && (
              <ReversalReviewSheet
                workingMonth={workingMonth}
                onBack={() => navigateToSheet(null, 'D')}
                showToast={showToast}
              />
            )}
            {activeSheet === 'tie-out' && (
              <TieOutSheet
                workingMonth={workingMonth}
                onBack={() => navigateToSheet(null, 'D')}
                showToast={showToast}
              />
            )}
            {activeSheet === 'exposure' && (
              <ExposureSheet
                workingMonth={workingMonth}
                settings={settings}
                onBack={() => navigateToSheet(null, 'D')}
                onOpenSettings={() => setView('set')}
                showToast={showToast}
              />
            )}
            {activeSheet === 'net-liability' && (
              <NetLiabilitySheet
                workingMonth={workingMonth}
                onBack={() => navigateToSheet(null, 'E')}
                showToast={showToast}
              />
            )}
            {activeSheet === 'utilisation' && (
              <UtilisationSheet
                workingMonth={workingMonth}
                settings={settings}
                onBack={() => navigateToSheet(null, 'E')}
                showToast={showToast}
              />
            )}
            {activeSheet === 'filing-tracker' && (
              <FilingTrackerSheet
                workingMonth={workingMonth}
                fy={fy}
                onBack={() => navigateToSheet(null, 'F')}
                showToast={showToast}
              />
            )}
            {activeSheet === 'period-lock' && (
              <PeriodLockSheet
                workingMonth={workingMonth}
                fy={fy}
                onBack={() => navigateToSheet(null, 'F')}
                showToast={showToast}
              />
            )}
            {activeSheet === 'audit-trail' && (
              <AuditTrailSheet
                workingMonth={workingMonth}
                onBack={() => navigateToSheet(null, 'F')}
                showToast={showToast}
              />
            )}
          </Suspense>
        </div>
      </>
    );
  }

  // -----------------------------------------------------------------
  // DIRECT CARDS VIEW UNDER TABS (Steps, Reconciliation, Reports)
  // -----------------------------------------------------------------
  return (
    <div
      className="steps-root-flow"
      style={{
        display: 'flex',
        flexDirection: 'column',
        flex: '1 0 auto',
        background: 'transparent'
      }}
    >
      <div style={{ padding: isLowZoom ? '8px 0 24px 0' : '4px 0 24px 0' }}>
        {/* TAB 1: STEPS (GSTR-1, ITC, RCM, GSTR-2B) */}
        {stepsTab === 'steps' && (
          <>
            {/* GST Working Steps Text Banner */}
            <div className="wf-steps-banner">
              <div className="wf-steps-banner-top">
                <span className="wf-steps-banner-pill">
                  GST Return Workflow · {month === 'ALL' ? fy : `${month} · ${fy}`}
                </span>
                <span className="wf-steps-banner-meta">4 Core Working Steps</span>
              </div>
              <h2 className="wf-steps-banner-title">
                Step-by-Step Monthly GST Working Process
              </h2>
              <p className="wf-steps-banner-desc">
                Follow these 4 sequential steps before GSTR-2B reconciliation and GSTR-3B tax payment: first verify outward supplies in <strong>Step 1 (GSTR-1 Sales Output)</strong>, record purchase bills in <strong>Step 2 (Input Tax Credit)</strong>, calculate cash-payable reverse charge in <strong>Step 3 (RCM)</strong>, and cross-check government portal credit in <strong>Step 4 (GSTR-2B Statement)</strong>.
              </p>
            </div>

            <div className="steps-cards-grid wf-steps-grid-spaced">
            {primarySteps.map((s, index) => (
              <div
                key={s.id}
                role="button"
                tabIndex={0}
                className={`step-card ${s.done ? 'step-done' : ''}`}
                onClick={() => handleOpenModule(index, s.titleEn)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleOpenModule(index, s.titleEn);
                  }
                }}
                style={{ cursor: 'pointer' }}
              >
                <div className="step-card-header">
                  <div className={`step-card-icon-box icon-step-${index}`} title={s.titleEn}>
                    {getStepIcon(index)}
                  </div>
                  <span className="step-card-badge">Step {index + 1}</span>
                </div>
                <div className="step-card-body">
                  <h3 className="step-card-title">{s.titleEn}</h3>
                  <p className="step-card-desc-en">{s.descEn}</p>
                </div>
                <div className="step-card-footer step-card-footer-arrow">
                  <span className="step-workplace-link">Add GST Data</span>
                  <StepArrowTrail />
                </div>
              </div>
            ))}
            </div>
          </>
        )}

        {/* TAB 2: RECONCILIATION (Inward Supply Reconciliation + Deferred ITC & Supplier Follow-up) */}
        {stepsTab === 'reconciliation' && (
          <div className="steps-sections-stack wf-steps-stack-spaced">
            <div className="steps-section-block">
              <h2 className="steps-section-heading">Inward Supply Reconciliation</h2>
              <div className="steps-cards-grid">
                <div
                  role="button"
                  tabIndex={0}
                  className="step-card"
                  onClick={() => {
                    try { localStorage.setItem('gst_active_group', 'B'); } catch { }
                    window.location.hash = '#group-b';
                    setView('rec');
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      try { localStorage.setItem('gst_active_group', 'B'); } catch { }
                      window.location.hash = '#group-b';
                      setView('rec');
                    }
                  }}
                  style={{ cursor: 'pointer' }}
                >
                  <div className="step-card-header">
                    <div className="step-card-icon-box icon-indigo" title="ITC Reconciliation">
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="20 6 9 17 4 12" />
                        <polyline points="22 10 13 19 11 17" />
                      </svg>
                    </div>
                    <span className="step-card-badge">Step 5</span>
                  </div>
                  <div className="step-card-body">
                    <h3 className="step-card-title">ITC Reconciliation</h3>
                    <p className="step-card-desc-en">Compare Purchase Register with GSTR-2B to maximize verified ITC.</p>
                  </div>
                  <div className="step-card-footer step-card-footer-arrow">
                    <span className="step-workplace-link">Start Reconciliation</span>
                    <StepArrowTrail />
                  </div>
                </div>

                <div
                  role="button"
                  tabIndex={0}
                  className="step-card step-card-green"
                  onClick={() => {
                    try { localStorage.setItem('gst_active_group', 'B'); } catch { }
                    window.location.hash = '#group-b';
                    setView('reco-matched');
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      try { localStorage.setItem('gst_active_group', 'B'); } catch { }
                      window.location.hash = '#group-b';
                      setView('reco-matched');
                    }
                  }}
                  style={{ cursor: 'pointer' }}
                >
                  <div className="step-card-header">
                    <div className="step-card-icon-box icon-green" title="Matched Invoices – ITC Verified">
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
                        <polyline points="22 4 12 14.01 9 11.01" />
                      </svg>
                    </div>
                    <span className="step-card-badge" style={{ color: '#14532d', fontWeight: 700 }}>
                      {recoData.summary.matchedCount} Invoices
                    </span>
                  </div>
                  <div className="step-card-body">
                    <h3 className="step-card-title">Matched Invoices – ITC Verified</h3>
                    <p className="step-card-desc-en">Found in both purchase register and GSTR-2B. ITC may be claimed.</p>
                  </div>
                  <div className="step-card-footer step-card-footer-arrow">
                    <span className="step-workplace-link">Open Matched ITC</span>
                    <StepArrowTrail />
                  </div>
                </div>

                <div
                  role="button"
                  tabIndex={0}
                  className="step-card step-card-violet"
                  onClick={() => {
                    try { localStorage.setItem('gst_active_group', 'B'); } catch { }
                    window.location.hash = '#group-b';
                    setView('old-itc');
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      try { localStorage.setItem('gst_active_group', 'B'); } catch { }
                      window.location.hash = '#group-b';
                      setView('old-itc');
                    }
                  }}
                  style={{ cursor: 'pointer' }}
                >
                  <div className="step-card-header">
                    <div className="step-card-icon-box icon-violet" title="Old ITC - Carried Forward">
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                        <circle cx="12" cy="12" r="10" />
                        <polyline points="12 6 12 12 16 14" />
                      </svg>
                    </div>
                    <span className="step-card-badge" style={{ color: '#0F6B3C', fontWeight: 700 }}>
                      {workingMonthOldItcCount} Invoices
                    </span>
                  </div>
                  <div className="step-card-body">
                    <h3 className="step-card-title">Old ITC - Carried Forward</h3>
                    <p className="step-card-desc-en">Earlier months' unmatched ITC, matched and verified in a later month.</p>
                  </div>
                  <div className="step-card-footer step-card-footer-arrow">
                    <span className="step-workplace-link">Open Old ITC</span>
                    <StepArrowTrail />
                  </div>
                </div>

                <div
                  role="button"
                  tabIndex={0}
                  className="step-card"
                  onClick={() => {
                    try { localStorage.setItem('gst_active_group', 'B'); } catch { }
                    navigateToSheet('debit-notes', 'B');
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      try { localStorage.setItem('gst_active_group', 'B'); } catch { }
                      navigateToSheet('debit-notes', 'B');
                    }
                  }}
                  style={{ cursor: 'pointer' }}
                >
                  <div className="step-card-header">
                    <div className="step-card-icon-box icon-amber" title="Debit / Credit Note Adjustments">
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                        <line x1="5" y1="12" x2="19" y2="12" />
                      </svg>
                    </div>
                    <span className="step-card-badge" style={{ color: '#b45309', fontWeight: 700 }}>
                      {recoData.summary.debitNoteCount} Notes
                    </span>
                  </div>
                  <div className="step-card-body">
                    <h3 className="step-card-title">Debit / Credit Note Adjustments</h3>
                    <p className="step-card-desc-en">Minus notes that reduce ITC. Not matched with GSTR-2B.</p>
                  </div>
                  <div className="step-card-footer step-card-footer-arrow">
                    <span className="step-workplace-link">Open Notes</span>
                    <StepArrowTrail />
                  </div>
                </div>
              </div>
            </div>

            <div className="steps-section-block">
              <h2 className="steps-section-heading">Deferred ITC and Supplier Follow-up</h2>
              <div className="steps-cards-grid">
                <div
                  role="button"
                  tabIndex={0}
                  className="step-card step-card-red"
                  onClick={() => {
                    try { localStorage.setItem('gst_active_group', 'C'); } catch { }
                    window.location.hash = '#group-c';
                    setView('reco-missing-2b');
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      try { localStorage.setItem('gst_active_group', 'C'); } catch { }
                      window.location.hash = '#group-c';
                      setView('reco-missing-2b');
                    }
                  }}
                  style={{ cursor: 'pointer' }}
                >
                  <div className="step-card-header">
                    <div className="step-card-icon-box icon-red" title="Not in GSTR-2B">
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                        <polyline points="14 2 14 8 20 8" />
                        <line x1="9" y1="14" x2="15" y2="14" />
                      </svg>
                    </div>
                    <span className="step-card-badge" style={{ color: '#991b1b', fontWeight: 700 }}>
                      {recoData.summary.notIn2bCount} Invoices
                    </span>
                  </div>
                  <div className="step-card-body">
                    <h3 className="step-card-title">Not in GSTR-2B</h3>
                    <p className="step-card-desc-en">Recorded in your books but not reflected in GSTR-2B. Hold ITC.</p>
                  </div>
                  <div className="step-card-footer step-card-footer-arrow">
                    <span className="step-workplace-link">Open Missing in 2B</span>
                    <StepArrowTrail />
                  </div>
                </div>

                <div
                  role="button"
                  tabIndex={0}
                  className="step-card step-card-red"
                  onClick={() => {
                    try { localStorage.setItem('gst_active_group', 'C'); } catch { }
                    window.location.hash = '#group-c';
                    setView('reco-missing-books');
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      try { localStorage.setItem('gst_active_group', 'C'); } catch { }
                      window.location.hash = '#group-c';
                      setView('reco-missing-books');
                    }
                  }}
                  style={{ cursor: 'pointer' }}
                >
                  <div className="step-card-header">
                    <div className="step-card-icon-box icon-rose" title="Not in Purchase Register">
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
                        <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
                        <line x1="10" y1="10" x2="14" y2="14" />
                        <line x1="14" y1="10" x2="10" y2="14" />
                      </svg>
                    </div>
                    <span className="step-card-badge" style={{ color: '#991b1b', fontWeight: 700 }}>
                      0 Invoices
                    </span>
                  </div>
                  <div className="step-card-body">
                    <h3 className="step-card-title">Not in Purchase Register</h3>
                    <p className="step-card-desc-en">Appears in GSTR-2B but not recorded in your books. Record it.</p>
                  </div>
                  <div className="step-card-footer step-card-footer-arrow">
                    <span className="step-workplace-link">Open Missing in Books</span>
                    <StepArrowTrail />
                  </div>
                </div>

                <div
                  role="button"
                  tabIndex={0}
                  className="step-card step-card-darkred"
                  onClick={() => {
                    try { localStorage.setItem('gst_active_group', 'C'); } catch { }
                    window.location.hash = '#group-c';
                    setView('not-claim-itc');
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      try { localStorage.setItem('gst_active_group', 'C'); } catch { }
                      window.location.hash = '#group-c';
                      setView('not-claim-itc');
                    }
                  }}
                  style={{ cursor: 'pointer' }}
                >
                  <div className="step-card-header">
                    <div className="step-card-icon-box icon-darkred" title="Not Claim / Not Match ITC">
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                        <polygon points="7.86 2 16.14 2 22 7.86 22 16.14 16.14 22 7.86 22 2 16.14 2 7.86 7.86 2" />
                        <line x1="12" y1="8" x2="12" y2="12" />
                        <line x1="12" y1="16" x2="12.01" y2="16" />
                      </svg>
                    </div>
                    <span className="step-card-badge" style={{ color: '#991b1b', fontWeight: 700 }}>
                      {oldItcData.unmatchedItems.length} Invoices
                    </span>
                  </div>
                  <div className="step-card-body">
                    <h3 className="step-card-title">Not Claim / Not Match ITC</h3>
                    <p className="step-card-desc-en">Not Match and Not in 2B invoices, still unmatched after re-check. Follow up with supplier.</p>
                  </div>
                  <div className="step-card-footer step-card-footer-arrow">
                    <span className="step-workplace-link">Open Not Claim / Not Match</span>
                    <StepArrowTrail />
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: TAX LIABILITY COMPUTATION (GSTR-3B) */}
        {stepsTab === 'tax-liability' && (
          <div className="steps-sections-stack">
            {/* GSTR-3B Tax Liability Text Banner */}
            <div className="wf-steps-banner">
              <div className="wf-steps-banner-top">
                <span className="wf-steps-banner-pill">
                  GSTR-3B Computation · {month === 'ALL' ? fy : `${month} · ${fy}`}
                </span>
                <span className="wf-steps-banner-meta">Section 49 &amp; Rule 88A Offset</span>
              </div>
              <h2 className="wf-steps-banner-title">
                Tax Liability &amp; Credit Utilisation Summary
              </h2>
              <p className="wf-steps-banner-desc">
                Compute your final monthly GSTR-3B tax position: combine <strong>Output Tax + RCM Liability + ITC Reversals</strong> minus verified <strong>Eligible ITC</strong> head-wise (IGST, CGST, SGST), and track how liability is discharged via Electronic Credit Ledger and Cash Ledger under Section 49 rules.
              </p>
            </div>

            <div className="steps-section-block wf-steps-grid-spaced">
              <h2 className="steps-section-heading">Tax Liability Computation (GSTR-3B)</h2>
              <div className="steps-cards-grid">
                <div
                  role="button"
                  tabIndex={0}
                  className="step-card"
                  onClick={() => navigateToSheet('net-liability', 'E')}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      navigateToSheet('net-liability', 'E');
                    }
                  }}
                  style={{ cursor: 'pointer' }}
                >
                  <div className="step-card-header">
                    <div className="step-card-icon-box icon-teal" title="Net Tax Liability Statement">
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                        <line x1="12" y1="1" x2="12" y2="23" />
                        <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
                      </svg>
                    </div>
                    <span className="step-card-badge" style={{ color: '#0F6B3C', fontWeight: 700 }}>
                      GSTR-3B
                    </span>
                  </div>
                  <div className="step-card-body">
                    <h3 className="step-card-title">Net Tax Liability Statement</h3>
                    <p className="step-card-desc-en">Output tax plus RCM plus reversal minus eligible ITC, head-wise.</p>
                  </div>
                  <div className="step-card-footer step-card-footer-arrow">
                    <span className="step-workplace-link">Open Net Liability</span>
                    <StepArrowTrail />
                  </div>
                </div>

                <div
                  role="button"
                  tabIndex={0}
                  className="step-card"
                  onClick={() => navigateToSheet('utilisation', 'E')}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      navigateToSheet('utilisation', 'E');
                    }
                  }}
                  style={{ cursor: 'pointer' }}
                >
                  <div className="step-card-header">
                    <div className="step-card-icon-box icon-sky" title="Credit / Cash Ledger Utilisation">
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                        <rect x="2" y="4" width="20" height="16" rx="2" />
                        <line x1="10" y1="4" x2="10" y2="20" />
                        <line x1="2" y1="10" x2="20" y2="10" />
                      </svg>
                    </div>
                    <span className="step-card-badge" style={{ color: '#0F6B3C', fontWeight: 700 }}>
                      Section 49
                    </span>
                  </div>
                  <div className="step-card-body">
                    <h3 className="step-card-title">Credit / Cash Ledger Utilisation</h3>
                    <p className="step-card-desc-en">How much liability is paid from ITC and how much in cash, as per Section 49 order.</p>
                  </div>
                  <div className="step-card-footer step-card-footer-arrow">
                    <span className="step-workplace-link">Open Utilisation</span>
                    <StepArrowTrail />
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: REPORTS (Statutory Compliance, Filing & Audit Trail) */}
        {stepsTab === 'reports' && (
          <div className="steps-sections-stack wf-steps-stack-spaced">
            <div className="steps-section-block">
              <h2 className="steps-section-heading">Statutory Compliance and Risk Control</h2>
              <div className="steps-cards-grid">
                <div
                  role="button"
                  tabIndex={0}
                  className="step-card"
                  onClick={() => navigateToSheet('time-limit', 'D')}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      navigateToSheet('time-limit', 'D');
                    }
                  }}
                  style={{ cursor: 'pointer' }}
                >
                  <div className="step-card-header">
                    <div className="step-card-icon-box icon-rose" title="ITC Time-limit Monitor">
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                        <circle cx="12" cy="12" r="10" />
                        <polyline points="12 6 12 12 16 14" />
                      </svg>
                    </div>
                    <span className="step-card-badge" style={{ color: '#dc2626', fontWeight: 700 }}>
                      {recoData.summary.notMatchCount + recoData.summary.notIn2bCount} Invoices
                    </span>
                  </div>
                  <div className="step-card-body">
                    <h3 className="step-card-title">ITC Time-limit Monitor [Section 16(4)]</h3>
                    <p className="step-card-desc-en">Last date to claim ITC under Section 16(4). Days left and ITC at risk.</p>
                  </div>
                  <div className="step-card-footer step-card-footer-arrow">
                    <span className="step-workplace-link">Open Time-limit</span>
                    <StepArrowTrail />
                  </div>
                </div>

                <div
                  role="button"
                  tabIndex={0}
                  className="step-card"
                  onClick={() => navigateToSheet('reversal', 'D')}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      navigateToSheet('reversal', 'D');
                    }
                  }}
                  style={{ cursor: 'pointer' }}
                >
                  <div className="step-card-header">
                    <div className="step-card-icon-box icon-orange" title="ITC Reversal Review">
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="1 4 1 10 7 10" />
                        <path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10" />
                      </svg>
                    </div>
                    <span className="step-card-badge" style={{ color: '#b91c1c', fontWeight: 700 }}>
                      Reversals
                    </span>
                  </div>
                  <div className="step-card-body">
                    <h3 className="step-card-title">ITC Reversal Review</h3>
                    <p className="step-card-desc-en">Rule 37 (180 days unpaid), Rule 37A, blocked credit Section 17(5), Rule 42/43.</p>
                  </div>
                  <div className="step-card-footer step-card-footer-arrow">
                    <span className="step-workplace-link">Open Reversal Review</span>
                    <StepArrowTrail />
                  </div>
                </div>

                <div
                  role="button"
                  tabIndex={0}
                  className="step-card"
                  onClick={() => navigateToSheet('tie-out', 'D')}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      navigateToSheet('tie-out', 'D');
                    }
                  }}
                  style={{ cursor: 'pointer' }}
                >
                  <div className="step-card-header">
                    <div className="step-card-icon-box icon-blue" title="Books-Returns Tie-out">
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                        <rect x="3" y="3" width="18" height="18" rx="2" />
                        <line x1="3" y1="9" x2="21" y2="9" />
                        <line x1="9" y1="21" x2="9" y2="9" />
                      </svg>
                    </div>
                    <span className="step-card-badge" style={{ color: '#0284c7', fontWeight: 700 }}>
                      8 Accounts
                    </span>
                  </div>
                  <div className="step-card-body">
                    <h3 className="step-card-title">Books-Returns Tie-out</h3>
                    <p className="step-card-desc-en">Match books accounts with returns. Difference should be zero.</p>
                  </div>
                  <div className="step-card-footer step-card-footer-arrow">
                    <span className="step-workplace-link">Open Tie-out</span>
                    <StepArrowTrail />
                  </div>
                </div>

                <div
                  role="button"
                  tabIndex={0}
                  className="step-card"
                  onClick={() => navigateToSheet('exposure', 'D')}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      navigateToSheet('exposure', 'D');
                    }
                  }}
                  style={{ cursor: 'pointer' }}
                >
                  <div className="step-card-header">
                    <div className="step-card-icon-box icon-amber" title="Interest and Late Fee Exposure">
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                        <circle cx="12" cy="12" r="10" />
                        <line x1="12" y1="8" x2="12" y2="12" />
                        <line x1="12" y1="16" x2="12.01" y2="16" />
                      </svg>
                    </div>
                    <span className="step-card-badge" style={{ color: '#c2410c', fontWeight: 700 }}>
                      Statutory
                    </span>
                  </div>
                  <div className="step-card-body">
                    <h3 className="step-card-title">Interest &amp; Late Fee Exposure</h3>
                    <p className="step-card-desc-en">Estimate of interest and late fee on late payment or wrongly availed ITC.</p>
                  </div>
                  <div className="step-card-footer step-card-footer-arrow">
                    <span className="step-workplace-link">Open Exposure</span>
                    <StepArrowTrail />
                  </div>
                </div>
              </div>
            </div>

            <div className="steps-section-block">
              <h2 className="steps-section-heading">Filing, Closure and Audit Trail</h2>
              <div className="steps-cards-grid">
                <div
                  role="button"
                  tabIndex={0}
                  className="step-card"
                  onClick={() => navigateToSheet('filing-tracker', 'F')}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      navigateToSheet('filing-tracker', 'F');
                    }
                  }}
                  style={{ cursor: 'pointer' }}
                >
                  <div className="step-card-header">
                    <div className="step-card-icon-box icon-emerald" title="Return Filing Tracker">
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                        <polyline points="14 2 14 8 20 8" />
                        <line x1="16" y1="13" x2="8" y2="13" />
                        <line x1="16" y1="17" x2="8" y2="17" />
                        <polyline points="10 9 9 9 8 9" />
                      </svg>
                    </div>
                    <span className="step-card-badge" style={{ color: '#0F6B3C', fontWeight: 700 }}>
                      Compliance
                    </span>
                  </div>
                  <div className="step-card-body">
                    <h3 className="step-card-title">Return Filing Tracker</h3>
                    <p className="step-card-desc-en">Track GSTR-1 and GSTR-3B due dates, filing status and ARN.</p>
                  </div>
                  <div className="step-card-footer step-card-footer-arrow">
                    <span className="step-workplace-link">Open Filing Tracker</span>
                    <StepArrowTrail />
                  </div>
                </div>

                <div
                  role="button"
                  tabIndex={0}
                  className="step-card"
                  onClick={() => navigateToSheet('period-lock', 'F')}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      navigateToSheet('period-lock', 'F');
                    }
                  }}
                  style={{ cursor: 'pointer' }}
                >
                  <div className="step-card-header">
                    <div className="step-card-icon-box icon-indigo" title="Period Lock (Books Closure)">
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                        <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                        <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                      </svg>
                    </div>
                    <span className="step-card-badge" style={{ color: '#0F6B3C', fontWeight: 700 }}>
                      Freeze Month
                    </span>
                  </div>
                  <div className="step-card-body">
                    <h3 className="step-card-title">Period Lock (Books Closure)</h3>
                    <p className="step-card-desc-en">Lock a month to freeze its reconciliation result.</p>
                  </div>
                  <div className="step-card-footer step-card-footer-arrow">
                    <span className="step-workplace-link">Open Period Lock</span>
                    <StepArrowTrail />
                  </div>
                </div>

                <div
                  role="button"
                  tabIndex={0}
                  className="step-card"
                  onClick={() => navigateToSheet('audit-trail', 'F')}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      navigateToSheet('audit-trail', 'F');
                    }
                  }}
                  style={{ cursor: 'pointer' }}
                >
                  <div className="step-card-header">
                    <div className="step-card-icon-box icon-fuchsia" title="Audit Trail and Working Papers">
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M12 20h9" />
                        <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
                      </svg>
                    </div>
                    <span className="step-card-badge" style={{ color: '#0F6B3C', fontWeight: 700 }}>
                      Audit Trail
                    </span>
                  </div>
                  <div className="step-card-body">
                    <h3 className="step-card-title">Audit Trail &amp; Working Papers</h3>
                    <p className="step-card-desc-en">All audit notes, Verified and Query status in one place.</p>
                  </div>
                  <div className="step-card-footer step-card-footer-arrow">
                    <span className="step-workplace-link">Open Audit Trail</span>
                    <StepArrowTrail />
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
