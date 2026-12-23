import type { ReactNode } from 'react';

export type PoKpiTone = 'sage' | 'blue' | 'honey' | 'rose';
export type PoKpiValueTone = 'ink' | 'sage' | 'blue' | 'honey' | 'rose';

const HEADER_TONE_CLASSES: Record<PoKpiTone, string> = {
  sage: 'is-sage bg-[var(--po-pastel-sage-bg,var(--pastel-sage-bg))] text-[var(--po-pastel-sage-fg,var(--pastel-sage-fg))]',
  blue: 'is-blue bg-[var(--po-pastel-blue-bg,var(--pastel-blue-bg))] text-[var(--po-pastel-blue-fg,var(--pastel-blue-fg))]',
  honey: 'is-honey bg-[var(--po-pastel-honey-bg,var(--pastel-honey-bg))] text-[var(--po-pastel-honey-fg,var(--pastel-honey-fg))]',
  rose: 'is-rose bg-[var(--po-pastel-rose-bg,var(--pastel-rose-bg))] text-[var(--po-pastel-rose-fg,var(--pastel-rose-fg))]',
};

const VALUE_TONE_CLASSES: Record<PoKpiValueTone, string> = {
  ink: 'is-ink text-[var(--po-ink,var(--ink))]',
  sage: 'is-sage text-[var(--po-pastel-sage-fg,var(--pastel-sage-fg))]',
  blue: 'is-blue text-[var(--po-pastel-blue-fg,var(--pastel-blue-fg))]',
  honey: 'is-honey text-[var(--po-pastel-honey-fg,var(--pastel-honey-fg))]',
  rose: 'is-rose text-[var(--po-pastel-rose-fg,var(--pastel-rose-fg))]',
};

export interface PoKpiCardProps {
  title: ReactNode;
  value: ReactNode;
  sub?: ReactNode;
  tone: PoKpiTone;
  valueTone?: PoKpiValueTone;
  titleTooltip?: string;
  onClick?: () => void;
  className?: string;
}

/**
 * Shared PO-Register KPI/Total card matching PoEntryView's exact pastel header strip,
 * typography, borders, radius, padding, height, and gap across PayTrack & GST.
 */
export function PoKpiCard({
  title,
  value,
  sub,
  tone,
  valueTone = 'ink',
  titleTooltip,
  onClick,
  className = '',
}: PoKpiCardProps) {
  const baseClass =
    `po-kpi-card bg-[var(--po-panel,var(--panel))] border border-[var(--bd)] rounded-[4px] overflow-hidden shadow-xs flex flex-col text-left ${
      onClick ? 'cursor-pointer hover:border-[var(--accent-border)] transition-colors' : ''
    } ${className}`.trim();

  const inner = (
    <>
      <div
        className={`po-kpi-head px-4 py-1.5 text-[10.5px] font-bold uppercase tracking-wider border-b border-[var(--bd)]/70 whitespace-nowrap truncate ${HEADER_TONE_CLASSES[tone]}`}
      >
        {title}
      </div>
      <div className="po-kpi-body p-4 pt-3">
        <div
          className={`po-kpi-val text-[22px] font-semibold font-num leading-snug ${VALUE_TONE_CLASSES[valueTone]}`}
        >
          {value}
        </div>
        {sub != null && sub !== '' && (
          <div className="po-kpi-sub text-[10.5px] text-[var(--mut)] mt-0.5">{sub}</div>
        )}
      </div>
    </>
  );

  if (onClick) {
    return (
      <button type="button" onClick={onClick} title={titleTooltip} className={baseClass}>
        {inner}
      </button>
    );
  }

  return (
    <div title={titleTooltip} className={baseClass}>
      {inner}
    </div>
  );
}
