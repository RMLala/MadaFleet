import React, { useMemo, useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight, Search, Wrench } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { formatAr, formatDateFR, RESERVATION_STATUS_LABELS, todayISO } from '../lib/format';
import type { AppRoute } from '../types';

interface Props {
  onNavigate: (route: AppRoute) => void;
}

export const PlanningView: React.FC<Props> = ({ onNavigate }) => {
  const { vehicles, reservations, maintenance, clients } = useApp();
  const [search, setSearch] = useState('');
  const [cursor, setCursor] = useState(() => {
    const d = new Date();
    return { year: d.getFullYear(), month: d.getMonth() };
  });

  const daysInMonth = new Date(cursor.year, cursor.month + 1, 0).getDate();
  const days = useMemo(() => Array.from({ length: daysInMonth }, (_, i) => i + 1), [daysInMonth]);
  const monthPrefix = `${cursor.year}-${String(cursor.month + 1).padStart(2, '0')}`;
  const monthStart = `${monthPrefix}-01`;
  const monthEnd = `${monthPrefix}-${String(daysInMonth).padStart(2, '0')}`;
  const monthLabel = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' }).format(
    new Date(cursor.year, cursor.month, 1)
  );
  const today = todayISO();

  const shiftMonth = (delta: number) => {
    const d = new Date(cursor.year, cursor.month + delta, 1);
    setCursor({ year: d.getFullYear(), month: d.getMonth() });
  };

  const dayIso = (day: number) => `${monthPrefix}-${String(day).padStart(2, '0')}`;

  const activeVehicles = useMemo(() => {
    const q = search.toLowerCase().trim();
    return vehicles
      .filter((v) => !v.archived)
      .filter((v) => (!q ? true : `${v.brand} ${v.model} ${v.plate}`.toLowerCase().includes(q)));
  }, [vehicles, search]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Planning & Calendrier</h1>
          <p className="text-sm text-slate-500 mt-1">
            Agenda adaptatif mobile et matrice mensuelle d’occupation avec détection des conflits.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => shiftMonth(-1)}
            className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-lg border border-slate-200 bg-white hover:bg-slate-50 cursor-pointer"
            aria-label="Mois précédent"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="min-w-[140px] text-center text-sm font-semibold text-slate-900 capitalize">
            {monthLabel}
          </span>
          <button
            type="button"
            onClick={() => shiftMonth(1)}
            className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-lg border border-slate-200 bg-white hover:bg-slate-50 cursor-pointer"
            aria-label="Mois suivant"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Search + Legend */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative w-full md:max-w-xs">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filtrer véhicule ou plaque..."
            className="w-full min-h-[42px] pl-9 pr-3 rounded-lg border border-slate-200 bg-white text-sm"
          />
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded bg-[#0D6E5E]" /> En cours
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded bg-slate-700" /> Confirmée
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded bg-amber-500" /> Maintenance
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded bg-red-600" /> Conflit
          </span>
        </div>
      </div>

      {/* MOBILE Agenda View (zero painful horizontal scrolling!) */}
      <div className="md:hidden space-y-3">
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

          // Simple conflict check between rentals overlapping in this month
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
                        <div className="text-xs font-mono font-semibold whitespace-nowrap">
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

      {/* DESKTOP Gantt Matrix */}
      <div className="hidden md:block bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50">
                <th className="sticky left-0 z-10 bg-slate-50 text-left px-3 py-2.5 font-semibold text-slate-700 min-w-[170px] border-r border-slate-200">
                  Véhicule
                </th>
                {days.map((d) => {
                  const iso = dayIso(d);
                  const isToday = iso === today;
                  return (
                    <th
                      key={d}
                      className={`min-w-[30px] px-0.5 py-2 text-center font-mono tabular-nums ${
                        isToday ? 'bg-[#0D6E5E] text-white' : 'text-slate-500'
                      }`}
                    >
                      {d}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {activeVehicles.map((v) => (
                <tr key={v.id} className="hover:bg-slate-50/50">
                  <td className="sticky left-0 z-10 bg-white px-3 py-2.5 border-r border-slate-200 whitespace-nowrap">
                    <div className="font-medium text-slate-900">
                      {v.brand} {v.model}
                    </div>
                    <div className="font-mono text-[11px] text-slate-500">{v.plate}</div>
                  </td>
                  {days.map((d) => {
                    const iso = dayIso(d);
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

                    const isConflict = matchingRes.length > 1 || (matchingRes.length > 0 && matchingMnt.length > 0);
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
                          ? 'bg-slate-200 text-slate-600'
                          : 'bg-slate-700 text-white';
                      title = `${r.code} — ${c?.fullName || 'Client'} (${formatDateFR(r.startDate)} → ${formatDateFR(r.endDate)})`;
                    }

                    return (
                      <td
                        key={d}
                        title={title}
                        onClick={() => {
                          if (matchingMnt.length > 0) onNavigate('maintenance');
                          else if (matchingRes.length > 0) onNavigate('reservations');
                        }}
                        className={`p-0.5 border-l border-slate-100 h-11 ${
                          matchingRes.length > 0 || matchingMnt.length > 0 ? 'cursor-pointer' : ''
                        }`}
                      >
                        {cellBg ? <div className={`w-full h-7 rounded ${cellBg}`} /> : null}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
