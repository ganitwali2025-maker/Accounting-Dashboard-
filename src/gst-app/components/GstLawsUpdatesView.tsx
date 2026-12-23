import { useMemo, useState } from 'react';
import { ViewType } from '../types/gst';

interface GstLawsUpdatesViewProps {
  setView: (v: ViewType) => void;
}

interface LawRuleItem {
  id: string;
  section: string;
  title: string;
  category: 'ITC Rules' | 'Offset & Liability' | 'RCM & Filing' | 'Compliance Updates';
  summary: string;
  impact: string;
  actionLabel: string;
  targetView: ViewType;
}

const LAWS_DATA: LawRuleItem[] = [
  {
    id: 'rule-36-4',
    section: 'Sec 16(2)(aa) · Rule 36(4)',
    title: 'Mandatory GSTR-2B Matching for ITC Claim',
    category: 'ITC Rules',
    summary: 'ITC is restricted strictly to invoices reflected in GSTR-2B uploaded by suppliers in GSTR-1/IFF.',
    impact: 'Bills missing in GSTR-2B must be deferred under Not-Claimed ITC until supplier files.',
    actionLabel: 'Check ITC vs GSTR-2B',
    targetView: 'itc'
  },
  {
    id: 'sec-16-4',
    section: 'Sec 16(4)',
    title: 'Time Limit for Availing Input Tax Credit',
    category: 'ITC Rules',
    summary: 'ITC for any invoice or debit note of a FY cannot be claimed after 30th November of the next FY (or Annual Return filing date, whichever is earlier).',
    impact: 'Track FY closing invoices closely before Nov GSTR-3B filing.',
    actionLabel: 'Check Working Steps',
    targetView: 'steps'
  },
  {
    id: 'sec-17-5',
    section: 'Sec 17(5)',
    title: 'Blocked Credits (Ineligible ITC)',
    category: 'ITC Rules',
    summary: 'Motor vehicles (subject to exceptions), food & beverages, health insurance, club membership, and personal consumption are ineligible.',
    impact: 'Segregate ineligible credits so GSTR-3B Table 4(B) remains compliant.',
    actionLabel: 'View Not Claimed ITC',
    targetView: 'not-claim-itc'
  },
  {
    id: 'rule-88a',
    section: 'Sec 49(5) · Rule 88A',
    title: 'Order of ITC Utilization (IGST First Rule)',
    category: 'Offset & Liability',
    summary: 'IGST credit must be exhausted completely first against IGST, then CGST/SGST in any order, before using CGST or SGST credit.',
    impact: 'CGST credit cannot pay SGST liability, and SGST credit cannot pay CGST liability.',
    actionLabel: 'View GST Liability',
    targetView: 'liab'
  },
  {
    id: 'ims-update',
    section: 'IMS · Invoice Management System',
    title: 'Accept / Reject / Pending Supplier Invoices',
    category: 'Compliance Updates',
    summary: 'Taxpayers can mark supplier invoices on the GST Portal IMS as Accepted, Rejected, or Pending before GSTR-2B generation on the 14th.',
    impact: 'Keeps GSTR-2B accurate and prevents wrongful ITC reversals.',
    actionLabel: 'Open GSTR-2B Register',
    targetView: 'g2b'
  },
  {
    id: 'rcm-9-3',
    section: 'Sec 9(3) & Sec 9(4)',
    title: 'Reverse Charge Mechanism (RCM) Cash Liability',
    category: 'RCM & Filing',
    summary: 'RCM tax on notified supplies (GTA, advocate services, director sitting fees, rent of commercial property by unregistered person) must be paid in cash.',
    impact: 'ITC of RCM paid can be claimed in the same month after cash payment via GSTR-3B.',
    actionLabel: 'Open RCM Register',
    targetView: 'rcm'
  }
];

export default function GstLawsUpdatesView({ setView }: GstLawsUpdatesViewProps) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<'All' | LawRuleItem['category']>('All');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return LAWS_DATA.filter((item) => {
      if (category !== 'All' && item.category !== category) return false;
      if (!q) return true;
      return (
        item.section.toLowerCase().includes(q) ||
        item.title.toLowerCase().includes(q) ||
        item.summary.toLowerCase().includes(q)
      );
    });
  }, [query, category]);

  return (
    <section className="tool-view-wrap">
      <div className="tool-filter-bar card">
        <div className="itc-search-box" style={{ minWidth: '250px', flex: 1 }}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="11" cy="11" r="8" />
            <path d="m21 21-4.3-4.3" />
          </svg>
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search section (16(2), 17(5), Rule 88A, IMS)..."
          />
        </div>
        <div className="liab-pill-filters">
          {(['All', 'ITC Rules', 'Offset & Liability', 'RCM & Filing', 'Compliance Updates'] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              className={category === cat ? 'is-active' : ''}
              onClick={() => setCategory(cat)}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      <div className="tool-laws-grid">
        {filtered.map((law) => (
          <div key={law.id} className="card tool-law-card">
            <div className="tool-law-top">
              <span className="tool-section-chip">{law.section}</span>
              <span className="tool-cat-tag">{law.category}</span>
            </div>
            <h3>{law.title}</h3>
            <p className="tool-law-summary">{law.summary}</p>
            <div className="tool-law-impact">
              <strong>Practical Impact:</strong> {law.impact}
            </div>
            <div className="tool-deadline-foot">
              <button type="button" className="itc-details-link" onClick={() => setView(law.targetView)}>
                {law.actionLabel} ↗
              </button>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
