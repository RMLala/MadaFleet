import React, { useMemo, useState } from 'react';
import { Download, Plus, Search, Trash2 } from 'lucide-react';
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
  computePaymentTotals,
  daysBetweenInclusive,
  exportToCsv,
  formatAr,
  formatDateFR,
  generateId,
  todayISO,
} from '../lib/format';
import type { AppRoute, ExpenseCategory, PaymentMethod } from '../types';
import { KpiCard } from './ui/KpiCard';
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

interface Props {
  onNavigate?: (route: AppRoute) => void;
}

export const FinanceView: React.FC<Props> = ({ onNavigate }) => {
  const {
    vehicles,
    clients,
    reservations,
    payments,
    maintenance,
    expenses,
    addExpense,
    deleteExpense,
    isAdmin,
    pushToast,
  } = useApp();

  const [sectionTab, setSectionTab] = useState<'global' | 'depenses' | 'rentabilite' | 'creances'>('global');
  const [showExpenseModal, setShowExpenseModal] = useState(false);
  const [expSearch, setExpSearch] = useState('');
  const [expCatFilter, setExpCatFilter] = useState<'toutes' | ExpenseCategory>('toutes');
  const [expSort, setExpSort] = useState<'date_desc' | 'amount_desc' | 'amount_asc'>('date_desc');

  const [form, setForm] = useState({
    label: '',
    category: 'carburant' as ExpenseCategory,
    amount: 0,
    date: todayISO(),
    method: 'especes' as PaymentMethod,
    vehicleId: '',
    paid: true,
    notes: '',
  });

  // Separate: 1) Compte de résultat (Exploitation)  2) Cash-Flow / Trésorerie
  const finance = useMemo(() => {
    const validRes = reservations.filter((r) => !r.archived && r.status !== 'annulee');

    // Produits d'exploitation (Chiffre d'affaires)
    const caTTC = validRes.reduce((a, r) => a + r.totalAmount, 0);
    const tvaCollectee = validRes.reduce((a, r) => a + (r.taxAmount || 0), 0);
    const caHT = Math.max(0, caTTC - tvaCollectee);
    const produitsExploitation = caHT;

    // Charges d'exploitation (engagées, payées ou non)
    const totalExpenses = expenses.reduce((a, e) => a + e.amount, 0);
    const totalMaintenance = maintenance.reduce((a, m) => a + m.cost, 0);
    const chargesExploitation = totalExpenses + totalMaintenance;

    const resultatExploitation = produitsExploitation - chargesExploitation;
    const margePct = produitsExploitation > 0 ? Math.round((resultatExploitation / produitsExploitation) * 100) : 0;

    // Cash-Flow / Trésorerie réelle
    const encaissementsLoc = payments
      .filter((p) => p.type === 'acompte' || p.type === 'solde' || p.type === 'frais')
      .reduce((a, p) => a + p.amount, 0);
    const remboursementsClient = payments
      .filter((p) => p.type === 'remboursement')
      .reduce((a, p) => a + p.amount, 0);
    const cautionsIn = payments.filter((p) => p.type === 'caution').reduce((a, p) => a + p.amount, 0);
    const cautionsOut = payments.filter((p) => p.type === 'remboursement_caution').reduce((a, p) => a + p.amount, 0);

    const encaissements = encaissementsLoc - remboursementsClient;
    const expensesPaid = expenses.filter((e) => e.paid !== false).reduce((a, e) => a + e.amount, 0);
    const maintenancePaid = maintenance.filter((m) => m.paid !== false).reduce((a, m) => a + m.cost, 0);
    const decaissements = expensesPaid + maintenancePaid;
    const cashFlowNet = encaissements - decaissements;

    // Créances clients (solde restant dû sur réservations non annulées)
    const creancesList = validRes
      .map((r) => {
        const paid = computePaymentTotals(r.id, payments).paidNet;
        const due = Math.max(0, r.totalAmount - paid);
        return { r, due };
      })
      .filter((x) => x.due > 0)
      .sort((a, b) => b.due - a.due);
    const totalCreances = creancesList.reduce((a, x) => a + x.due, 0);

    // Dettes (cautions clients à restituer + charges/maintenances impayées)
    const cautionsDetenues = Math.max(0, cautionsIn - cautionsOut);
    const expensesUnpaid = expenses.filter((e) => e.paid === false).reduce((a, e) => a + e.amount, 0);
    const maintenanceUnpaid = maintenance.filter((m) => m.paid === false).reduce((a, m) => a + m.cost, 0);
    const totalDettes = cautionsDetenues + expensesUnpaid + maintenanceUnpaid;

    return {
      caTTC,
      caHT,
      tvaCollectee,
      produitsExploitation,
      totalExpenses,
      totalMaintenance,
      chargesExploitation,
      resultatExploitation,
      margePct,
      encaissements,
      decaissements,
      cashFlowNet,
      creancesList,
      totalCreances,
      cautionsDetenues,
      expensesUnpaid,
      maintenanceUnpaid,
      totalDettes,
    };
  }, [reservations, payments, expenses, maintenance]);

  const vehicleProfitability = useMemo(() => {
    return vehicles
      .filter((v) => !v.archived)
      .map((v) => {
        const resList = reservations.filter((r) => r.vehicleId === v.id && r.status !== 'annulee');
        const ca = resList.reduce((a, r) => a + Math.max(0, r.totalAmount - (r.taxAmount || 0)), 0);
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

  const vehTotals = useMemo(
    () =>
      vehicleProfitability.reduce(
        (acc, v) => ({
          days: acc.days + v.daysRented,
          ca: acc.ca + v.ca,
          costs: acc.costs + v.costs,
          margin: acc.margin + v.margin,
        }),
        { days: 0, ca: 0, costs: 0, margin: 0 }
      ),
    [vehicleProfitability]
  );

  const filteredExpenses = useMemo(() => {
    const q = expSearch.toLowerCase().trim();
    const list = expenses.filter((e) => {
      if (expCatFilter !== 'toutes' && e.category !== expCatFilter) return false;
      if (!q) return true;
      return `${e.label} ${EXPENSE_LABELS[e.category]} ${e.notes || ''}`.toLowerCase().includes(q);
    });
    return [...list].sort((a, b) => {
      if (expSort === 'amount_desc') return b.amount - a.amount;
      if (expSort === 'amount_asc') return a.amount - b.amount;
      return b.date.localeCompare(a.date);
    });
  }, [expenses, expSearch, expCatFilter, expSort]);

  const filteredExpensesTotal = useMemo(
    () => filteredExpenses.reduce((a, e) => a + e.amount, 0),
    [filteredExpenses]
  );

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
      paid: form.paid,
      notes: form.notes.trim(),
    });
    setShowExpenseModal(false);
    setForm({
      label: '',
      category: 'carburant',
      amount: 0,
      date: todayISO(),
      method: 'especes',
      vehicleId: '',
      paid: true,
      notes: '',
    });
  };

  const handleExportExpenses = async () => {
    const res = await exportToCsv(
      `depenses_madafleet_${todayISO()}.csv`,
      ['Date', 'Libellé', 'Catégorie', 'Mode', 'Véhicule', 'Statut', 'Montant (Ar)'],
      filteredExpenses.map((e) => {
        const v = vehicles.find((x) => x.id === e.vehicleId);
        return [
          e.date,
          e.label,
          EXPENSE_LABELS[e.category],
          PAYMENT_METHOD_LABELS[e.method],
          v ? `${v.brand} ${v.model} (${v.plate})` : 'Charge générale',
          e.paid === false ? 'Impayée' : 'Payée',
          e.amount,
        ];
      })
    );
    if (res.ok) {
      pushToast(`Export CSV dépenses enregistré : ${res.locationLabel || 'depenses.csv'}`, 'success');
    } else {
      pushToast('Impossible d’exporter le CSV des dépenses.', 'error');
    }
  };

  const handleExport = async () => {
    if (sectionTab === 'depenses') {
      await handleExportExpenses();
      return;
    }
    const res = await exportToCsv(
      `rentabilite_flotte_${todayISO()}.csv`,
      ['Véhicule', 'Plaque', 'CA HT (Ar)', 'Coûts (Ar)', 'Marge nette (Ar)', 'Jours loués', 'Occupation (%)'],
      vehicleProfitability.map((v) => [v.name, v.plate, v.ca, v.costs, v.margin, v.daysRented, v.occupancy])
    );
    if (res.ok) {
      pushToast(`Export CSV enregistré : ${res.locationLabel || 'rentabilite_flotte.csv'}`, 'success');
    } else {
      pushToast('Impossible d’exporter le fichier CSV.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Résultats & Trésorerie</h1>
          <p className="text-sm text-slate-500 mt-1">
            Distinction claire entre exploitation (CA, charges, marge, résultat) et trésorerie réelle (cash-flow, créances, dettes).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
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

      {/* Section quick switcher */}
      <div className="inline-flex flex-wrap gap-1 p-1 bg-slate-100 rounded-lg max-w-full">
        {([
          ['global', 'Synthèse'],
          ['depenses', `Dépenses & Charges (${formatAr(finance.chargesExploitation)})`],
          ['rentabilite', 'Rentabilité véhicules'],
          ['creances', `Créances (${finance.creancesList.length})`],
        ] as const).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setSectionTab(id)}
            className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap cursor-pointer ${
              sectionTab === id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* BLOC 1 : COMPTE DE RÉSULTAT / EXPLOITATION */}
      <section className="space-y-3">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
          1 · Compte de résultat (Exploitation)
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5 sm:gap-4 items-stretch">
          <KpiCard
            label="Chiffre d’affaires (HT)"
            value={formatAr(finance.caHT)}
            formula="Total TTC des réservations non annulées − TVA collectée."
            onClick={() => onNavigate?.('reservations')}
            subtext={`TTC : ${formatAr(finance.caTTC)}`}
          />
          <KpiCard
            label="Charges d’exploitation"
            value={formatAr(finance.chargesExploitation)}
            formula="Dépenses enregistrées + coûts de maintenance/atelier (payées ou non)."
            onClick={() => setSectionTab('depenses')}
            subtext={`Dép. ${Math.round(finance.totalExpenses / 1000)}k · Atelier ${Math.round(finance.totalMaintenance / 1000)}k`}
          />
          <KpiCard
            label="Marge opérationnelle"
            value={`${finance.margePct} %`}
            formula="(Résultat net d’exploitation ÷ CA HT) × 100."
            valueTone={finance.margePct >= 0 ? 'primary' : 'danger'}
            subtext="Rentabilité sur CA HT"
          />
          <KpiCard
            label="Résultat net"
            value={formatAr(finance.resultatExploitation)}
            formula="CA HT (produits d’exploitation) − Charges d’exploitation totales."
            valueTone={finance.resultatExploitation >= 0 ? 'primary' : 'danger'}
            subtext="Produits HT − Charges"
          />
        </div>
      </section>

      {/* BLOC 2 : CASH-FLOW / TRÉSORERIE */}
      <section className="space-y-3">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
          2 · Cash-Flow & Trésorerie réelle
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4 items-stretch">
          <KpiCard
            compact
            label="Encaissements"
            value={formatAr(finance.encaissements)}
            formula="Acomptes + soldes + frais encaissés − remboursements clients (hors cautions)."
            valueTone="primary"
            onClick={() => onNavigate?.('payments')}
          />
          <KpiCard
            compact
            label="Décaissements payés"
            value={formatAr(finance.decaissements)}
            formula="Dépenses marquées payées + interventions de maintenance payées."
            onClick={() => setSectionTab('depenses')}
          />
          <KpiCard
            compact
            label="Cash-Flow net"
            value={formatAr(finance.cashFlowNet)}
            formula="Encaissements réels − Décaissements payés."
            valueTone={finance.cashFlowNet >= 0 ? 'primary' : 'danger'}
          />
          <KpiCard
            compact
            label="Créances clients"
            value={formatAr(finance.totalCreances)}
            formula="Somme des soldes restant dus sur les réservations actives/terminées."
            valueTone="warning"
            onClick={() => setSectionTab('creances')}
            subtext={`${finance.creancesList.length} dossier(s)`}
          />
          <KpiCard
            compact
            label="Dettes & Cautions"
            value={formatAr(finance.totalDettes)}
            formula="Cautions clients détenues à restituer + dépenses impayées + maintenance impayée."
            valueTone="danger"
            subtext={`Caut. ${Math.round(finance.cautionsDetenues / 1000)}k · Imp. ${Math.round((finance.expensesUnpaid + finance.maintenanceUnpaid) / 1000)}k`}
          />
        </div>
      </section>

      {/* DÉPENSES & CHARGES DÉTAIL (mis en avant quand on clique Dépenses ou en Vue globale) */}
      {(sectionTab === 'depenses' || sectionTab === 'global') && (
        <div id="expenses-section" className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Détail des charges : {formatAr(finance.chargesExploitation)}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Dépenses générales : <strong className="font-mono">{formatAr(finance.totalExpenses)}</strong> + Interventions atelier :{' '}
                <strong className="font-mono">{formatAr(finance.totalMaintenance)}</strong>
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowExpenseModal(true)}
              className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3.5 rounded-lg bg-[#0D6E5E] text-white text-xs font-medium cursor-pointer shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Saisir une dépense</span>
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-slate-100 bg-slate-50/50 text-xs">
            <div className="px-5 py-3 flex items-center justify-between">
              <span className="text-slate-600">Dépenses saisies ({expenses.length} ligne{expenses.length > 1 ? 's' : ''})</span>
              <span className="font-mono font-semibold text-slate-900">{formatAr(finance.totalExpenses)}</span>
            </div>
            <button
              type="button"
              onClick={() => onNavigate?.('maintenance')}
              className="px-5 py-3 flex items-center justify-between hover:bg-slate-100/70 text-left cursor-pointer"
            >
              <span className="text-slate-600">Maintenance / Atelier ({maintenance.length} intervention{maintenance.length > 1 ? 's' : ''}) →</span>
              <span className="font-mono font-semibold text-slate-900">{formatAr(finance.totalMaintenance)}</span>
            </button>
          </div>
        </div>
      )}

      {/* Profitability chart & table */}
      {(sectionTab === 'global' || sectionTab === 'rentabilite') && (
      <>
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <h2 className="text-base font-semibold text-slate-900">Chiffre d’affaires HT & Marge par véhicule (k Ar)</h2>
        <div className="h-64 w-full mt-4">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={vehicleProfitability} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
              <XAxis dataKey="plate" tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
              <Tooltip
                formatter={(v: unknown, n: unknown) => [
                  `${Number(v || 0).toLocaleString('fr-FR')} 000 Ar`,
                  n === 'chartCa' ? 'CA HT' : 'Marge nette',
                ]}
                contentStyle={{ borderRadius: '10px', border: '1px solid #E2E8F0', fontSize: '12px' }}
              />
              <Bar dataKey="chartCa" fill="#CBD5E1" radius={[4, 4, 0, 0]} maxBarSize={36} />
              <Bar dataKey="chartMargin" fill="#0D6E5E" radius={[4, 4, 0, 0]} maxBarSize={36} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Vehicle table with Total général */}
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
                <th className="py-3 px-4 text-right">CA HT</th>
                <th className="py-3 px-4 text-right">Coûts liés</th>
                <th className="py-3 px-4 text-right">Marge nette</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {vehicleProfitability.map((v) => (
                <tr
                  key={v.id}
                  onClick={() => onNavigate?.('vehicles')}
                  className="hover:bg-slate-50/80 cursor-pointer"
                >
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
            <tfoot>
              <tr className="border-t-2 border-slate-200 bg-slate-50/80 font-semibold text-slate-900">
                <td className="py-3 px-4 text-xs uppercase tracking-wide text-slate-600">
                  Total général ({vehicleProfitability.length} véhicules)
                </td>
                <td className="py-3 px-4 text-right font-mono tabular-nums">{vehTotals.days} j</td>
                <td className="py-3 px-4 text-right font-mono tabular-nums">
                  {vehicleProfitability.length > 0 ? Math.min(100, Math.round((vehTotals.days / (vehicleProfitability.length * 30)) * 100)) : 0} %
                </td>
                <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">{formatAr(vehTotals.ca)}</td>
                <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">{formatAr(vehTotals.costs)}</td>
                <td className={`py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap ${vehTotals.margin >= 0 ? 'text-[#0D6E5E]' : 'text-red-700'}`}>
                  {formatAr(vehTotals.margin)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
      </>
      )}

      {/* Créances detail table */}
      {(sectionTab === 'global' || sectionTab === 'creances') && finance.creancesList.length === 0 && sectionTab === 'creances' && (
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
          Aucune créance client en cours : toutes les réservations sont soldées.
        </div>
      )}
      {(sectionTab === 'global' || sectionTab === 'creances') && finance.creancesList.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-100 text-sm font-semibold text-slate-900">
            Détail des créances clients ({finance.creancesList.length})
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100 text-left text-xs font-medium text-slate-500 bg-slate-50/60">
                  <th className="py-2.5 px-4">Réservation</th>
                  <th className="py-2.5 px-4">Client</th>
                  <th className="py-2.5 px-4 text-right">Total TTC</th>
                  <th className="py-2.5 px-4 text-right">Reste dû</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {finance.creancesList.slice(0, 10).map(({ r, due }) => {
                  const c = clients.find((x) => x.id === r.clientId);
                  return (
                    <tr
                      key={r.id}
                      onClick={() => onNavigate?.('payments')}
                      className="hover:bg-slate-50 cursor-pointer"
                    >
                      <td className="py-2.5 px-4 font-mono text-xs text-slate-800 whitespace-nowrap">{r.code}</td>
                      <td className="py-2.5 px-4 text-slate-800 whitespace-nowrap">{c?.fullName || 'Client'}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums whitespace-nowrap">{formatAr(r.totalAmount)}</td>
                      <td className="py-2.5 px-4 text-right font-mono font-semibold text-amber-700 tabular-nums whitespace-nowrap">
                        {formatAr(due)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-slate-200 bg-slate-50/80 font-semibold text-slate-900">
                  <td colSpan={3} className="py-2.5 px-4 text-xs uppercase tracking-wide text-slate-600">
                    Total créances
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-amber-700 whitespace-nowrap">
                    {formatAr(finance.totalCreances)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}

      {/* Expenses list with search/filter/sort + Total général */}
      {(sectionTab === 'global' || sectionTab === 'depenses') && (
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="text-sm font-semibold text-slate-900">Journal des dépenses ({filteredExpenses.length})</span>
            {filteredExpenses.length > 0 && (
              <button
                type="button"
                onClick={handleExportExpenses}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>CSV</span>
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 w-full sm:w-auto">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={expSearch}
                onChange={(e) => setExpSearch(e.target.value)}
                placeholder="Rechercher..."
                className="w-full min-h-[38px] pl-8 pr-2.5 rounded-lg border border-slate-200 text-xs"
              />
            </div>
            <select
              value={expCatFilter}
              onChange={(e) => setExpCatFilter(e.target.value as 'toutes' | ExpenseCategory)}
              className="w-full min-h-[38px] px-2.5 rounded-lg border border-slate-200 text-xs bg-white"
            >
              <option value="toutes">Toutes catégories</option>
              {Object.entries(EXPENSE_LABELS).map(([k, l]) => (
                <option key={k} value={k}>{l}</option>
              ))}
            </select>
            <select
              value={expSort}
              onChange={(e) => setExpSort(e.target.value as typeof expSort)}
              className="w-full min-h-[38px] px-2.5 rounded-lg border border-slate-200 text-xs bg-white"
            >
              <option value="date_desc">Tri : Plus récent</option>
              <option value="amount_desc">Tri : Montant ↓</option>
              <option value="amount_asc">Tri : Montant ↑</option>
            </select>
          </div>
        </div>

        {filteredExpenses.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-500">Aucune dépense enregistrée.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100 text-left text-xs font-medium text-slate-500 bg-slate-50/60">
                  <th className="py-2.5 px-4">Date</th>
                  <th className="py-2.5 px-4">Libellé</th>
                  <th className="py-2.5 px-4">Catégorie</th>
                  <th className="py-2.5 px-4">Statut</th>
                  <th className="py-2.5 px-4 text-right">Montant</th>
                  {isAdmin && <th className="py-2.5 px-4 text-right"></th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredExpenses.map((exp) => {
                  const v = vehicles.find((x) => x.id === exp.vehicleId);
                  return (
                    <tr key={exp.id} className="hover:bg-slate-50/80">
                      <td className="py-3 px-4 font-mono text-xs text-slate-600 whitespace-nowrap">{formatDateFR(exp.date)}</td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-900">{exp.label}</div>
                        <div className="text-xs text-slate-500">
                          {PAYMENT_METHOD_LABELS[exp.method]}
                          {v ? ` · ${v.plate}` : ''}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-700 whitespace-nowrap">{EXPENSE_LABELS[exp.category]}</td>
                      <td className="py-3 px-4 text-xs whitespace-nowrap">
                        <span className={exp.paid === false ? 'text-red-700 font-medium' : 'text-[#0D6E5E]'}>
                          {exp.paid === false ? 'Impayée' : 'Payée'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                        {formatAr(exp.amount)}
                      </td>
                      {isAdmin && (
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => deleteExpense(exp.id)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                            aria-label="Supprimer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-slate-200 bg-slate-50/80 font-semibold text-slate-900">
                  <td colSpan={4} className="py-3 px-4 text-xs uppercase tracking-wide text-slate-600">
                    Total général dépenses ({filteredExpenses.length})
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                    {formatAr(filteredExpensesTotal)}
                  </td>
                  {isAdmin && <td />}
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>
      )}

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
          <label className="flex items-center gap-2.5 p-3 rounded-lg bg-slate-50 border border-slate-100 text-xs font-medium text-slate-800 cursor-pointer">
            <input
              type="checkbox"
              checked={form.paid}
              onChange={(e) => setForm({ ...form, paid: e.target.checked })}
              className="w-4 h-4 accent-[#0D6E5E]"
            />
            <span>Dépense déjà payée (impacte le cash-flow ; sinon comptée en dette)</span>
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
