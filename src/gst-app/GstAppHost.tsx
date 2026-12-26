import './styles/gst-scoped.css';
import './styles/po-kpi-card.css';
import React, { Component, ErrorInfo, ReactNode, Suspense, lazy, useCallback, useEffect, useMemo } from 'react';
import { useGstStore } from './hooks/useGstStore';
import { initAutoSyncRetryListener } from './services/registerService';
import { parseWorkingMonth } from './services/lockService';
import { getViewFromPath } from './utils/router';
import type { ViewType } from './types/gst';
import type { NavTab } from '../components/DashboardView';
import RegisterPeriodBar from './components/RegisterPeriodBar';

const DashboardOverviewView = lazy(() => import('./components/DashboardOverviewView'));
const ItcDashboardView = lazy(() => import('./components/ItcDashboardView'));
const LiabilityDashboardView = lazy(() => import('./components/LiabilityDashboardView'));
const WorkingStepsView = lazy(() => import('./components/WorkingStepsView'));
const TaxRegisterView = lazy(() => import('./components/TaxRegisterView'));
const SettingsView = lazy(() => import('./components/SettingsView'));
const RcmRegisterView = lazy(() => import('./components/RcmRegisterView'));
const ReconciliationView = lazy(() => import('./components/ReconciliationView'));
const ItcRegisterView = lazy(() => import('./components/ItcRegisterView'));
const Gstr2bRegisterView = lazy(() => import('./components/Gstr2bRegisterView'));
const WorkingStepsDetailSheet = lazy(() => import('./components/WorkingStepsDetailSheet'));
const OldItcDetailSheet = lazy(() => import('./components/OldItcDetailSheet'));
const NotClaimItcDetailSheet = lazy(() => import('./components/NotClaimItcDetailSheet'));
const ComplianceCalendarView = lazy(() => import('./components/ComplianceCalendarView'));
const GstLawsUpdatesView = lazy(() => import('./components/GstLawsUpdatesView'));
const HelpSupportView = lazy(() => import('./components/HelpSupportView'));

interface ErrorBoundaryState {
  hasError: boolean;
}

class GstErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };
  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }
  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('GST Section ErrorBoundary:', error, info);
  }
  render() {
    if (this.state.hasError) {
      return (
        <div style={{ padding: '32px', textAlign: 'center', background: 'var(--panel)', border: '1px solid var(--bd)', borderRadius: '12px' }}>
          <h3 style={{ color: '#dc2626', fontSize: '17px', fontWeight: 800 }}>⚠️ GST Data Load me dikkat aayi</h3>
          <p style={{ color: 'var(--mut)', fontSize: '13px', marginTop: '6px' }}>
            Kripya retry karein ya doosra GST module chunein.
          </p>
          <button
            type="button"
            onClick={() => this.setState({ hasError: false })}
            style={{ marginTop: '14px', padding: '8px 18px', background: '#2e1573', color: '#fff', border: 'none', fontWeight: 700, cursor: 'pointer' }}
          >
            Retry
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

export type GstNavTab =
  | 'gst_overview'
  | 'gst_liability'
  | 'gst_itc_2b'
  | 'gst_gstr1'
  | 'gst_workflow'
  | 'gst_itc_recon'
  | 'gst_gstr3b'
  | 'gst_reports'
  | 'gst_calendar'
  | 'gst_updates'
  | 'gst_settings'
  | 'gst_help';

interface GstAppHostProps {
  activeTab: GstNavTab;
  onNavigateTab: (tab: NavTab) => void;
}

function mapOrbitTabToGstState(tab: GstNavTab): { view: ViewType; group?: string; hash?: string } {
  switch (tab) {
    case 'gst_overview':
      return { view: 'overview' };
    case 'gst_liability':
      return { view: 'liab' };
    case 'gst_itc_2b':
      return { view: 'itc' };
    case 'gst_gstr1':
      return { view: 'g1' };
    case 'gst_workflow':
      return { view: 'steps', group: 'A', hash: '#group-a' };
    case 'gst_itc_recon':
      return { view: 'steps', group: 'B', hash: '#group-b' };
    case 'gst_gstr3b':
      return { view: 'steps', group: 'E', hash: '#group-e' };
    case 'gst_reports':
      return { view: 'steps', group: 'D', hash: '#group-d' };
    case 'gst_calendar':
      return { view: 'calendar' };
    case 'gst_updates':
      return { view: 'laws' };
    case 'gst_settings':
      return { view: 'set' };
    case 'gst_help':
      return { view: 'help' };
  }
}

/** Embeds the exact original GST APP views inside Orbit with isolated .gst-section-scope CSS. */
export function GstAppHost({ activeTab }: GstAppHostProps) {
  const mapped = mapOrbitTabToGstState(activeTab);
  const {
    view,
    setView,
    fy,
    setFy,
    month,
    setMonth,
    monthlyData,
    invoices,
    isLocked,
    selectedInvoiceId,
    setSelectedInvoiceId,
    steps,
    settings,
    toastMessage,
    showToast,
    addInvoice,
    updateInvoice,
    deleteInvoice,
    clearInvoices,
    toggleLock,
    toggleStepDone,
    saveSettings,
    refreshInvoices,
    undoInvoices,
    redoInvoices,
    batchImportInvoices,
  } = useGstStore(mapped.view);

  useEffect(() => {
    const next = mapOrbitTabToGstState(activeTab);
    const curHash = typeof window !== 'undefined' ? window.location.hash.toLowerCase() : '';
    const hashView = getViewFromPath(curHash);
    const isWorkflowChild =
      activeTab === 'gst_workflow' &&
      (hashView === 'g1-sheet' || hashView === 'itc-reg' || hashView === 'rcm' || hashView === 'g2b');
    const isRecoChild =
      activeTab === 'gst_itc_recon' &&
      (hashView === 'rec' ||
        hashView === 'reco-matched' ||
        hashView === 'reco-missing-books' ||
        hashView === 'reco-missing-2b' ||
        hashView === 'reco-not-match' ||
        hashView === 'old-itc' ||
        hashView === 'not-claim-itc');
    const isGroupSubSheet = curHash.startsWith('#sheet-') && next.view === 'steps';

    if (next.group && !isWorkflowChild && !isRecoChild && !isGroupSubSheet) {
      try {
        localStorage.setItem('gst_active_group', next.group);
      } catch {}
    }
    if (isWorkflowChild || isRecoChild) {
      if (hashView) setView(hashView);
    } else {
      setView(next.view);
    }
    if (next.group && !isWorkflowChild && !isRecoChild && !isGroupSubSheet) {
      window.dispatchEvent(new CustomEvent('gst_active_group_changed', { detail: next.group }));
    }
  }, [activeTab, setView]);

  const workingMonth = useMemo(() => parseWorkingMonth(month, fy), [fy, month]);

  useEffect(() => {
    initAutoSyncRetryListener();
  }, []);

  const handleBackToGroup = useCallback(() => {
    let group = 'A';
    if (['g1-sheet', 'itc-reg', 'rcm', 'g2b'].includes(view)) group = 'A';
    else if (['rec', 'reco-matched', 'old-itc'].includes(view)) group = 'B';
    else if (['reco-missing-books', 'reco-missing-2b', 'reco-not-match', 'not-claim-itc'].includes(view)) group = 'C';
    try {
      localStorage.setItem('gst_active_group', group);
      window.location.hash = `#group-${group.toLowerCase()}`;
      window.dispatchEvent(new CustomEvent('gst_active_group_changed', { detail: group }));
    } catch {}
    setView('steps');
  }, [view, setView]);

  useEffect(() => {
    const onHeaderBack = () => handleBackToGroup();
    const onBackupImported = () => refreshInvoices(true);
    window.addEventListener('gst-back-to-group', onHeaderBack);
    window.addEventListener('gst-backup-imported', onBackupImported);
    return () => {
      window.removeEventListener('gst-back-to-group', onHeaderBack);
      window.removeEventListener('gst-backup-imported', onBackupImported);
    };
  }, [handleBackToGroup, refreshInvoices]);

  return (
    <div>
      {/* Strictly Scoped GST APP Root */}
      <div className="gst-section-scope">
        <GstErrorBoundary>
          <Suspense
            fallback={
              <div style={{ padding: '24px', color: 'var(--mut)', fontSize: '13.5px', fontWeight: 500 }}>
                Loading GST view...
              </div>
            }
          >
            {view !== 'steps' && view !== 'overview' && (
              <RegisterPeriodBar
                view={view}
                fy={fy}
                setFy={setFy}
                month={month}
                setMonth={setMonth}
                showToast={showToast}
              />
            )}

            {view === 'overview' && (
              <DashboardOverviewView
                fy={fy}
                setFy={setFy}
                month={month}
                setMonth={setMonth}
                monthlyData={monthlyData}
                invoices={invoices}
                setView={setView}
                showToast={showToast}
              />
            )}

            {view === 'itc' && (
              <ItcDashboardView
                month={month}
                setMonth={setMonth}
                monthlyData={monthlyData}
                setView={setView}
              />
            )}

            {view === 'liab' && (
              <LiabilityDashboardView
                month={month}
                setMonth={setMonth}
                monthlyData={monthlyData}
                setView={setView}
              />
            )}

            {view === 'steps' && (
              <WorkingStepsView
                steps={steps}
                toggleStepDone={toggleStepDone}
                setView={setView}
                showToast={showToast}
                fy={fy}
                setFy={setFy}
                month={month}
                setMonth={setMonth}
                settings={settings}
              />
            )}

            {(view === 'g1' || view === 'g1-sheet') && (
              <TaxRegisterView
                mode={view === 'g1' ? 'dashboard' : 'sheet'}
                invoices={invoices}
                isLocked={isLocked}
                onAddInvoice={addInvoice}
                onUpdateInvoice={updateInvoice}
                onDeleteInvoice={deleteInvoice}
                onClearInvoices={clearInvoices}
                onToggleLock={toggleLock}
                onRefresh={refreshInvoices}
                onUndo={undoInvoices}
                onRedo={redoInvoices}
                onBatchImport={batchImportInvoices}
                showToast={showToast}
                selectedInvoiceId={selectedInvoiceId}
                setSelectedInvoiceId={setSelectedInvoiceId}
                fy={fy}
                setFy={setFy}
                month={month}
                setMonth={setMonth}
              />
            )}

            {view === 'set' && <SettingsView settings={settings} onSave={saveSettings} />}

            {view === 'calendar' && <ComplianceCalendarView fy={fy} month={month} setView={setView} />}

            {view === 'laws' && <GstLawsUpdatesView setView={setView} />}

            {view === 'help' && <HelpSupportView setView={setView} showToast={showToast} />}

            {view === 'itc-reg' && (
              <ItcRegisterView showToast={showToast} fy={fy} setFy={setFy} month={month} setMonth={setMonth} />
            )}
            {view === 'rcm' && (
              <RcmRegisterView showToast={showToast} fy={fy} setFy={setFy} month={month} setMonth={setMonth} />
            )}
            {view === 'g2b' && (
              <Gstr2bRegisterView showToast={showToast} fy={fy} setFy={setFy} month={month} setMonth={setMonth} />
            )}
            {view === 'rec' && (
              <ReconciliationView showToast={showToast} fy={fy} month={month} monthlyData={monthlyData} />
            )}

            {view === 'reco-matched' && (
              <WorkingStepsDetailSheet
                category="matched"
                onBack={() => {
                  try {
                    localStorage.setItem('gst_active_group', 'B');
                    window.location.hash = '#group-b';
                  } catch {}
                  setView('steps');
                }}
                showToast={showToast}
                workingMonth={workingMonth}
              />
            )}
            {view === 'reco-missing-books' && (
              <WorkingStepsDetailSheet
                category="not-in-book"
                onBack={() => {
                  try {
                    localStorage.setItem('gst_active_group', 'C');
                    window.location.hash = '#group-c';
                  } catch {}
                  setView('steps');
                }}
                showToast={showToast}
                workingMonth={workingMonth}
              />
            )}
            {view === 'reco-missing-2b' && (
              <WorkingStepsDetailSheet
                category="not-in-2b"
                onBack={() => {
                  try {
                    localStorage.setItem('gst_active_group', 'C');
                    window.location.hash = '#group-c';
                  } catch {}
                  setView('steps');
                }}
                showToast={showToast}
                workingMonth={workingMonth}
              />
            )}
            {view === 'reco-not-match' && (
              <WorkingStepsDetailSheet
                category="not-match"
                onBack={() => {
                  try {
                    localStorage.setItem('gst_active_group', 'C');
                    window.location.hash = '#group-c';
                  } catch {}
                  setView('steps');
                }}
                showToast={showToast}
                workingMonth={workingMonth}
              />
            )}

            {view === 'old-itc' && (
              <OldItcDetailSheet
                onBack={() => {
                  try {
                    localStorage.setItem('gst_active_group', 'B');
                    window.location.hash = '#group-b';
                  } catch {}
                  setView('steps');
                }}
                showToast={showToast}
                workingMonth={month.toUpperCase() === 'ALL' ? 'ALL' : workingMonth}
                fyEndMonth={parseWorkingMonth('Mar', fy)}
              />
            )}

            {view === 'not-claim-itc' && (
              <NotClaimItcDetailSheet
                onBack={() => {
                  try {
                    localStorage.setItem('gst_active_group', 'C');
                    window.location.hash = '#group-c';
                  } catch {}
                  setView('steps');
                }}
                showToast={showToast}
                workingMonth={workingMonth}
              />
            )}
          </Suspense>
        </GstErrorBoundary>

        {toastMessage && <div className="gt">{toastMessage}</div>}
      </div>
    </div>
  );
}
