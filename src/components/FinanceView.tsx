import React, { useMemo, useState } from 'react';
import { Download, Plus, Trash2 } from 'lucide-react';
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
  PAYMENT_METHOD_LABELS,
  daysBetweenInclusive,
  exportToCsv,
  formatAr,
  formatDateFR,
  generateId,
  todayISO,
} from '../lib/format';
import type { ExpenseCategory, PaymentMethod } from '../types';
import { Modal } from './ui/Modal';

const EXPENSE_LABELS: Record<ExpenseCategory, string> = {
  carburant: 'Carburant',
  entretien: 'Entretien',
  assurance: 'Assurance',
  salaire_chauffeur: 'Salaire chauffeur',
  loyer: 'Loyer & parking',
  marketing: 'Marketing',
  taxe: 'Impôts & taxes',
  autre: 'Autre',
};

export const FinanceView: React.FC = () => {
  const { vehicles, reservations, payments, maintenance, expenses, addExpense, deleteExpense, isAdmin, pushToast } = useApp();

  const [showExpenseModal, setShowExpenseModal] = useState(false);
  const [form, setForm] = useState({
    label: '',
    category: 'carburant' as ExpenseCategory,
    amount: 0,
    date: todayISO(),
    method: 'especes' as PaymentMethod,
    vehicleId: '',
    notes: '',
  });

  const summary = useMemo(() => {
    const revenue =
      payments
        .filter((p) => p.type === 'acompte' || p.type === 'solde' || p.type === 'frais')
        .reduce((a, p) => a + p.amount, 0) -
      payments.filter((p) => p.type === 'remboursement').reduce((a, p) => a + p.amount, 0);
    const totalExpenses = expenses.reduce((a, e) => a + e.amount, 0);
    const totalMaintenance = maintenance.reduce((a, m) => a + m.cost, 0);
    const netProfit = revenue - totalExpenses - totalMaintenance;
    return { revenue, totalExpenses, totalMaintenance, netProfit };
  }, [payments, expenses, maintenance]);

  const vehicleProfitability = useMemo(() => {
    return vehicles
      .filter((v) => !v.archived)
      .map((v) => {
        const resList = reservations.filter((r) => r.vehicleId === v.id && r.status !== 'annulee');
        const ca = resList.reduce((a, r) => a + r.totalAmount, 0);
        const daysRented = resList.reduce((a, r) => a + daysBetweenInclusive(r.startDate, r.endDate), 0);
        const mntCost = maintenance.filter((m) => m.vehicleId === v.id).reduce((a, m) => a + m.cost, 0);
        const expCost = expenses.filter((e) => e.vehicleId === v.id).reduce((a, e) => a + e.amount, 0);
        const margin = ca - mntCost - expCost;
        const occupancy = Math.min(100, Math.round((daysRented / 30) * 100));
        return {
          id: v.id,
          name: `${v.brand} ${v.model}`,
          plate: v.plate,
          ca,
          costs: mntCost + expCost,
          margin,
          daysRented,
          occupancy,
          chartMargin: Math.round(margin / 1000),
          chartCa: Math.round(ca / 1000),
        };
      })
      .sort((a, b) => b.margin - a.margin);
  }, [vehicles, reservations, maintenance, expenses]);

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.label.trim() || form.amount <= 0) {
      pushToast('Libellé et montant positif requis.', 'warning');
      return;
    }
    await addExpense({
      id: generateId('exp'),
      label: form.label.trim(),
      category: form.category,
      amount: form.amount,
      date: form.date,
      method: form.method,
      vehicleId: form.vehicleId || undefined,
      notes: form.notes.trim(),
    });
    setShowExpenseModal(false);
    setForm({ label: '', category: 'carburant', amount: 0, date: todayISO(), method: 'especes', vehicleId: '', notes: '' });
  };

  const handleExport = () => {
    exportToCsv(
      `rentabilite_flotte_${todayISO()}.csv`,
      ['Véhicule', 'Plaque', 'CA (Ar)', 'Coûts (Ar)', 'Marge nette (Ar)', 'Jours loués', 'Occupation (%)'],
      vehicleProfitability.map((v) => [v.name, v.plate, v.ca, v.costs, v.margin, v.daysRented, v.occupancy])
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Résultats & Rentabilité</h1>
          <p className="text-sm text-slate-500 mt-1">
            Compte de résultat, dépenses d’exploitation, rentabilité et occupation par véhicule.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-lg border border-slate-200 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Exporter CSV</span>
          </button>
          <button
            type="button"
            onClick={() => setShowExpenseModal(true)}
            className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-lg bg-[#0D6E5E] text-white text-sm font-medium hover:bg-[#095246] whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Ajouter dépense</span>
          </button>
        </div>
      </div>

      {/* P&L summary */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs text-slate-500">Revenus encaissés</div>
          <div className="mt-1.5 text-xl font-bold font-mono tabular-nums text-slate-900">
            {formatAr(summary.revenue)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs text-slate-500">Dépenses d’exploitation</div>
          <div className="mt-1.5 text-xl font-bold font-mono tabular-nums text-slate-900">
            {formatAr(summary.totalExpenses)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs text-slate-500">Maintenance & réparations</div>
          <div className="mt-1.5 text-xl font-bold font-mono tabular-nums text-slate-900">
            {formatAr(summary.totalMaintenance)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs text-slate-500">Résultat net</div>
          <div className={`mt-1.5 text-xl font-bold font-mono tabular-nums ${summary.netProfit >= 0 ? 'text-[#0D6E5E]' : 'text-red-700'}`}>
            {formatAr(summary.netProfit)}
          </div>
        </div>
      </div>

      {/* Profitability chart */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <h2 className="text-base font-semibold text-slate-900">Chiffre d’affaires & Marge par véhicule (k Ar)</h2>
        <div className="h-64 w-full mt-4">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={vehicleProfitability} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
              <XAxis dataKey="plate" tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
              <Tooltip
                formatter={(v: unknown, n: unknown) => [
                  `${Number(v || 0).toLocaleString('fr-FR')} 000 Ar`,
                  n === 'chartCa' ? 'Chiffre d’affaires' : 'Marge nette',
                ]}
                contentStyle={{ borderRadius: '10px', border: '1px solid #E2E8F0', fontSize: '12px' }}
              />
              <Bar dataKey="chartCa" fill="#CBD5E1" radius={[4, 4, 0, 0]} maxBarSize={36} />
              <Bar dataKey="chartMargin" fill="#0D6E5E" radius={[4, 4, 0, 0]} maxBarSize={36} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Vehicle table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 text-sm font-semibold text-slate-900">
          Rentabilité & occupation par véhicule (base 30 jours)
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-left text-xs font-medium text-slate-500 bg-slate-50/60">
                <th className="py-3 px-4">Véhicule</th>
                <th className="py-3 px-4 text-right">Jours loués</th>
                <th className="py-3 px-4 text-right">Occupation</th>
                <th className="py-3 px-4 text-right">CA</th>
                <th className="py-3 px-4 text-right">Coûts liés</th>
                <th className="py-3 px-4 text-right">Marge nette</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {vehicleProfitability.map((v) => (
                <tr key={v.id} className="hover:bg-slate-50/80">
                  <td className="py-3 px-4 whitespace-nowrap">
                    <div className="font-medium text-slate-900">{v.name}</div>
                    <div className="text-xs font-mono text-slate-500">{v.plate}</div>
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">{v.daysRented} j</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">{v.occupancy} %</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900 whitespace-nowrap">{formatAr(v.ca)}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600 whitespace-nowrap">{formatAr(v.costs)}</td>
                  <td className={`py-3 px-4 text-right font-mono font-semibold tabular-nums whitespace-nowrap ${v.margin >= 0 ? 'text-[#0D6E5E]' : 'text-red-700'}`}>
                    {formatAr(v.margin)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Expenses list */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 text-sm font-semibold text-slate-900">
          Journal des dépenses ({expenses.length})
        </div>
        {expenses.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-500">Aucune dépense enregistrée.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {[...expenses]
              .sort((a, b) => b.date.localeCompare(a.date))
              .map((exp) => {
                const v = vehicles.find((x) => x.id === exp.vehicleId);
                return (
                  <div key={exp.id} className="px-5 py-3.5 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-slate-900 truncate">{exp.label}</div>
                      <div className="text-xs text-slate-500 tabular-nums">
                        {formatDateFR(exp.date)} · {EXPENSE_LABELS[exp.category]} · {PAYMENT_METHOD_LABELS[exp.method]}
                        {v ? ` · ${v.plate}` : ''}
                      </div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="font-mono font-semibold text-slate-900 tabular-nums">{formatAr(exp.amount)}</span>
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => deleteExpense(exp.id)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                          aria-label="Supprimer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
          </div>
        )}
      </div>

      <Modal open={showExpenseModal} onClose={() => setShowExpenseModal(false)} title="Nouvelle dépense" size="md">
        <form onSubmit={handleAddExpense} className="space-y-4">
          <label className="block space-y-1 text-xs font-medium text-slate-700">
            <span>Libellé *</span>
            <input
              required
              value={form.label}
              onChange={(e) => setForm({ ...form, label: e.target.value })}
              className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 text-sm"
              placeholder="ex. Plein gasoil station Total"
            />
          </label>
          <div className="grid grid-cols-2 gap-4">
            <label className="block space-y-1 text-xs font-medium text-slate-700">
              <span>Catégorie</span>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value as ExpenseCategory })}
                className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 text-sm bg-white"
              >
                {Object.entries(EXPENSE_LABELS).map(([k, l]) => (
                  <option key={k} value={k}>{l}</option>
                ))}
              </select>
            </label>
            <label className="block space-y-1 text-xs font-medium text-slate-700">
              <span>Montant (Ar) *</span>
              <input
                type="number"
                required
                min={1}
                step={1000}
                value={form.amount || ''}
                onChange={(e) => setForm({ ...form, amount: Number(e.target.value) })}
                className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 text-sm font-mono"
              />
            </label>
            <label className="block space-y-1 text-xs font-medium text-slate-700">
              <span>Date</span>
              <input
                type="date"
                value={form.date}
                onChange={(e) => setForm({ ...form, date: e.target.value })}
                className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 text-sm"
              />
            </label>
            <label className="block space-y-1 text-xs font-medium text-slate-700">
              <span>Mode</span>
              <select
                value={form.method}
                onChange={(e) => setForm({ ...form, method: e.target.value as PaymentMethod })}
                className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 text-sm bg-white"
              >
                {Object.entries(PAYMENT_METHOD_LABELS).map(([k, l]) => (
                  <option key={k} value={k}>{l}</option>
                ))}
              </select>
            </label>
          </div>
          <label className="block space-y-1 text-xs font-medium text-slate-700">
            <span>Affecter à un véhicule (optionnel)</span>
            <select
              value={form.vehicleId}
              onChange={(e) => setForm({ ...form, vehicleId: e.target.value })}
              className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 text-sm bg-white"
            >
              <option value="">Charge générale agence</option>
              {vehicles.filter((v) => !v.archived).map((v) => (
                <option key={v.id} value={v.id}>
                  {v.brand} {v.model} ({v.plate})
                </option>
              ))}
            </select>
          </label>
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button type="button" onClick={() => setShowExpenseModal(false)} className="min-h-[44px] px-4 rounded-lg border border-slate-200 text-sm cursor-pointer">
              Annuler
            </button>
            <button type="submit" className="min-h-[44px] px-5 rounded-lg bg-[#0D6E5E] text-white text-sm font-medium cursor-pointer">
              Enregistrer
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
