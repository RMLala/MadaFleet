import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { formatDateFR, todayISO } from '../lib/format';
import type { AppRoute } from '../types';

interface Props {
  onNavigate: (route: AppRoute) => void;
}

export const PlanningView: React.FC<Props> = ({ onNavigate }) => {
  const { vehicles, reservations, maintenance, clients } = useApp();
  const [cursor, setCursor] = useState(() => {
    const d = new Date();
    return { year: d.getFullYear(), month: d.getMonth() };
  });

  const daysInMonth = new Date(cursor.year, cursor.month + 1, 0).getDate();
  const days = useMemo(() => Array.from({ length: daysInMonth }, (_, i) => i + 1), [daysInMonth]);
  const monthLabel = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' }).format(
    new Date(cursor.year, cursor.month, 1)
  );
  const today = todayISO();

  const shiftMonth = (delta: number) => {
    const d = new Date(cursor.year, cursor.month + delta, 1);
    setCursor({ year: d.getFullYear(), month: d.getMonth() });
  };

  const dayIso = (day: number) =>
    `${cursor.year}-${String(cursor.month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

  const activeVehicles = vehicles.filter((v) => !v.archived);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Planning & Calendrier</h1>
          <p className="text-sm text-slate-500 mt-1">
            Vue mensuelle d’occupation, blocages de maintenance et détection visuelle des chevauchements.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start">
          <button
            type="button"
            onClick={() => shiftMonth(-1)}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-slate-200 bg-white hover:bg-slate-50 cursor-pointer"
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
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-slate-200 bg-white hover:bg-slate-50 cursor-pointer"
            aria-label="Mois suivant"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-600">
        <span className="inline-flex items-center gap-2">
          <span className="w-3 h-3 rounded bg-[#0D6E5E]" /> En cours
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="w-3 h-3 rounded bg-slate-700" /> Confirmée
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="w-3 h-3 rounded bg-amber-500" /> Maintenance bloquée
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="w-3 h-3 rounded bg-red-600" /> Conflit (chevauchement)
        </span>
      </div>

      {/* Matrix */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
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
                    <div className="font-medium text-slate-900">{v.brand} {v.model}</div>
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
                      cellBg = r.status === 'en_cours' ? 'bg-[#0D6E5E] text-white' : r.status === 'terminee' ? 'bg-slate-200 text-slate-600' : 'bg-slate-700 text-white';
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
