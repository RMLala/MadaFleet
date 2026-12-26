import React, { useState } from 'react';
import { ChevronRight, Info } from 'lucide-react';

interface KpiCardProps {
  label: string;
  value: string;
  subtext?: React.ReactNode;
  formula?: string;
  valueTone?: 'default' | 'primary' | 'danger' | 'warning';
  onClick?: () => void;
  compact?: boolean;
}

export const KpiCard: React.FC<KpiCardProps> = ({
  label,
  value,
  subtext,
  formula,
  valueTone = 'default',
  onClick,
  compact = false,
}) => {
  const [openTip, setOpenTip] = useState(false);

  const toneClass =
    valueTone === 'primary'
      ? 'text-[#0D6E5E]'
      : valueTone === 'danger'
      ? 'text-red-700'
      : valueTone === 'warning'
      ? 'text-amber-700'
      : 'text-slate-900';

  const interactiveClass = onClick
    ? 'hover:border-[#0D6E5E] cursor-pointer group'
    : '';

  return (
    <div
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onClick={onClick}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onClick();
              }
            }
          : undefined
      }
      className={`relative flex flex-col justify-between h-full ${
        compact ? 'min-h-[104px] p-4' : 'min-h-[118px] p-4 sm:p-5'
      } text-left bg-white border border-slate-200 rounded-xl transition-colors ${interactiveClass}`}
    >
      {/* Top row: single-line label + formula tooltip + optional chevron */}
      <div className="flex items-center justify-between gap-2 min-w-0">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="text-xs font-medium text-slate-500 truncate">{label}</span>
          {formula && (
            <span
              className="relative shrink-0"
              onMouseEnter={() => setOpenTip(true)}
              onMouseLeave={() => setOpenTip(false)}
              onClick={(e) => {
                e.stopPropagation();
                setOpenTip((v) => !v);
              }}
            >
              <button
                type="button"
                aria-label={`Formule : ${label}`}
                className="inline-flex items-center justify-center w-4 h-4 rounded-full text-slate-400 hover:text-[#0D6E5E] hover:bg-slate-100 cursor-pointer"
              >
                <Info className="w-3.5 h-3.5" />
              </button>
              {openTip && (
                <div
                  role="tooltip"
                  className="absolute left-0 sm:left-1/2 sm:-translate-x-1/2 top-6 z-40 w-60 max-w-[75vw] rounded-lg bg-slate-900 text-white px-3 py-2 text-[11px] leading-relaxed shadow-lg pointer-events-none"
                >
                  <div className="font-semibold text-emerald-300 mb-0.5">Formule</div>
                  <div>{formula}</div>
                </div>
              )}
            </span>
          )}
        </div>
        {onClick && (
          <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-[#0D6E5E] shrink-0" />
        )}
      </div>

      {/* Middle row: guaranteed single-line aligned figure */}
      <div
        className={`mt-2 min-w-0 ${
          value.length >= 14
            ? compact
              ? 'text-sm sm:text-[15px]'
              : 'text-[15px] sm:text-base xl:text-[17px]'
            : value.length >= 11
            ? compact
              ? 'text-[15px] sm:text-base'
              : 'text-base sm:text-[17px] xl:text-[19px]'
            : compact
            ? 'text-base sm:text-lg'
            : 'text-lg sm:text-xl xl:text-[21px]'
        } font-bold tabular-nums tracking-tight whitespace-nowrap truncate ${toneClass}`}
        title={value}
      >
        {value}
      </div>

      {/* Bottom row: consistent baseline */}
      <div className="mt-1.5 text-[11px] sm:text-xs text-slate-500 whitespace-nowrap truncate min-h-[16px]">
        {subtext || '\u00A0'}
      </div>
    </div>
  );
};
