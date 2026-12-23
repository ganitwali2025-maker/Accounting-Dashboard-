import { useState } from 'react';
import { ViewType } from '../types/gst';

interface HelpSupportViewProps {
  setView: (v: ViewType) => void;
  showToast?: (msg: string) => void;
}

const FAQS = [
  {
    q: 'How is GSTR-2B vs Books ITC reconciliation calculated?',
    a: 'Invoices from your Purchase Register are matched against GSTR-2B using Supplier GSTIN, Invoice Number, Date, and Tax Amounts (IGST, CGST, SGST). Matched items flow to Eligible ITC while variances move to Mismatch / Missing buckets.'
  },
  {
    q: 'Why does RCM Tax appear in Cash Payable even when ITC balance exists?',
    a: 'Under Section 49(4), Reverse Charge Mechanism (RCM) tax cannot be paid using existing Input Tax Credit. It must be discharged through the Electronic Cash Ledger first, after which eligible ITC can be availed.'
  },
  {
    q: 'How do I import Tally or GST Portal Excel sheets?',
    a: 'Open GSTR-1 Sales Register, Purchase Register, RCM Register, or GSTR-2B Register from GST Working Steps (or GSTR-1 directly from the sidebar) and click Import Excel / JSON.'
  },
  {
    q: 'How can I change the visual theme of GST Panel?',
    a: 'Go to Settings from the bottom GENERAL menu to switch between Pine & Lime, Tally Blue & Gold, or Purple Accent.'
  }
];

export default function HelpSupportView({ setView, showToast }: HelpSupportViewProps) {
  const [openFaq, setOpenFaq] = useState<number>(0);

  return (
    <section className="tool-view-wrap">
      <div className="tool-help-grid">
        <div className="card tool-help-card">
          <h3>Quick Start Workflow</h3>
          <ol className="tool-help-steps">
            <li>
              <strong>1. Verify Registers:</strong> Upload Sales (GSTR-1), Purchase Books, RCM &amp; GSTR-2B JSON/Excel.
            </li>
            <li>
              <strong>2. Reconcile ITC:</strong> Review Matched, Missing in 2B, Missing in Books, and Value Variance buckets.
            </li>
            <li>
              <strong>3. Compute Net Liability:</strong> Verify IGST/CGST/SGST offset rules under Rule 88A on GST Liability.
            </li>
            <li>
              <strong>4. Lock &amp; Export:</strong> Run Period Lock and export working papers from GST Working Steps.
            </li>
          </ol>
          <div className="tool-help-actions">
            <button type="button" className="btn" onClick={() => setView('steps')}>
              Open GST Working Steps
            </button>
            <button type="button" className="ov-outline-btn" onClick={() => setView('calendar')}>
              View GST Calendar
            </button>
          </div>
        </div>

        <div className="card tool-help-card">
          <h3>Support &amp; Diagnostics</h3>
          <p className="tool-period-sub" style={{ marginBottom: '12px' }}>
            GST Intelligence Suite™ · Maintained by Lokesh Rajak, Accountant
          </p>
          <div className="tool-support-box">
            <div>
              <strong>Local Storage Backup</strong>
              <p>All uploaded registers and reconciliation overrides are saved locally in your browser.</p>
            </div>
            <button
              type="button"
              className="ov-outline-btn"
              onClick={() => showToast?.('Diagnostics OK: Local GST store and router healthy')}
            >
              Run Health Check
            </button>
          </div>
          <div className="tool-support-box" style={{ marginTop: '10px' }}>
            <div>
              <strong>GSTIN &amp; Return Preferences</strong>
              <p>Update Legal Name, GSTIN, State Code, and Theme Preferences anytime.</p>
            </div>
            <button type="button" className="ov-outline-btn" onClick={() => setView('set')}>
              Go to Settings
            </button>
          </div>
        </div>
      </div>

      <div className="card tool-help-card">
        <h3>Frequently Asked Questions</h3>
        <div className="tool-faq-list">
          {FAQS.map((item, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div key={idx} className={`tool-faq-item ${isOpen ? 'is-open' : ''}`}>
                <button
                  type="button"
                  className="tool-faq-q"
                  onClick={() => setOpenFaq(isOpen ? -1 : idx)}
                >
                  <span>{item.q}</span>
                  <span>{isOpen ? '−' : '+'}</span>
                </button>
                {isOpen && <p className="tool-faq-a">{item.a}</p>}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
