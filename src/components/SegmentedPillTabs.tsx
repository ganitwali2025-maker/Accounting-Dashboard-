import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { PARTY_GROUPS, type PartyGroupId, type PartyGroupSummary } from '../utils/partyGroups.ts';
import { formatINR } from '../utils/invoiceMetrics.ts';

export interface SegmentedPillOption<T extends string> {
  id: T;
  label: string;
}

/** Smooth spring-sliding segmented pill control with animated thumb indicator. */
export function SegmentedPillTabs<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  size = 'sm',
}: {
  options: ReadonlyArray<SegmentedPillOption<T>>;
  value: T;
  onChange: (next: T) => void;
  ariaLabel: string;
  size?: 'xs' | 'sm';
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const btnRefs = useRef<Partial<Record<T, HTMLButtonElement | null>>>({});
  const [thumb, setThumb] = useState<{ left: number; width: number; ready: boolean }>({
    left: 0,
    width: 0,
    ready: false,
  });

  const measureThumb = useCallback(() => {
    const activeBtn = btnRefs.current[value];
    if (!activeBtn) return;
    setThumb({
      left: activeBtn.offsetLeft,
      width: activeBtn.offsetWidth,
      ready: true,
    });
  }, [value]);

  useLayoutEffect(() => {
    measureThumb();
    const track = trackRef.current;
    if (!track || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => measureThumb());
    ro.observe(track);
    return () => ro.disconnect();
  }, [measureThumb, options.length]);

  const padClass = size === 'xs' ? 'px-2.5 py-0.5 text-[10.5px]' : 'px-3 py-1 text-[11.5px]';

  return (
    <div
      ref={trackRef}
      role="group"
      aria-label={ariaLabel}
      className="relative inline-flex items-center rounded-[4px] bg-[var(--surf)] border border-[var(--bd)] p-1 select-none shrink-0"
    >
      {thumb.ready && (
        <span
          aria-hidden="true"
          style={{
            width: `${thumb.width}px`,
            transform: `translate3d(${thumb.left}px, 0, 0)`,
          }}
          className="pointer-events-none absolute top-1 bottom-1 left-0 rounded-[3px] bg-[var(--panel)] shadow-xs transition-[transform,width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
        />
      )}

      {options.map((opt) => {
        const active = value === opt.id;
        return (
          <button
            key={opt.id}
            ref={(el) => {
              btnRefs.current[opt.id] = el;
            }}
            type="button"
            onClick={() => onChange(opt.id)}
            aria-pressed={active}
            className={`relative z-10 ${padClass} rounded-[3px] transition-colors duration-200 cursor-pointer whitespace-nowrap ${
              active
                ? 'text-[var(--ink)] font-bold'
                : 'text-[var(--mut)] hover:text-[var(--ink)] font-medium'
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

/** Smooth horizontal Party Group pill rail with animated deep-accent sliding capsule. */
export function PartyGroupSlider({
  value,
  onChange,
  groupSummaries,
  metricKind = 'due',
}: {
  value: 'ALL' | PartyGroupId;
  onChange: (next: 'ALL' | PartyGroupId) => void;
  groupSummaries?: readonly PartyGroupSummary[];
  metricKind?: 'due' | 'received';
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const btnRefs = useRef<Partial<Record<'ALL' | PartyGroupId, HTMLButtonElement | null>>>({});
  const [thumb, setThumb] = useState<{ left: number; width: number; ready: boolean }>({
    left: 0,
    width: 0,
    ready: false,
  });

  const summaryMap = new Map<PartyGroupId, PartyGroupSummary>();
  if (groupSummaries) {
    for (const s of groupSummaries) {
      summaryMap.set(s.group.id, s);
    }
  }

  const measureThumb = useCallback(() => {
    const activeBtn = btnRefs.current[value];
    if (!activeBtn) return;
    setThumb({
      left: activeBtn.offsetLeft,
      width: activeBtn.offsetWidth,
      ready: true,
    });
  }, [value]);

  useLayoutEffect(() => {
    measureThumb();
    const track = trackRef.current;
    if (!track || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => measureThumb());
    ro.observe(track);
    return () => ro.disconnect();
  }, [measureThumb, groupSummaries]);

  const handleSelect = (next: 'ALL' | PartyGroupId) => {
    onChange(next);
    const btn = btnRefs.current[next];
    btn?.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' });
  };

  return (
    <div
      role="group"
      aria-label="Filter by party group"
      className="bg-[var(--panel)] border border-[var(--bd)] rounded-[4px] p-1 shadow-2xs overflow-x-auto sheet-scroll min-w-0 max-w-full"
    >
      <div ref={trackRef} className="relative inline-flex items-center gap-1 min-w-max">
        {thumb.ready && (
          <span
            aria-hidden="true"
            style={{
              width: `${thumb.width}px`,
              transform: `translate3d(${thumb.left}px, 0, 0)`,
            }}
            className="pointer-events-none absolute top-0 bottom-0 left-0 rounded-[3px] bg-[var(--accent)] shadow-xs transition-[transform,width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
          />
        )}

        <button
          ref={(el) => {
            btnRefs.current.ALL = el;
          }}
          type="button"
          onClick={() => handleSelect('ALL')}
          aria-pressed={value === 'ALL'}
          className={`relative z-10 px-3.5 py-1.5 rounded-[3px] text-[11.5px] font-bold transition-colors duration-200 cursor-pointer whitespace-nowrap ${
            value === 'ALL'
              ? 'text-[var(--accent-fg)]'
              : 'text-[var(--ink2)] hover:text-[var(--ink)]'
          }`}
        >
          All Groups ({PARTY_GROUPS.length})
        </button>

        {PARTY_GROUPS.map((grp) => {
          const active = value === grp.id;
          const summary = summaryMap.get(grp.id);
          const partyCount = summary?.parties.length ?? grp.defaultParties.length;
          const amountVal =
            metricKind === 'received'
              ? summary?.totalReceived ?? 0
              : summary?.totalPending30PlusDue ?? 0;

          return (
            <button
              key={grp.id}
              ref={(el) => {
                btnRefs.current[grp.id] = el;
              }}
              type="button"
              onClick={() => handleSelect(grp.id)}
              aria-pressed={active}
              className={`relative z-10 px-3 py-1.5 rounded-[3px] text-[11.5px] font-bold transition-colors duration-200 cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap ${
                active
                  ? 'text-[var(--accent-fg)]'
                  : 'text-[var(--ink2)] hover:text-[var(--ink)]'
              }`}
            >
              <span>{grp.code}</span>
              {summary && amountVal > 0 ? (
                <span
                  className={`px-1.5 py-0.5 rounded-[3px] text-[10px] font-num ${
                    active
                      ? 'bg-white/20 text-white'
                      : metricKind === 'received'
                        ? 'bg-[var(--pastel-sage-bg)] text-[var(--pastel-sage-fg)]'
                        : 'bg-[#ffe4e6] text-[#be123c]'
                  }`}
                >
                  {formatINR(amountVal)}
                </span>
              ) : (
                <span
                  className={`text-[10px] font-num font-semibold ${
                    active ? 'text-white/80' : 'text-[var(--mut)]'
                  }`}
                >
                  · {partyCount}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
