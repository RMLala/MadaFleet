import React, { useMemo } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  Car,
  Plus,
  RefreshCw,
  Wrench,
  FileWarning,
  ChevronRight,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useApp } from '../contexts/AppContext';
import {
  daysUntil,
  formatAr,
  formatDateFR,
  RESERVATION_STATUS_LABELS,
  todayISO,
} from '../lib/format';
import type { AppRoute } from '../types';

interface Props {
  onNavigate: (route: AppRoute) => void;
  onQuickNewReservation: () => void;
}

export const DashboardView: React.FC<Props> = ({ onNavigate, onQuickNewReservation }) => {
  const {
    vehicles,
    clients,
    reservations,
    payments,
    maintenance,
    expenses,
    conflicts,
    provisionalInvoices,
    pendingMutations,
    isOnline,
    agency,
  } = useApp();

  const today = todayISO();
  const activeVehicles = useMemo(() => vehicles.filter((v) => !v.archived), [vehicles]);
  const activeReservations = useMemo(() => reservations.filter((r) => !r.archived), [reservations]);

  const metrics = useMemo(() => {
    const thisMonth = today.slice(0, 7);

    // Chiffre d'affaires facturé / réservé sur la période (hors annulées)
    const caRes = activeReservations.filter(
      (r) => r.status !== 'annulee' && r.startDate.startsWith(thisMonth)
    );
    const caTTC = caRes.reduce((acc, r) => acc + r.totalAmount, 0);
    const caHT = caRes.reduce((acc, r) => acc + Math.max(0, r.totalAmount - (r.taxAmount || 0)), 0);

    // Encaissements réels du mois (hors cautions)
    const encaissements =
      payments
        .filter((p) => p.date.startsWith(thisMonth) && (p.type === 'acompte' || p.type === 'solde' || p.type === 'frais'))
        .reduce((acc, p) => acc + p.amount, 0) -
      payments
        .filter((p) => p.date.startsWith(thisMonth) && p.type === 'remboursement')
        .reduce((acc, p) => acc + p.amount, 0);

    const chargesExploitation =
      expenses.filter((e) => e.date.startsWith(thisMonth)).reduce((acc, e) => acc + e.amount, 0) +
      maintenance.filter((m) => m.startDate.startsWith(thisMonth)).reduce((acc, m) => acc + m.cost, 0);

    const decaissements =
      expenses.filter((e) => e.date.startsWith(thisMonth) && e.paid !== false).reduce((acc, e) => acc + e.amount, 0) +
      maintenance.filter((m) => m.startDate.startsWith(thisMonth) && m.paid !== false).reduce((acc, m) => acc + m.cost, 0);

    const availableCount = activeVehicles.filter((v) => v.status === 'disponible').length;
    const rentedCount = activeVehicles.filter((v) => v.status === 'loue').length;
    const maintenanceCount = activeVehicles.filter((v) => v.status === 'maintenance').length;
    const occupancyRate = activeVehicles.length > 0 ? Math.round((rentedCount / activeVehicles.length) * 100) : 0;

    return {
      caTTC,
      caHT,
      encaissements,
      chargesExploitation,
      resultatExploitation: caHT - chargesExploitation,
      cashFlowNet: encaissements - decaissements,
      availableCount,
      rentedCount,
      maintenanceCount,
      occupancyRate,
    };
  }, [activeVehicles, activeReservations, payments, expenses, maintenance, today]);

  // 6-month CA HT vs Charges chart data
  const chartData = useMemo(() => {
    const months: Array<{ key: string; label: string; ca: number; charges: number }> = [];
    const now = new Date();
    const formatter = new Intl.DateTimeFormat('fr-FR', { month: 'short' });
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const ca = activeReservations
        .filter((r) => r.status !== 'annulee' && r.startDate.startsWith(key))
        .reduce((a, r) => a + Math.max(0, r.totalAmount - (r.taxAmount || 0)), 0);
      const chg =
        expenses.filter((e) => e.date.startsWith(key)).reduce((a, e) => a + e.amount, 0) +
        maintenance.filter((m) => m.startDate.startsWith(key)).reduce((a, m) => a + m.cost, 0);
      months.push({
        key,
        label: formatter.format(d).replace('.', ''),
        ca: Math.round(ca / 1000),
        charges: Math.round(chg / 1000),
      });
    }
    return months;
  }, [activeReservations, expenses, maintenance]);

  // Urgent alerts
  const alerts = useMemo(() => {
    const list: Array<{ id: string; level: 'high' | 'medium'; title: string; detail: string; route: AppRoute }> = [];

    if (conflicts.length > 0) {
      list.push({
        id: 'alert_conflicts',
        level: 'high',
        title: `${conflicts.length} conflit(s) de réservation hors ligne`,
        detail: 'Chevauchement détecté sur un même véhicule — arbitrage gérant requis.',
        route: 'settings',
      });
    }

    if (provisionalInvoices.length > 0) {
      list.push({
        id: 'alert_prov_inv',
        level: 'medium',
        title: `${provisionalInvoices.length} facture(s) provisoire(s) à numéroter`,
        detail: 'À convertir en numéro fiscal officiel FAC dès reconnexion.',
        route: 'documents',
      });
    }

    for (const v of activeVehicles) {
      const ins = daysUntil(v.insuranceExpiry);
      if (ins !== null && ins <= 30) {
        list.push({
          id: `ins_${v.id}`,
          level: ins <= 7 ? 'high' : 'medium',
          title: `Assurance ${v.plate}`,
          detail: ins < 0 ? `Expirée depuis ${Math.abs(ins)} j` : `Expire dans ${ins} j (${formatDateFR(v.insuranceExpiry)})`,
          route: 'vehicles',
        });
      }
      const insp = daysUntil(v.inspectionExpiry);
      if (insp !== null && insp <= 30) {
        list.push({
          id: `insp_${v.id}`,
          level: insp <= 7 ? 'high' : 'medium',
          title: `Visite technique ${v.plate}`,
          detail: insp < 0 ? `Expirée depuis ${Math.abs(insp)} j` : `Expire dans ${insp} j (${formatDateFR(v.inspectionExpiry)})`,
          route: 'vehicles',
        });
      }
      if (v.nextServiceMileage && v.nextServiceMileage - v.mileage <= 2000) {
        list.push({
          id: `svc_${v.id}`,
          level: v.mileage >= v.nextServiceMileage ? 'high' : 'medium',
          title: `Vidange proche ${v.plate}`,
          detail: `${v.mileage.toLocaleString('fr-FR')} km / seuil ${v.nextServiceMileage.toLocaleString('fr-FR')} km`,
          route: 'maintenance',
        });
      }
    }

    for (const r of activeReservations) {
      if (r.status === 'en_cours' && r.endDate < today) {
        const veh = vehicles.find((v) => v.id === r.vehicleId);
        list.push({
          id: `late_${r.id}`,
          level: 'high',
          title: `Retard retour ${r.code}`,
          detail: `${veh?.plate || 'Véhicule'} attendu le ${formatDateFR(r.endDate)}`,
          route: 'reservations',
        });
      }
    }

    return list.slice(0, 6);
  }, [activeVehicles, activeReservations, vehicles, conflicts, provisionalInvoices, today]);

  const upcomingMovements = useMemo(() => {
    return activeReservations
      .filter((r) => r.status === 'confirmee' || r.status === 'en_cours')
      .sort((a, b) => a.endDate.localeCompare(b.endDate))
      .slice(0, 5);
  }, [activeReservations]);

  return (
    <div className="space-y-6">
      {/* Header row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Tableau de bord</h1>
          <p className="text-sm text-slate-500 mt-1">
            Vue d’exploitation du {formatDateFR(today)} · {activeVehicles.length} véhicules suivis
            {agency.tvaEnabled ? ` · TVA ${agency.tvaRate}%` : ' · Régime HT'}
            {!isOnline ? ' · Mode hors ligne' : ''}
            {pendingMutations.length > 0 ? ` · ${pendingMutations.length} en attente synchro` : ''}
          </p>
        </div>
        <button
          type="button"
          onClick={onQuickNewReservation}
          className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 rounded-lg bg-[#0D6E5E] text-white text-sm font-medium hover:bg-[#095246] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Nouvelle réservation</span>
        </button>
      </div>

      {/* Clickable KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('finance')}
          className="text-left bg-white border border-slate-200 hover:border-[#0D6E5E] rounded-xl p-5 transition-colors cursor-pointer group"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Chiffre d’affaires (mois HT)</span>
            <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-[#0D6E5E]" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900 font-mono tabular-nums tracking-tight">
            {formatAr(metrics.caHT)}
          </div>
          <div className="mt-1.5 text-xs text-slate-500">
            TTC : {formatAr(metrics.caTTC)} · Rés.{' '}
            <span className={metrics.resultatExploitation >= 0 ? 'text-[#0D6E5E] font-medium' : 'text-red-700 font-medium'}>
              {formatAr(metrics.resultatExploitation)}
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('payments')}
          className="text-left bg-white border border-slate-200 hover:border-[#0D6E5E] rounded-xl p-5 transition-colors cursor-pointer group"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Encaissements (mois)</span>
            <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-[#0D6E5E]" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900 font-mono tabular-nums tracking-tight">
            {formatAr(metrics.encaissements)}
          </div>
          <div className="mt-1.5 text-xs text-slate-500">
            Cash-flow net :{' '}
            <span className={metrics.cashFlowNet >= 0 ? 'text-[#0D6E5E] font-medium' : 'text-red-700 font-medium'}>
              {formatAr(metrics.cashFlowNet)}
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('planning')}
          className="text-left bg-white border border-slate-200 hover:border-[#0D6E5E] rounded-xl p-5 transition-colors cursor-pointer group"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Taux d’occupation</span>
            <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-[#0D6E5E]" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900 font-mono tabular-nums tracking-tight">
            {metrics.occupancyRate} %
          </div>
          <div className="mt-1.5 text-xs text-slate-500">
            {metrics.rentedCount} loué(s) · {metrics.availableCount} disponible(s)
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate(alerts.length > 0 ? alerts[0].route : 'maintenance')}
          className="text-left bg-white border border-slate-200 hover:border-[#0D6E5E] rounded-xl p-5 transition-colors cursor-pointer group"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Atelier & Alertes</span>
            <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-[#0D6E5E]" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900 font-mono tabular-nums tracking-tight">
            {alerts.length}
          </div>
          <div className="mt-1.5 text-xs text-slate-500">
            {metrics.maintenanceCount} en atelier · {conflicts.length} conflit(s)
          </div>
        </button>
      </div>

      {/* Main split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Financial chart */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 flex flex-col">
          <div className="flex items-center justify-between gap-4 mb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">CA HT vs Charges (6 mois)</h2>
              <p className="text-xs text-slate-500 mt-0.5">En milliers d’Ariary (k Ar)</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('finance')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#0D6E5E] hover:underline whitespace-nowrap cursor-pointer"
            >
              <span>Voir détails</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <Tooltip
                  formatter={(value: unknown, name: unknown) => [
                    `${Number(value || 0).toLocaleString('fr-FR')} 000 Ar`,
                    name === 'ca' ? 'Chiffre d’affaires HT' : 'Charges & maintenance',
                  ]}
                  contentStyle={{
                    borderRadius: '10px',
                    border: '1px solid #E2E8F0',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="ca" fill="#0D6E5E" radius={[4, 4, 0, 0]} maxBarSize={32} />
                <Bar dataKey="charges" fill="#CBD5E1" radius={[4, 4, 0, 0]} maxBarSize={32} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Alerts */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 flex flex-col">
          <div className="flex items-center justify-between gap-4 mb-3">
            <h2 className="text-base font-semibold text-slate-900">Alertes prioritaires</h2>
            <span className="text-xs text-slate-500 tabular-nums">{alerts.length} active(s)</span>
          </div>

          {alerts.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-8 text-sm text-slate-500">
              <Car className="w-8 h-8 text-slate-300 mb-2" />
              <div>Aucune alerte critique.</div>
              <div className="text-xs text-slate-400 mt-1">Assurances, visites techniques et synchronisations sont à jour.</div>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {alerts.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => onNavigate(a.route)}
                  className="w-full py-3 flex items-start gap-3 text-left hover:bg-slate-50/80 -mx-2 px-2 rounded-lg transition-colors cursor-pointer"
                >
                  {a.id === 'alert_conflicts' ? (
                    <RefreshCw className="w-4 h-4 text-red-600 mt-0.5 shrink-0" />
                  ) : a.id === 'alert_prov_inv' ? (
                    <FileWarning className="w-4 h-4 text-amber-600 mt-0.5 shrink-0" />
                  ) : a.id.startsWith('svc_') ? (
                    <Wrench className={`w-4 h-4 mt-0.5 shrink-0 ${a.level === 'high' ? 'text-red-600' : 'text-amber-600'}`} />
                  ) : (
                    <AlertTriangle className={`w-4 h-4 mt-0.5 shrink-0 ${a.level === 'high' ? 'text-red-600' : 'text-amber-600'}`} />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium text-slate-900 truncate">{a.title}</div>
                    <div className="text-xs text-slate-500 mt-0.5">{a.detail}</div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-slate-300 mt-0.5 shrink-0" />
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Upcoming departures & returns */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex items-center justify-between gap-4 mb-4">
          <div className="flex items-center gap-2">
            <CalendarClock className="w-4 h-4 text-[#0D6E5E]" />
            <h2 className="text-base font-semibold text-slate-900">Locations en cours & à venir</h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('reservations')}
            className="text-xs font-medium text-[#0D6E5E] hover:underline whitespace-nowrap cursor-pointer"
          >
            Tout voir
          </button>
        </div>

        {upcomingMovements.length === 0 ? (
          <p className="text-sm text-slate-500 py-6 text-center">Aucune réservation active pour le moment.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100 text-left text-xs font-medium text-slate-500">
                  <th className="py-2.5 pr-4">Réf.</th>
                  <th className="py-2.5 pr-4">Véhicule</th>
                  <th className="py-2.5 pr-4">Client</th>
                  <th className="py-2.5 pr-4">Période</th>
                  <th className="py-2.5 pr-4">Statut</th>
                  <th className="py-2.5 text-right">Total TTC</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {upcomingMovements.map((r) => {
                  const v = vehicles.find((x) => x.id === r.vehicleId);
                  const c = clients.find((x) => x.id === r.clientId);
                  const overdue = r.status === 'en_cours' && r.endDate < today;
                  return (
                    <tr
                      key={r.id}
                      onClick={() => onNavigate('reservations')}
                      className="hover:bg-slate-50 cursor-pointer transition-colors"
                    >
                      <td className="py-3 pr-4 font-mono text-xs text-slate-700 whitespace-nowrap">{r.code}</td>
                      <td className="py-3 pr-4 whitespace-nowrap">
                        <div className="font-medium text-slate-900">{v ? `${v.brand} ${v.model}` : 'Véhicule'}</div>
                        <div className="text-xs text-slate-500 font-mono">{v?.plate}</div>
                      </td>
                      <td className="py-3 pr-4 text-slate-700 whitespace-nowrap">{c?.fullName || 'Client'}</td>
                      <td className="py-3 pr-4 text-xs text-slate-600 tabular-nums whitespace-nowrap">
                        {formatDateFR(r.startDate)} → {formatDateFR(r.endDate)}
                      </td>
                      <td className="py-3 pr-4 whitespace-nowrap">
                        <span className={`text-xs font-medium ${overdue ? 'text-red-700' : r.status === 'en_cours' ? 'text-[#0D6E5E]' : 'text-slate-600'}`}>
                          {overdue ? 'Retard retour' : RESERVATION_STATUS_LABELS[r.status]}
                        </span>
                      </td>
                      <td className="py-3 text-right font-mono tabular-nums font-medium text-slate-900 whitespace-nowrap">
                        {formatAr(r.totalAmount)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-slate-200 bg-slate-50/70 font-semibold text-slate-900">
                  <td colSpan={5} className="py-2.5 pr-4 pl-2 text-xs uppercase tracking-wide text-slate-600">
                    Total général ({upcomingMovements.length} affichée{upcomingMovements.length > 1 ? 's' : ''})
                  </td>
                  <td className="py-2.5 text-right font-mono tabular-nums whitespace-nowrap">
                    {formatAr(upcomingMovements.reduce((a, r) => a + r.totalAmount, 0))}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
