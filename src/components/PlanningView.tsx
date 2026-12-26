import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  ChevronLeft,
  ChevronRight,
  LayoutGrid,
  List,
  Search,
  Wrench,
  X,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { formatAr, formatDateFR, RESERVATION_STATUS_LABELS, todayISO } from '../lib/format';
import type { AppRoute, MaintenanceRecord, Reservation } from '../types';

interface Props {
  onNavigate: (route: AppRoute) => void;
}

type SelectedCell = {
  vehicleLabel: string;
  plate: string;
  dateIso: string;
  reservations: Reservation[];
  maintenance: MaintenanceRecord[];
  isConflict: boolean;
};

const WEEKDAY_INITIALS = ['D', 'L', 'M', 'M', 'J', 'V', 'S'];

export const PlanningView: React.FC<Props> = ({ onNavigate }) => {
  const { vehicles, reservations, maintenance, clients } = useApp();
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<'gantt' | 'agenda'>('gantt');
  const [selectedCell, setSelectedCell] = useState<SelectedCell | null>(null);
  const [cursor, setCursor] = useState(() => {
    const d = new Date();
    return { year: d.getFullYear(), month: d.getMonth() };
  });

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const todayColRef = useRef<HTMLTableCellElement | null>(null);

  const daysInMonth = new Date(cursor.year, cursor.month + 1, 0).getDate();
  const days = useMemo(() => Array.from({ length: daysInMonth }, (_, i) => i + 1), [daysInMonth]);
  const monthPrefix = `${cursor.year}-${String(cursor.month + 1).padStart(2, '0')}`;
  const monthStart = `${monthPrefix}-01`;
  const monthEnd = `${monthPrefix}-${String(daysInMonth).padStart(2, '0')}`;
  const monthLabel = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' }).format(
    new Date(cursor.year, cursor.month, 1)
  );
  const today = todayISO();
  const isCurrentMonth = today.startsWith(monthPrefix);

  const shiftMonth = (delta: number) => {
    const d = new Date(cursor.year, cursor.month + delta, 1);
    setCursor({ year: d.getFullYear(), month: d.getMonth() });
    setSelectedCell(null);
  };

  const goToday = () => {
    const d = new Date();
    setCursor({ year: d.getFullYear(), month: d.getMonth() });
    setSelectedCell(null);
    requestAnimationFrame(() => {
      if (scrollContainerRef.current && todayColRef.current) {
        const container = scrollContainerRef.current;
        const target = todayColRef.current;
        const stickyWidth = window.innerWidth < 640 ? 120 : 170;
        container.scrollTo({
          left: Math.max(0, target.offsetLeft - stickyWidth - 48),
          behavior: 'smooth',
        });
      }
    });
  };

  // Auto-scroll horizontal Gantt matrix to today's column on mobile/initial display
  useEffect(() => {
    if (viewMode !== 'gantt' || !isCurrentMonth) return;
    const timer = window.setTimeout(() => {
      if (scrollContainerRef.current && todayColRef.current) {
        const container = scrollContainerRef.current;
        const target = todayColRef.current;
        const stickyWidth = window.innerWidth < 640 ? 120 : 170;
        container.scrollLeft = Math.max(0, target.offsetLeft - stickyWidth - 48);
      }
    }, 60);
    return () => window.clearTimeout(timer);
  }, [viewMode, isCurrentMonth, monthPrefix]);

  const dayIso = (day: number) => `${monthPrefix}-${String(day).padStart(2, '0')}`;

  const activeVehicles = useMemo(() => {
    const q = search.toLowerCase().trim();
    return vehicles
      .filter((v) => !v.archived)
      .filter((v) => (!q ? true : `${v.brand} ${v.model} ${v.plate}`.toLowerCase().includes(q)));
  }, [vehicles, search]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Planning & Calendrier</h1>
          <p className="text-sm text-slate-500 mt-1">
            Calendrier Gantt mensuel par véhicule (glissez horizontalement sur mobile) et vue agenda.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => shiftMonth(-1)}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-slate-200 bg-white hover:bg-slate-50 cursor-pointer"
            aria-label="Mois précédent"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="min-w-[132px] text-center text-sm font-semibold text-slate-900 capitalize">
            {monthLabel}
          </span>
          <button
            type="button"
            onClick={() => shiftMonth(1)}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-slate-200 bg-white hover:bg-slate-50 cursor-pointer"
            aria-label="Mois suivant"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={goToday}
            className="min-h-[40px] px-3 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
          >
            Aujourd’hui
          </button>
        </div>
      </div>

      {/* Search + View Toggle + Legend */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative w-full sm:max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filtrer véhicule ou plaque..."
              className="w-full min-h-[40px] pl-9 pr-3 rounded-lg border border-slate-200 bg-white text-sm"
            />
          </div>

          <div className="inline-flex p-1 rounded-xl bg-slate-100 border border-slate-200 self-start sm:self-auto">
            <button
              type="button"
              onClick={() => setViewMode('gantt')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                viewMode === 'gantt'
                  ? 'bg-white text-[#0D6E5E] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>Calendrier Gantt</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('agenda')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                viewMode === 'agenda'
                  ? 'bg-white text-[#0D6E5E] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              <span>Agenda</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded bg-[#0D6E5E]" /> En cours
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded bg-slate-700" /> Confirmée
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded bg-slate-300" /> Terminée
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded bg-amber-500" /> Maintenance
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded bg-red-600" /> Conflit
          </span>
        </div>
      </div>

      {/* GANTT MATRIX (visible on ALL screens including mobile Android!) */}
      {viewMode === 'gantt' && (
        <div className="space-y-3">
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div ref={scrollContainerRef} className="overflow-x-auto">
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50">
                    <th className="sticky left-0 z-20 bg-slate-50 text-left px-2.5 sm:px-3 py-2 font-semibold text-slate-700 min-w-[120px] max-w-[140px] sm:min-w-[170px] sm:max-w-none border-r border-slate-200">
                      Véhicule
                    </th>
                    {days.map((d) => {
                      const iso = dayIso(d);
                      const isToday = iso === today;
                      const dow = new Date(cursor.year, cursor.month, d).getDay();
                      const isWeekend = dow === 0 || dow === 6;
                      return (
                        <th
                          key={d}
                          ref={isToday ? todayColRef : undefined}
                          className={`min-w-[28px] sm:min-w-[32px] px-0.5 py-1.5 text-center tabular-nums border-l border-slate-100 ${
                            isToday
                              ? 'bg-[#0D6E5E] text-white'
                              : isWeekend
                              ? 'bg-slate-100/80 text-slate-500'
                              : 'text-slate-600'
                          }`}
                        >
                          <div className="text-[9px] font-normal opacity-80 leading-none">
                            {WEEKDAY_INITIALS[dow]}
                          </div>
                          <div className="font-mono text-[11px] font-semibold mt-0.5 leading-none">
                            {d}
                          </div>
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {activeVehicles.length === 0 ? (
                    <tr>
                      <td colSpan={days.length + 1} className="py-10 text-center text-sm text-slate-500">
                        Aucun véhicule ne correspond à votre filtre.
                      </td>
                    </tr>
                  ) : (
                    activeVehicles.map((v) => (
                      <tr key={v.id} className="hover:bg-slate-50/50">
                        <td className="sticky left-0 z-10 bg-white px-2.5 sm:px-3 py-2 border-r border-slate-200 min-w-[120px] max-w-[140px] sm:min-w-[170px] sm:max-w-none">
                          <div className="font-medium text-slate-900 truncate text-[11px] sm:text-xs">
                            {v.brand} {v.model}
                          </div>
                          <div className="font-mono text-[10px] sm:text-[11px] text-slate-500 truncate">
                            {v.plate}
                          </div>
                        </td>
                        {days.map((d) => {
                          const iso = dayIso(d);
                          const isToday = iso === today;
                          const dow = new Date(cursor.year, cursor.month, d).getDay();
                          const isWeekend = dow === 0 || dow === 6;

                          const matchingRes = reservations.filter(
                            (r) =>
                              !r.archived &&
                              r.status !== 'annulee' &&
                              r.vehicleId === v.id &&
                              r.startDate <= iso &&
                              r.endDate >= iso
                          );
                          const matchingMnt = maintenance.filter(
                            (m) =>
                              m.blockVehicle &&
                              m.status !== 'terminee' &&
                              m.vehicleId === v.id &&
                              m.startDate <= iso &&
                              m.endDate >= iso
                          );

                          const isConflict =
                            matchingRes.length > 1 || (matchingRes.length > 0 && matchingMnt.length > 0);
                          let cellBg = '';
                          let title = `${v.plate} — ${formatDateFR(iso)} : Disponible`;

                          if (isConflict) {
                            cellBg = 'bg-red-600 text-white';
                            title = `CONFLIT le ${formatDateFR(iso)} (${matchingRes.map((x) => x.code).join(' / ')})`;
                          } else if (matchingMnt.length > 0) {
                            cellBg = 'bg-amber-500 text-white';
                            title = `Maintenance : ${matchingMnt[0].title}`;
                          } else if (matchingRes.length > 0) {
                            const r = matchingRes[0];
                            const c = clients.find((x) => x.id === r.clientId);
                            cellBg =
                              r.status === 'en_cours'
                                ? 'bg-[#0D6E5E] text-white'
                                : r.status === 'terminee'
                                ? 'bg-slate-300 text-slate-700'
                                : 'bg-slate-700 text-white';
                            title = `${r.code} — ${c?.fullName || 'Client'} (${formatDateFR(r.startDate)} → ${formatDateFR(r.endDate)})`;
                          }

                          const isSelected =
                            selectedCell?.plate === v.plate && selectedCell?.dateIso === iso;

                          return (
                            <td
                              key={d}
                              title={title}
                              onClick={() => {
                                if (matchingRes.length > 0 || matchingMnt.length > 0) {
                                  setSelectedCell({
                                    vehicleLabel: `${v.brand} ${v.model}`,
                                    plate: v.plate,
                                    dateIso: iso,
                                    reservations: matchingRes,
                                    maintenance: matchingMnt,
                                    isConflict,
                                  });
                                } else {
                                  setSelectedCell(null);
                                }
                              }}
                              className={`p-0.5 border-l border-slate-100 h-11 ${
                                isToday
                                  ? 'bg-[#0D6E5E]/8'
                                  : isWeekend
                                  ? 'bg-slate-50/70'
                                  : ''
                              } ${
                                matchingRes.length > 0 || matchingMnt.length > 0
                                  ? 'cursor-pointer'
                                  : ''
                              }`}
                            >
                              {cellBg ? (
                                <div
                                  className={`w-full h-7 rounded flex items-center justify-center text-[9px] font-bold ${cellBg} ${
                                    isSelected ? 'ring-2 ring-offset-1 ring-slate-900' : ''
                                  }`}
                                >
                                  {isConflict ? '!' : matchingMnt.length > 0 ? 'M' : ''}
                                </div>
                              ) : null}
                            </td>
                          );
                        })}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <div className="px-3 py-2 border-t border-slate-100 bg-slate-50/60 flex items-center justify-between gap-2 text-[11px] text-slate-500">
              <span>Touchez une barre colorée pour voir le détail.</span>
              <span className="sm:hidden font-medium text-slate-600">← Glisser →</span>
            </div>
          </div>

          {/* Touch-friendly selected event detail panel */}
          {selectedCell && (
            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3 shadow-xs">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold text-slate-900">
                    {selectedCell.vehicleLabel}{' '}
                    <span className="font-mono text-xs text-slate-500 font-normal">
                      · {selectedCell.plate}
                    </span>
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    Le {formatDateFR(selectedCell.dateIso)}
                    {selectedCell.isConflict ? ' — Conflit détecté' : ''}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedCell(null)}
                  className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                  aria-label="Fermer le détail"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-2">
                {selectedCell.reservations.map((r) => {
                  const c = clients.find((x) => x.id === r.clientId);
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => onNavigate('reservations')}
                      className={`w-full text-left rounded-lg border px-3 py-2.5 flex items-center justify-between gap-3 cursor-pointer ${
                        selectedCell.isConflict
                          ? 'bg-red-50 border-red-200 text-red-900'
                          : 'bg-[#F2F8F6] border-[#CFE5DF] text-slate-900'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold truncate">
                          {r.code} · {c?.fullName || 'Client'}
                        </div>
                        <div className="text-[11px] text-slate-600 mt-0.5 tabular-nums">
                          {formatDateFR(r.startDate)} → {formatDateFR(r.endDate)} ·{' '}
                          {RESERVATION_STATUS_LABELS[r.status]}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-xs font-semibold tabular-nums whitespace-nowrap">
                          {formatAr(r.totalAmount)}
                        </span>
                        <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                      </div>
                    </button>
                  );
                })}

                {selectedCell.maintenance.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onNavigate('maintenance')}
                    className="w-full text-left rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 flex items-center justify-between gap-3 cursor-pointer"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Wrench className="w-4 h-4 text-amber-700 shrink-0" />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-amber-900 truncate">{m.title}</div>
                        <div className="text-[11px] text-amber-800 tabular-nums">
                          {formatDateFR(m.startDate)} → {formatDateFR(m.endDate)} · Immobilisé
                        </div>
                      </div>
                    </div>
                    <ArrowRight className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* AGENDA LIST VIEW (optional toggle) */}
      {viewMode === 'agenda' && (
        <div className="space-y-3">
          {activeVehicles.map((v) => {
            const monthRes = reservations
              .filter(
                (r) =>
                  !r.archived &&
                  r.status !== 'annulee' &&
                  r.vehicleId === v.id &&
                  r.startDate <= monthEnd &&
                  r.endDate >= monthStart
              )
              .sort((a, b) => a.startDate.localeCompare(b.startDate));
            const monthMnt = maintenance
              .filter(
                (m) =>
                  m.blockVehicle &&
                  m.status !== 'terminee' &&
                  m.vehicleId === v.id &&
                  m.startDate <= monthEnd &&
                  m.endDate >= monthStart
              )
              .sort((a, b) => a.startDate.localeCompare(b.startDate));

            const hasConflict = monthRes.some((a, idx) =>
              monthRes.some((b, jdx) => jdx > idx && a.startDate <= b.endDate && a.endDate >= b.startDate)
            );

            return (
              <div key={v.id} className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-semibold text-sm text-slate-900">
                      {v.brand} {v.model}
                    </div>
                    <div className="text-xs font-mono text-slate-500">{v.plate}</div>
                  </div>
                  <span
                    className={`text-xs font-medium ${
                      hasConflict
                        ? 'text-red-700'
                        : monthRes.length > 0
                        ? 'text-[#0D6E5E]'
                        : monthMnt.length > 0
                        ? 'text-amber-700'
                        : 'text-slate-400'
                    }`}
                  >
                    {hasConflict
                      ? 'Conflit'
                      : monthRes.length + monthMnt.length === 0
                      ? 'Libre ce mois'
                      : `${monthRes.length} résa${monthRes.length > 1 ? 's' : ''}`}
                  </span>
                </div>

                {monthRes.length === 0 && monthMnt.length === 0 ? (
                  <div className="text-xs text-slate-400 py-1">Aucun blocage sur {monthLabel}.</div>
                ) : (
                  <div className="space-y-2">
                    {monthRes.map((r) => {
                      const c = clients.find((x) => x.id === r.clientId);
                      const isOverlapping = monthRes.some(
                        (other) => other.id !== r.id && r.startDate <= other.endDate && r.endDate >= other.startDate
                      );
                      return (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() => onNavigate('reservations')}
                          className={`w-full text-left rounded-lg border px-3 py-2.5 flex items-center justify-between gap-2 cursor-pointer ${
                            isOverlapping
                              ? 'bg-red-50 border-red-200 text-red-900'
                              : r.status === 'en_cours'
                              ? 'bg-[#F2F8F6] border-[#CFE5DF] text-slate-900'
                              : 'bg-slate-50 border-slate-200 text-slate-900'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 text-xs font-semibold truncate">
                              <Calendar className="w-3.5 h-3.5 shrink-0 text-[#0D6E5E]" />
                              <span className="truncate">{c?.fullName || 'Client'} · {r.code}</span>
                            </div>
                            <div className="text-[11px] text-slate-600 mt-0.5 tabular-nums">
                              {formatDateFR(r.startDate)} → {formatDateFR(r.endDate)} · {RESERVATION_STATUS_LABELS[r.status]}
                            </div>
                          </div>
                          <div className="text-xs font-semibold tabular-nums whitespace-nowrap">
                            {formatAr(r.totalAmount)}
                          </div>
                        </button>
                      );
                    })}

                    {monthMnt.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => onNavigate('maintenance')}
                        className="w-full text-left rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 flex items-center gap-2 cursor-pointer"
                      >
                        <Wrench className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-amber-900 truncate">{m.title}</div>
                          <div className="text-[11px] text-amber-800 tabular-nums">
                            {formatDateFR(m.startDate)} → {formatDateFR(m.endDate)} · Immobilisé
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
