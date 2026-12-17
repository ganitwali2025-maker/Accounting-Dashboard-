import { formatINR } from '../utils/invoiceMetrics.ts';

interface PaymentCollectionCardProps {
  mode: 'monthly' | 'yearly';
  onModeChange: (mode: 'monthly' | 'yearly') => void;
  periodLabel: string;
  received: number;
  due: number;
  percentage: number;
  invoiceCount: number;
}

const SEGMENTS = 18;

function interpolateHex(t: number): string {
  // Smooth interpolation from #f2c744 (242,199,68) to #e85a6b (232,90,107)
  const r = Math.round(242 + (232 - 242) * t);
  const g = Math.round(199 + (90 - 199) * t);
  const b = Math.round(68 + (107 - 68) * t);
  return `rgb(${r}, ${g}, ${b})`;
}

export function PaymentCollectionCard({
  mode,
  onModeChange,
  periodLabel,
  received,
  due,
  percentage,
  invoiceCount,
}: PaymentCollectionCardProps) {
  const clampedPct = Math.max(0, Math.min(100, percentage));
  const filledSegments = Math.round((clampedPct / 100) * SEGMENTS);

  const cx = 110;
  const cy = 104;
  const radius = 78;
  const startAngleDeg = -188;
  const totalSweepDeg = 196;
  const stepDeg = totalSweepDeg / (SEGMENTS - 1);

  return (
    <section
      aria-label="Payment Collection"
      className="bg-[var(--panel)] border border-[var(--bd)] rounded-2xl p-4 flex flex-col min-w-0 min-h-0"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
        <div>
          <h3 className="text-[15px] font-bold tracking-tight text-[var(--ink)]">
            Payment Collection
          </h3>
          <p className="text-[11px] text-[var(--mut)] mt-0.5">
            {periodLabel} · {invoiceCount} invoices
          </p>
        </div>

        <div
          role="group"
          aria-label="Payment collection period"
          className="inline-flex bg-[var(--in)] p-0.5 rounded-lg border border-[var(--bd)] text-[11px] font-semibold"
        >
          <button
            type="button"
            onClick={() => onModeChange('monthly')}
            aria-pressed={mode === 'monthly'}
            className={`px-2.5 py-1 rounded-md transition-colors ${
              mode === 'monthly'
                ? 'bg-[var(--navy)] text-white shadow-xs'
                : 'text-[var(--mut)] hover:text-[var(--ink)]'
            }`}
          >
            Monthly
          </button>
          <button
            type="button"
            onClick={() => onModeChange('yearly')}
            aria-pressed={mode === 'yearly'}
            className={`px-2.5 py-1 rounded-md transition-colors ${
              mode === 'yearly'
                ? 'bg-[var(--navy)] text-white shadow-xs'
                : 'text-[var(--mut)] hover:text-[var(--ink)]'
            }`}
          >
            Yearly
          </button>
        </div>
      </div>

      {/* Radial 18-segment gauge */}
      <div className="flex-1 flex flex-col items-center justify-center min-h-[164px]">
        <svg
          viewBox="0 0 220 132"
          className="w-full max-w-[235px] overflow-visible"
          role="img"
          aria-label={`Payment collection rate ${clampedPct.toFixed(1)} percent: ${formatINR(received)} collected of ${formatINR(due)} due`}
        >
          {Array.from({ length: SEGMENTS }).map((_, i) => {
            const angleDeg = startAngleDeg + i * stepDeg;
            const angleRad = (angleDeg * Math.PI) / 180;
            const x = cx + radius * Math.cos(angleRad);
            const y = cy + radius * Math.sin(angleRad);
            const isFilled = i < filledSegments;
            const fill = isFilled ? interpolateHex(i / (SEGMENTS - 1)) : 'var(--g1)';

            return (
              <rect
                key={i}
                x={x - 9}
                y={y - 3.5}
                width="18"
                height="7"
                rx="3.5"
                fill={fill}
                transform={`rotate(${angleDeg}, ${x}, ${y})`}
                className="transition-colors duration-300"
              />
            );
          })}

          <text
            x={cx}
            y={cy - 10}
            textAnchor="middle"
            className="fill-[var(--ink)] font-num font-bold"
            style={{ fontSize: '28px' }}
          >
            {clampedPct.toFixed(1)}%
          </text>
          <text
            x={cx}
            y={cy + 12}
            textAnchor="middle"
            className="fill-[var(--mut)] font-medium"
            style={{ fontSize: '11px' }}
          >
            Collected
          </text>
        </svg>

        <div className="mt-1 flex items-center justify-center gap-2 text-[11.5px] text-[var(--ink2)] font-num text-center">
          <span className="font-semibold text-[var(--ink)]">{formatINR(received)}</span>
          <span className="text-[var(--mut)] font-sans">of</span>
          <span className="font-semibold text-[var(--ink)]">{formatINR(due)}</span>
        </div>
      </div>
    </section>
  );
}
