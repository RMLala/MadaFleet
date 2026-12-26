import React, { useMemo, useState } from 'react';
import {
  Banknote,
  Pencil,
  Plus,
  Search,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import {
  PAYMENT_METHOD_LABELS,
  daysBetweenInclusive,
  daysUntil,
  formatAr,
  formatDateFR,
  generateId,
  todayISO,
} from '../lib/format';
import type { Driver, DriverStatus, PaymentMethod } from '../types';
import { KpiCard } from './ui/KpiCard';
import { Modal } from './ui/Modal';

const STATUS_LABELS: Record<DriverStatus, string> = {
  actif: 'Actif',
  conge: 'En congé',
  inactif: 'Inactif',
};

export const DriversView: React.FC = () => {
  const {
    drivers,
    driverPayments,
    reservations,
    saveDriver,
    deleteDriver,
    addDriverPayment,
    deleteDriverPayment,
    pushToast,
  } = useApp();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'tous' | DriverStatus>('tous');
  const [sortBy, setSortBy] = useState<'name' | 'balance_desc' | 'days_desc'>('balance_desc');

  const [showDriverModal, setShowDriverModal] = useState(false);
  const [editingDriver, setEditingDriver] = useState<Driver | null>(null);
  const [payTarget, setPayTarget] = useState<Driver | null>(null);
  const [detailTarget, setDetailTarget] = useState<Driver | null>(null);

  const [form, setForm] = useState({
    fullName: '',
    phone: '',
    licenseNumber: '',
    licenseExpiry: '',
    dailyPrimeRate: 30000,
    status: 'actif' as DriverStatus,
    notes: '',
  });

  const [payForm, setPayForm] = useState({
    amount: 0,
    date: todayISO(),
    method: 'mvola' as PaymentMethod,
    label: 'Prime missions',
    notes: '',
    recordAsExpense: true,
  });

  const driverStats = useMemo(() => {
    return drivers.map((d) => {
      const missions = reservations.filter(
        (r) =>
          !r.archived &&
          r.status !== 'annulee' &&
          r.withDriver &&
          (r.driverId === d.id ||
            (r.driverName && r.driverName.toLowerCase().trim() === d.fullName.toLowerCase().trim()))
      );
      const totalDays = missions.reduce((a, r) => a + daysBetweenInclusive(r.startDate, r.endDate), 0);
      const earned = totalDays * (d.dailyPrimeRate || 0);
      const pays = driverPayments.filter((p) => p.driverId === d.id);
      const paid = pays.reduce((a, p) => a + p.amount, 0);
      const balance = earned - paid;
      const licDays = d.licenseExpiry ? daysUntil(d.licenseExpiry) : null;
      return {
        driver: d,
        missions,
        totalDays,
        earned,
        paid,
        balance,
        pays,
        licDays,
      };
    });
  }, [drivers, reservations, driverPayments]);

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim();
    const list = driverStats.filter((item) => {
      if (statusFilter !== 'tous' && item.driver.status !== statusFilter) return false;
      if (!q) return true;
      return `${item.driver.fullName} ${item.driver.phone} ${item.driver.licenseNumber || ''}`
        .toLowerCase()
        .includes(q);
    });
    return [...list].sort((a, b) => {
      if (sortBy === 'name') return a.driver.fullName.localeCompare(b.driver.fullName, 'fr');
      if (sortBy === 'days_desc') return b.totalDays - a.totalDays;
      return b.balance - a.balance;
    });
  }, [driverStats, search, statusFilter, sortBy]);

  const totals = useMemo(
    () =>
      filtered.reduce(
        (acc, x) => ({
          days: acc.days + x.totalDays,
          earned: acc.earned + x.earned,
          paid: acc.paid + x.paid,
          balance: acc.balance + x.balance,
        }),
        { days: 0, earned: 0, paid: 0, balance: 0 }
      ),
    [filtered]
  );

  const activeCount = drivers.filter((d) => d.status === 'actif').length;

  const openNew = () => {
    setEditingDriver(null);
    setForm({
      fullName: '',
      phone: '',
      licenseNumber: '',
      licenseExpiry: '',
      dailyPrimeRate: 30000,
      status: 'actif',
      notes: '',
    });
    setShowDriverModal(true);
  };

  const openEdit = (d: Driver) => {
    setEditingDriver(d);
    setForm({
      fullName: d.fullName,
      phone: d.phone,
      licenseNumber: d.licenseNumber || '',
      licenseExpiry: d.licenseExpiry || '',
      dailyPrimeRate: d.dailyPrimeRate,
      status: d.status,
      notes: d.notes || '',
    });
    setShowDriverModal(true);
  };

  const handleSaveDriver = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.fullName.trim() || !form.phone.trim()) {
      pushToast('Nom complet et téléphone requis.', 'warning');
      return;
    }
    await saveDriver({
      id: editingDriver?.id || generateId('drv'),
      fullName: form.fullName.trim(),
      phone: form.phone.trim(),
      licenseNumber: form.licenseNumber.trim(),
      licenseExpiry: form.licenseExpiry,
      dailyPrimeRate: Math.max(0, Number(form.dailyPrimeRate) || 0),
      status: form.status,
      notes: form.notes.trim(),
      createdAt: editingDriver?.createdAt,
    });
    setShowDriverModal(false);
  };

  const openPay = (d: Driver, balance: number) => {
    setPayTarget(d);
    setPayForm({
      amount: Math.max(0, balance),
      date: todayISO(),
      method: 'mvola',
      label: 'Prime missions',
      notes: '',
      recordAsExpense: true,
    });
  };

  const handlePaySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payTarget || payForm.amount <= 0) {
      pushToast('Montant positif requis.', 'warning');
      return;
    }
    await addDriverPayment(
      {
        id: generateId('dp'),
        driverId: payTarget.id,
        amount: payForm.amount,
        date: payForm.date,
        method: payForm.method,
        label: payForm.label.trim() || 'Prime',
        notes: payForm.notes.trim(),
      },
      payForm.recordAsExpense
    );
    setPayTarget(null);
  };

  const detailStat = detailTarget ? driverStats.find((x) => x.driver.id === detailTarget.id) : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Chauffeurs & Primes</h1>
          <p className="text-sm text-slate-500 mt-1">
            Suivi des missions avec chauffeur, primes acquises, versements et alertes d’expiration de permis.
          </p>
        </div>
        <button
          type="button"
          onClick={openNew}
          className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-lg bg-[#0D6E5E] text-white text-sm font-medium hover:bg-[#095246] whitespace-nowrap cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Nouveau chauffeur</span>
        </button>
      </div>

      {/* Aligned KPI Row with Formula Tooltips */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          label="Chauffeurs actifs"
          value={`${activeCount}`}
          subtext={`${drivers.length} enregistré(s)`}
          formula="Nombre de chauffeurs dont le statut est « Actif »."
        />
        <KpiCard
          label="Primes acquises"
          value={formatAr(totals.earned)}
          subtext={`${totals.days} jour(s) de mission`}
          formula="Somme de (jours de location avec chauffeur × taux prime/jour du chauffeur), hors annulées."
        />
        <KpiCard
          label="Primes versées"
          value={formatAr(totals.paid)}
          subtext={`${driverPayments.length} versement(s)`}
          valueTone="primary"
          formula="Somme de tous les règlements de primes enregistrés pour les chauffeurs."
        />
        <KpiCard
          label="Reste à verser"
          value={formatAr(totals.balance)}
          subtext="Solde primes chauffeurs"
          valueTone={totals.balance > 0 ? 'warning' : 'primary'}
          formula="Primes acquises − Primes versées."
        />
      </div>

      {/* Aligned Search / Filter / Sort Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-white p-3.5 rounded-xl border border-slate-200">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Rechercher nom, téléphone, permis..."
            className="w-full min-h-[42px] pl-9 pr-3 rounded-lg border border-slate-200 text-sm"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'tous' | DriverStatus)}
          className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 text-sm bg-white"
        >
          <option value="tous">Tous statuts</option>
          <option value="actif">Actif</option>
          <option value="conge">En congé</option>
          <option value="inactif">Inactif</option>
        </select>
        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
          className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 text-sm bg-white"
        >
          <option value="balance_desc">Tri : Solde dû ↓</option>
          <option value="days_desc">Tri : Jours mission ↓</option>
          <option value="name">Tri : Nom A → Z</option>
        </select>
      </div>

      {/* Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center space-y-2 text-slate-500">
            <UserCheck className="w-8 h-8 mx-auto text-slate-300" />
            <p className="text-sm">Aucun chauffeur enregistré.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-left text-xs font-medium text-slate-500">
                  <th className="py-3 px-4">Chauffeur</th>
                  <th className="py-3 px-4">Permis</th>
                  <th className="py-3 px-4 text-right">Prime / jour</th>
                  <th className="py-3 px-4 text-right">Jours</th>
                  <th className="py-3 px-4 text-right">Acquis</th>
                  <th className="py-3 px-4 text-right">Versé</th>
                  <th className="py-3 px-4 text-right">Solde dû</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map(({ driver: d, totalDays, earned, paid, balance, licDays }) => (
                  <tr
                    key={d.id}
                    onClick={() => setDetailTarget(d)}
                    className="hover:bg-slate-50/80 cursor-pointer"
                  >
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="font-medium text-slate-900">{d.fullName}</div>
                      <div className="text-xs text-slate-500">
                        {d.phone} · {STATUS_LABELS[d.status]}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs whitespace-nowrap">
                      <div className="font-mono text-slate-700">{d.licenseNumber || '—'}</div>
                      {d.licenseExpiry && (
                        <div className={licDays !== null && licDays <= 30 ? 'text-amber-700 font-medium' : 'text-slate-400'}>
                          Exp. {formatDateFR(d.licenseExpiry)}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                      {formatAr(d.dailyPrimeRate)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">{totalDays} j</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">{formatAr(earned)}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-[#0D6E5E] whitespace-nowrap">
                      {formatAr(paid)}
                    </td>
                    <td className={`py-3 px-4 text-right font-mono font-semibold tabular-nums whitespace-nowrap ${balance > 0 ? 'text-amber-700' : 'text-slate-600'}`}>
                      {formatAr(balance)}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openPay(d, balance)}
                          className="inline-flex items-center gap-1 px-2.5 min-h-[34px] rounded-lg bg-[#0D6E5E] text-white text-xs font-medium cursor-pointer"
                          title="Verser une prime"
                        >
                          <Banknote className="w-3.5 h-3.5" />
                          <span className="hidden sm:inline">Payer</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(d)}
                          className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
                          title="Modifier"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteDriver(d.id)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                          title="Supprimer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-slate-200 bg-slate-50/80 font-semibold text-slate-900">
                  <td colSpan={3} className="py-3 px-4 text-xs uppercase tracking-wide text-slate-600">
                    Total général ({filtered.length} chauffeur{filtered.length > 1 ? 's' : ''})
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">{totals.days} j</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">{formatAr(totals.earned)}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-[#0D6E5E] whitespace-nowrap">{formatAr(totals.paid)}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-amber-700 whitespace-nowrap">{formatAr(totals.balance)}</td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>

      {/* Add/Edit Driver Modal */}
      <Modal
        open={showDriverModal}
        onClose={() => setShowDriverModal(false)}
        title={editingDriver ? 'Modifier chauffeur' : 'Nouveau chauffeur'}
        size="md"
      >
        <form onSubmit={handleSaveDriver} className="space-y-4">
          <label className="block space-y-1 text-xs font-medium text-slate-700">
            <span>Nom complet *</span>
            <input
              required
              value={form.fullName}
              onChange={(e) => setForm({ ...form, fullName: e.target.value })}
              className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 text-sm"
            />
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1 text-xs font-medium text-slate-700">
              <span>Téléphone *</span>
              <input
                required
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 text-sm font-mono"
              />
            </label>
            <label className="block space-y-1 text-xs font-medium text-slate-700">
              <span>Statut</span>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value as DriverStatus })}
                className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 text-sm bg-white"
              >
                <option value="actif">Actif</option>
                <option value="conge">En congé</option>
                <option value="inactif">Inactif</option>
              </select>
            </label>
            <label className="block space-y-1 text-xs font-medium text-slate-700">
              <span>N° Permis</span>
              <input
                value={form.licenseNumber}
                onChange={(e) => setForm({ ...form, licenseNumber: e.target.value })}
                className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 text-sm font-mono"
              />
            </label>
            <label className="block space-y-1 text-xs font-medium text-slate-700">
              <span>Expiration permis</span>
              <input
                type="date"
                value={form.licenseExpiry}
                onChange={(e) => setForm({ ...form, licenseExpiry: e.target.value })}
                className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 text-sm"
              />
            </label>
            <label className="block space-y-1 text-xs font-medium text-slate-700 sm:col-span-2">
              <span>Prime par jour de mission (Ar)</span>
              <input
                type="number"
                min={0}
                step={1000}
                value={form.dailyPrimeRate}
                onChange={(e) => setForm({ ...form, dailyPrimeRate: Number(e.target.value) })}
                className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 text-sm font-mono"
              />
            </label>
          </div>
          <label className="block space-y-1 text-xs font-medium text-slate-700">
            <span>Notes</span>
            <textarea
              rows={2}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
            />
          </label>
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button type="button" onClick={() => setShowDriverModal(false)} className="min-h-[42px] px-4 rounded-lg border border-slate-200 text-sm cursor-pointer">
              Annuler
            </button>
            <button type="submit" className="min-h-[42px] px-5 rounded-lg bg-[#0D6E5E] text-white text-sm font-medium cursor-pointer">
              Enregistrer
            </button>
          </div>
        </form>
      </Modal>

      {/* Pay Prime Modal */}
      <Modal
        open={!!payTarget}
        onClose={() => setPayTarget(null)}
        title={`Versement prime — ${payTarget?.fullName || ''}`}
        size="md"
      >
        <form onSubmit={handlePaySubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <label className="block space-y-1 text-xs font-medium text-slate-700">
              <span>Montant (Ar) *</span>
              <input
                type="number"
                required
                min={1}
                step={1000}
                value={payForm.amount || ''}
                onChange={(e) => setPayForm({ ...payForm, amount: Number(e.target.value) })}
                className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 text-sm font-mono"
              />
            </label>
            <label className="block space-y-1 text-xs font-medium text-slate-700">
              <span>Date</span>
              <input
                type="date"
                value={payForm.date}
                onChange={(e) => setPayForm({ ...payForm, date: e.target.value })}
                className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 text-sm"
              />
            </label>
            <label className="block space-y-1 text-xs font-medium text-slate-700">
              <span>Mode</span>
              <select
                value={payForm.method}
                onChange={(e) => setPayForm({ ...payForm, method: e.target.value as PaymentMethod })}
                className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 text-sm bg-white"
              >
                {Object.entries(PAYMENT_METHOD_LABELS).map(([k, l]) => (
                  <option key={k} value={k}>{l}</option>
                ))}
              </select>
            </label>
            <label className="block space-y-1 text-xs font-medium text-slate-700">
              <span>Libellé</span>
              <input
                value={payForm.label}
                onChange={(e) => setPayForm({ ...payForm, label: e.target.value })}
                className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 text-sm"
              />
            </label>
          </div>
          <label className="flex items-center gap-2.5 p-3 rounded-lg bg-slate-50 border border-slate-100 text-xs font-medium text-slate-800 cursor-pointer">
            <input
              type="checkbox"
              checked={payForm.recordAsExpense}
              onChange={(e) => setPayForm({ ...payForm, recordAsExpense: e.target.checked })}
              className="w-4 h-4 accent-[#0D6E5E]"
            />
            <span>Comptabiliser automatiquement ce versement dans les dépenses (catégorie Salaire chauffeur)</span>
          </label>
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button type="button" onClick={() => setPayTarget(null)} className="min-h-[42px] px-4 rounded-lg border border-slate-200 text-sm cursor-pointer">
              Annuler
            </button>
            <button type="submit" className="min-h-[42px] px-5 rounded-lg bg-[#0D6E5E] text-white text-sm font-medium cursor-pointer">
              Enregistrer le versement
            </button>
          </div>
        </form>
      </Modal>

      {/* Detail Modal */}
      <Modal
        open={!!detailStat}
        onClose={() => setDetailTarget(null)}
        title={`Historique — ${detailStat?.driver.fullName || ''}`}
        size="lg"
      >
        {detailStat && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-3 gap-3 p-3 bg-slate-50 rounded-lg border border-slate-200">
              <div><span className="text-slate-500 block">Acquis</span><strong className="font-mono">{formatAr(detailStat.earned)}</strong></div>
              <div><span className="text-slate-500 block">Versé</span><strong className="font-mono text-[#0D6E5E]">{formatAr(detailStat.paid)}</strong></div>
              <div><span className="text-slate-500 block">Solde dû</span><strong className="font-mono text-amber-700">{formatAr(detailStat.balance)}</strong></div>
            </div>
            <div>
              <div className="font-semibold text-slate-900 mb-2">Missions associées ({detailStat.missions.length})</div>
              {detailStat.missions.length === 0 ? (
                <p className="text-slate-500">Aucune réservation avec ce chauffeur.</p>
              ) : (
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                  {detailStat.missions.map((r) => (
                    <div key={r.id} className="px-3 py-2 flex justify-between gap-2">
                      <span className="font-mono">{r.code}</span>
                      <span>{formatDateFR(r.startDate)} → {formatDateFR(r.endDate)}</span>
                      <span className="font-mono font-medium">{daysBetweenInclusive(r.startDate, r.endDate)} j</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div>
              <div className="font-semibold text-slate-900 mb-2">Versements effectués ({detailStat.pays.length})</div>
              {detailStat.pays.length === 0 ? (
                <p className="text-slate-500">Aucun versement enregistré.</p>
              ) : (
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                  {detailStat.pays.map((p) => (
                    <div key={p.id} className="px-3 py-2 flex items-center justify-between gap-2">
                      <span>{formatDateFR(p.date)} · {p.label} ({PAYMENT_METHOD_LABELS[p.method]})</span>
                      <div className="flex items-center gap-2">
                        <strong className="font-mono text-[#0D6E5E]">{formatAr(p.amount)}</strong>
                        <button
                          type="button"
                          onClick={() => deleteDriverPayment(p.id)}
                          className="text-slate-400 hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
