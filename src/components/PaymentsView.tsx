import React, { useMemo, useState } from 'react';
import type jsPDF from 'jspdf';
import { Download, Eye, Plus, Search, Trash2, Wallet } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import {
  PAYMENT_METHOD_LABELS,
  PAYMENT_TYPE_LABELS,
  buildShareMessage,
  computePaymentTotals,
  exportToCsv,
  formatAr,
  formatDateFR,
  generateId,
  todayISO,
} from '../lib/format';
import { buildReceiptHtml } from '../lib/documentHtml';
import { buildPaymentReceiptPdfDoc } from '../lib/pdfGenerator';
import type { Payment, PaymentMethod, PaymentType } from '../types';
import { KpiCard } from './ui/KpiCard';
import { Modal } from './ui/Modal';
import { PdfPreviewModal } from './ui/PdfPreviewModal';

export const PaymentsView: React.FC = () => {
  const { agency, vehicles, payments, reservations, clients, addPayment, deletePayment, isAdmin, pushToast } = useApp();

  const [search, setSearch] = useState('');
  const [methodFilter, setMethodFilter] = useState<'tous' | PaymentMethod>('tous');
  const [typeFilter, setTypeFilter] = useState<'tous' | PaymentType>('tous');
  const [sortBy, setSortBy] = useState<'date_desc' | 'date_asc' | 'amount_desc' | 'amount_asc'>('date_desc');
  const [showModal, setShowModal] = useState(false);

  const [previewDoc, setPreviewDoc] = useState<{
    title: string;
    filename: string;
    doc: jsPDF;
    previewHtml: string;
    share?: {
      subject: string;
      body: string;
      whatsappUrl: string;
      gmailUrl: string;
      mailtoUrl?: string;
    } | null;
  } | null>(null);

  const [form, setForm] = useState({
    reservationId: '',
    type: 'acompte' as PaymentType,
    method: 'mvola' as PaymentMethod,
    amount: 0,
    date: todayISO(),
    reference: '',
    notes: '',
  });

  const openNew = () => {
    const firstRes = reservations.find((r) => !r.archived && r.status !== 'annulee') || reservations[0];
    setForm({
      reservationId: firstRes?.id || '',
      type: 'acompte',
      method: 'mvola',
      amount: 0,
      date: todayISO(),
      reference: '',
      notes: '',
    });
    setShowModal(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.reservationId || form.amount <= 0) {
      pushToast('Sélectionnez une réservation et un montant positif.', 'warning');
      return;
    }
    const r = reservations.find((x) => x.id === form.reservationId);
    await addPayment({
      id: generateId('pay'),
      reservationId: form.reservationId,
      clientId: r?.clientId,
      type: form.type,
      method: form.method,
      amount: form.amount,
      date: form.date,
      reference: form.reference.trim(),
      notes: form.notes.trim(),
    });
    setShowModal(false);
  };

  const openReceiptPreview = (p: Payment) => {
    const r = reservations.find((x) => x.id === p.reservationId);
    const c = clients.find((x) => x.id === (p.clientId || r?.clientId));
    const v = r ? vehicles.find((x) => x.id === r.vehicleId) : undefined;
    if (!r || !c) {
      pushToast('Réservation ou client introuvable pour ce reçu.', 'warning');
      return;
    }
    const { doc, filename } = buildPaymentReceiptPdfDoc({
      agency,
      payment: p,
      reservation: r,
      client: c,
    });
    const previewHtml = buildReceiptHtml({
      agency,
      payment: p,
      reservation: r,
      client: c,
    });
    const paidNet = computePaymentTotals(r.id, payments).paidNet;
    const share = v
      ? buildShareMessage({
          agency,
          reservation: r,
          vehicle: v,
          client: c,
          allReservations: reservations,
          paidNet,
          kind: 'recu',
        })
      : undefined;

    setPreviewDoc({
      title: `Reçu ${p.reference || p.id.slice(-6).toUpperCase()}`,
      filename,
      doc,
      previewHtml,
      share: share || null,
    });
  };

  const totals = useMemo(() => {
    const revenue =
      payments
        .filter((p) => p.type === 'acompte' || p.type === 'solde' || p.type === 'frais')
        .reduce((a, p) => a + p.amount, 0) -
      payments.filter((p) => p.type === 'remboursement').reduce((a, p) => a + p.amount, 0);
    const depositIn = payments.filter((p) => p.type === 'caution').reduce((a, p) => a + p.amount, 0);
    const depositOut = payments
      .filter((p) => p.type === 'remboursement_caution')
      .reduce((a, p) => a + p.amount, 0);
    const byMethod = (['especes', 'mvola', 'orange_money', 'airtel_money', 'virement'] as PaymentMethod[]).map((m) => ({
      method: m,
      label: PAYMENT_METHOD_LABELS[m],
      total: payments.filter((p) => p.method === m).reduce((a, p) => a + p.amount, 0),
    }));
    return { revenue, depositBalance: depositIn - depositOut, byMethod };
  }, [payments]);

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim();
    const list = payments.filter((p) => {
      if (methodFilter !== 'tous' && p.method !== methodFilter) return false;
      if (typeFilter !== 'tous' && p.type !== typeFilter) return false;
      if (!q) return true;
      const r = reservations.find((x) => x.id === p.reservationId);
      const c = clients.find((x) => x.id === (p.clientId || r?.clientId));
      return `${r?.code || ''} ${c?.fullName || ''} ${p.reference || ''} ${PAYMENT_METHOD_LABELS[p.method]}`
        .toLowerCase()
        .includes(q);
    });
    return [...list].sort((a, b) => {
      if (sortBy === 'date_asc') return a.date.localeCompare(b.date);
      if (sortBy === 'amount_desc') return b.amount - a.amount;
      if (sortBy === 'amount_asc') return a.amount - b.amount;
      return b.date.localeCompare(a.date);
    });
  }, [payments, reservations, clients, search, methodFilter, typeFilter, sortBy]);

  const filteredNet = useMemo(() => {
    return filtered.reduce((acc, p) => {
      const isOut = p.type === 'remboursement' || p.type === 'remboursement_caution';
      return acc + (isOut ? -p.amount : p.amount);
    }, 0);
  }, [filtered]);

  const handleExport = async () => {
    const res = await exportToCsv(
      `paiements_madafleet_${todayISO()}.csv`,
      ['Date', 'Réservation', 'Client', 'Type', 'Mode', 'Référence', 'Montant (Ar)'],
      filtered.map((p) => {
        const r = reservations.find((x) => x.id === p.reservationId);
        const c = clients.find((x) => x.id === (p.clientId || r?.clientId));
        return [
          p.date,
          r?.code || p.reservationId,
          c?.fullName || '',
          PAYMENT_TYPE_LABELS[p.type],
          PAYMENT_METHOD_LABELS[p.method],
          p.reference || '',
          p.amount,
        ];
      })
    );
    if (res.ok) {
      pushToast(`Export CSV enregistré : ${res.locationLabel || 'paiements_madafleet.csv'}`, 'success');
    } else {
      pushToast('Impossible d’exporter le fichier CSV.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Paiements & Cautions</h1>
          <p className="text-sm text-slate-500 mt-1">
            Espèces, MVola, Orange Money, Airtel Money, virement bancaire et reçus PDF imprimables.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-lg border border-slate-200 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>CSV</span>
          </button>
          <button
            type="button"
            onClick={openNew}
            className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-lg bg-[#0D6E5E] text-white text-sm font-medium hover:bg-[#095246] whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Enregistrer</span>
          </button>
        </div>
      </div>

      {/* Summary strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5 sm:gap-4 items-stretch">
        <KpiCard
          label="Revenus nets encaissés"
          value={formatAr(totals.revenue)}
          formula="Acomptes + soldes + frais encaissés − remboursements clients (hors cautions)."
          valueTone="primary"
          subtext="Hors cautions"
        />
        <KpiCard
          label="Cautions détenues"
          value={formatAr(totals.depositBalance)}
          formula="Cautions reçues − cautions remboursées aux clients."
          valueTone={totals.depositBalance > 0 ? 'warning' : 'default'}
          subtext="À restituer"
        />
        <div className="bg-white border border-slate-200 rounded-xl p-5 sm:col-span-2 flex flex-col justify-between">
          <div className="text-xs text-slate-500 mb-2">Répartition par mode (cliquer pour filtrer)</div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
            {totals.byMethod.map((item) => (
              <button
                key={item.method}
                type="button"
                onClick={() => setMethodFilter(methodFilter === item.method ? 'tous' : item.method)}
                className={`text-left rounded-lg p-1.5 transition-colors cursor-pointer ${
                  methodFilter === item.method ? 'bg-[#E8F4F1] text-[#0D6E5E]' : 'hover:bg-slate-50'
                }`}
              >
                <div className="text-slate-500 truncate">{item.label}</div>
                <div className="font-mono font-semibold text-slate-900 tabular-nums mt-0.5">
                  {Math.round(item.total / 1000)}k
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Aligned mobile filter & sort bar */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Réf. MVola/OM, client..."
            className="w-full min-h-[42px] pl-9 pr-3 rounded-lg border border-slate-200 bg-white text-sm"
          />
        </div>
        <select
          value={methodFilter}
          onChange={(e) => setMethodFilter(e.target.value as 'tous' | PaymentMethod)}
          className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 bg-white text-sm"
        >
          <option value="tous">Tous les modes</option>
          {Object.entries(PAYMENT_METHOD_LABELS).map(([k, l]) => (
            <option key={k} value={k}>{l}</option>
          ))}
        </select>
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value as 'tous' | PaymentType)}
          className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 bg-white text-sm"
        >
          <option value="tous">Tous les types</option>
          {Object.entries(PAYMENT_TYPE_LABELS).map(([k, l]) => (
            <option key={k} value={k}>{l}</option>
          ))}
        </select>
        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
          className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 bg-white text-sm"
        >
          <option value="date_desc">Tri : Plus récent</option>
          <option value="date_asc">Tri : Plus ancien</option>
          <option value="amount_desc">Tri : Montant décroissant</option>
          <option value="amount_asc">Tri : Montant croissant</option>
        </select>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
          <Wallet className="w-10 h-10 text-slate-300 mx-auto mb-2" />
          <div className="text-base font-medium text-slate-900">Aucun paiement enregistré</div>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100 text-left text-xs font-medium text-slate-500 bg-slate-50/60">
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Réservation / Client</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4">Mode & Réf.</th>
                  <th className="py-3 px-4 text-right">Montant</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((p) => {
                  const r = reservations.find((x) => x.id === p.reservationId);
                  const c = clients.find((x) => x.id === (p.clientId || r?.clientId));
                  const isOut = p.type === 'remboursement' || p.type === 'remboursement_caution';
                  return (
                    <tr key={p.id} className="hover:bg-slate-50/80">
                      <td className="py-3 px-4 text-xs font-mono text-slate-600 tabular-nums whitespace-nowrap">
                        {formatDateFR(p.date)}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="font-medium text-slate-900">{c?.fullName || 'Client'}</div>
                        <div className="text-xs font-mono text-slate-500">{r?.code || p.reservationId}</div>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-700 whitespace-nowrap">
                        {PAYMENT_TYPE_LABELS[p.type]}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="text-xs font-medium text-slate-800">{PAYMENT_METHOD_LABELS[p.method]}</div>
                        {p.reference && <div className="text-xs font-mono text-slate-500">{p.reference}</div>}
                      </td>
                      <td
                        className={`py-3 px-4 text-right font-mono font-semibold tabular-nums whitespace-nowrap ${
                          isOut ? 'text-red-700' : 'text-slate-900'
                        }`}
                      >
                        {isOut ? '−' : ''}
                        {formatAr(p.amount)}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openReceiptPreview(p)}
                            className="p-2 rounded-lg text-slate-500 hover:text-[#0D6E5E] hover:bg-slate-100 cursor-pointer"
                            title="Aperçu & reçu PDF"
                            aria-label="Aperçu reçu PDF"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() => deletePayment(p.id)}
                              className="p-2 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                              aria-label="Supprimer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-slate-200 bg-slate-50/80 font-semibold text-slate-900">
                  <td colSpan={4} className="py-3 px-4 text-xs uppercase tracking-wide text-slate-600">
                    Total général net ({filtered.length} mouvement{filtered.length > 1 ? 's' : ''})
                  </td>
                  <td className={`py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap ${filteredNet < 0 ? 'text-red-700' : 'text-[#0D6E5E]'}`}>
                    {formatAr(filteredNet)}
                  </td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}

      <Modal open={showModal} onClose={() => setShowModal(false)} title="Nouveau paiement / caution" size="md">
        <form onSubmit={handleSubmit} className="space-y-4">
          <label className="block space-y-1 text-xs font-medium text-slate-700">
            <span>Réservation *</span>
            <select
              required
              value={form.reservationId}
              onChange={(e) => setForm({ ...form, reservationId: e.target.value })}
              className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 text-sm bg-white"
            >
              <option value="">Choisir...</option>
              {reservations.filter((r) => !r.archived).map((r) => {
                const c = clients.find((x) => x.id === r.clientId);
                return (
                  <option key={r.id} value={r.id}>
                    {r.code} — {c?.fullName || 'Client'} ({formatAr(r.totalAmount)})
                  </option>
                );
              })}
            </select>
          </label>
          <div className="grid grid-cols-2 gap-4">
            <label className="block space-y-1 text-xs font-medium text-slate-700">
              <span>Type</span>
              <select
                value={form.type}
                onChange={(e) => setForm({ ...form, type: e.target.value as PaymentType })}
                className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 text-sm bg-white"
              >
                {Object.entries(PAYMENT_TYPE_LABELS).map(([k, l]) => (
                  <option key={k} value={k}>{l}</option>
                ))}
              </select>
            </label>
            <label className="block space-y-1 text-xs font-medium text-slate-700">
              <span>Mode de paiement</span>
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
          </div>
          <label className="block space-y-1 text-xs font-medium text-slate-700">
            <span>Référence transaction (MVola, OM, Airtel, chèque/virement)</span>
            <input
              value={form.reference}
              onChange={(e) => setForm({ ...form, reference: e.target.value })}
              className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 text-sm font-mono"
              placeholder="ex. MVL-94210085"
            />
          </label>
          <label className="block space-y-1 text-xs font-medium text-slate-700">
            <span>Notes</span>
            <input
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 text-sm"
            />
          </label>
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button type="button" onClick={() => setShowModal(false)} className="min-h-[44px] px-4 rounded-lg border border-slate-200 text-sm cursor-pointer">
              Annuler
            </button>
            <button type="submit" className="min-h-[44px] px-5 rounded-lg bg-[#0D6E5E] text-white text-sm font-medium cursor-pointer">
              Enregistrer
            </button>
          </div>
        </form>
      </Modal>

      <PdfPreviewModal
        open={!!previewDoc}
        onClose={() => setPreviewDoc(null)}
        title={previewDoc?.title || ''}
        doc={previewDoc?.doc || null}
        previewHtml={previewDoc?.previewHtml || ''}
        filename={previewDoc?.filename || 'recu.pdf'}
        share={previewDoc?.share || null}
        onCopied={() => pushToast('Texte d’envoi copié.', 'success')}
        onNotify={(msg, type) => pushToast(msg, type)}
      />
    </div>
  );
};
