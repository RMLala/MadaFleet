import React, { useEffect, useMemo, useState } from 'react';
import type jsPDF from 'jspdf';
import {
  AlertTriangle,
  Archive,
  CalendarPlus,
  CheckCircle2,
  Eye,
  FileSignature,
  KeyRound,
  Plus,
  Search,
  Undo2,
  XCircle,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import {
  FUEL_LEVELS,
  RESERVATION_STATUS_LABELS,
  addDaysISO,
  buildShareMessage,
  computePaymentTotals,
  computeReservationPricing,
  datesOverlap,
  daysBetweenInclusive,
  findOverlappingReservations,
  formatAr,
  formatDateFR,
  fuelLevelToIndex,
  generateId,
  todayISO,
} from '../lib/format';
import { buildContractHtml, buildInvoiceHtml } from '../lib/documentHtml';
import { buildContractPdfDoc, buildInvoicePdfDoc } from '../lib/pdfGenerator';
import type { Reservation, ReservationStatus } from '../types';
import { Modal } from './ui/Modal';
import { PdfPreviewModal } from './ui/PdfPreviewModal';

interface Props {
  autoOpenNew?: boolean;
  onAutoOpenHandled?: () => void;
  onOpenDocuments?: (resId: string) => void;
}

export const ReservationsView: React.FC<Props> = ({
  autoOpenNew,
  onAutoOpenHandled,
  onOpenDocuments,
}) => {
  const {
    agency,
    vehicles,
    clients,
    drivers,
    reservations,
    payments,
    maintenance,
    saveReservation,
    issueInvoiceForReservation,
    pushToast,
    isAdmin,
  } = useApp();

  const activeTvaRate = agency.tvaEnabled ? agency.tvaRate : 0;

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'actives' | ReservationStatus | 'archives'>('actives');
  const [driverFilter, setDriverFilter] = useState<'tous' | 'avec' | 'sans'>('tous');
  const [sortBy, setSortBy] = useState<'date_desc' | 'date_asc' | 'amount_desc' | 'due_desc'>('date_desc');

  const [showNewModal, setShowNewModal] = useState(false);
  const [extendTarget, setExtendTarget] = useState<Reservation | null>(null);
  const [checkoutTarget, setCheckoutTarget] = useState<Reservation | null>(null);
  const [checkinTarget, setCheckinTarget] = useState<Reservation | null>(null);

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
    vehicleId: '',
    clientId: '',
    startDate: todayISO(),
    endDate: addDaysISO(todayISO(), 2),
    withDriver: false,
    driverId: '',
    driverName: '',
    discount: 0,
  });

  const [extendEndDate, setExtendEndDate] = useState('');
  const [checkoutForm, setCheckoutForm] = useState({
    checkoutKm: 0,
    checkoutFuel: 'Plein',
    checkoutNotes: '',
  });
  const [checkinForm, setCheckinForm] = useState({
    checkinKm: 0,
    checkinFuel: 'Plein',
    lateHours: 0,
    damageFee: 0,
    fuelFee: 0,
    checkinNotes: '',
  });

  const openNew = () => {
    const firstVeh = vehicles.find((v) => !v.archived && v.status !== 'maintenance') || vehicles[0];
    const firstCli = clients.find((c) => !c.archived) || clients[0];
    setForm({
      vehicleId: firstVeh?.id || '',
      clientId: firstCli?.id || '',
      startDate: todayISO(),
      endDate: addDaysISO(todayISO(), 2),
      withDriver: false,
      driverId: '',
      driverName: '',
      discount: 0,
    });
    setShowNewModal(true);
  };

  useEffect(() => {
    if (autoOpenNew) {
      openNew();
      onAutoOpenHandled?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoOpenNew]);

  const selectedVehicle = vehicles.find((v) => v.id === form.vehicleId);
  const overlapErrors = useMemo(() => {
    if (!form.vehicleId || !form.startDate || !form.endDate) return [];
    return findOverlappingReservations(reservations, form.vehicleId, form.startDate, form.endDate);
  }, [reservations, form.vehicleId, form.startDate, form.endDate]);

  const maintenanceBlocks = useMemo(() => {
    if (!form.vehicleId || !form.startDate || !form.endDate) return [];
    return maintenance.filter(
      (m) =>
        m.vehicleId === form.vehicleId &&
        m.blockVehicle &&
        m.status !== 'terminee' &&
        datesOverlap(form.startDate, form.endDate, m.startDate, m.endDate)
    );
  }, [maintenance, form.vehicleId, form.startDate, form.endDate]);

  const newPricing = useMemo(() => {
    if (!selectedVehicle) return { days: 1, subtotal: 0, totalHT: 0, taxRate: activeTvaRate, taxAmount: 0, totalAmount: 0 };
    return computeReservationPricing({
      startDate: form.startDate,
      endDate: form.endDate,
      withDriver: form.withDriver,
      dailyRate: selectedVehicle.dailyRate,
      driverRate: selectedVehicle.driverRate,
      discount: form.discount,
      taxRate: activeTvaRate,
    });
  }, [selectedVehicle, form.startDate, form.endDate, form.withDriver, form.discount, activeTvaRate]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedVehicle || !form.clientId) {
      pushToast('Sélectionnez un véhicule et un client.', 'warning');
      return;
    }
    if (form.endDate < form.startDate) {
      pushToast('La date de retour doit être postérieure ou égale au départ.', 'warning');
      return;
    }
    if (overlapErrors.length > 0) {
      pushToast('Double réservation bloquée : ce véhicule est déjà réservé sur cette période.', 'error');
      return;
    }
    if (maintenanceBlocks.length > 0 || selectedVehicle.status === 'maintenance') {
      pushToast('Véhicule bloqué en maintenance sur cette période.', 'error');
      return;
    }
    const year = new Date().getFullYear();
    const seq = reservations.length + 1;
    const code = `RES-${year}-${String(seq).padStart(3, '0')}`;
    await saveReservation({
      id: generateId('res'),
      code,
      vehicleId: selectedVehicle.id,
      clientId: form.clientId,
      startDate: form.startDate,
      endDate: form.endDate,
      withDriver: form.withDriver,
      driverId: form.withDriver && form.driverId ? form.driverId : undefined,
      driverName: form.withDriver ? form.driverName.trim() : '',
      dailyRate: selectedVehicle.dailyRate,
      driverRate: selectedVehicle.driverRate,
      depositExpected: selectedVehicle.depositAmount,
      subtotal: newPricing.subtotal,
      taxRate: newPricing.taxRate,
      taxAmount: newPricing.taxAmount,
      extensionDays: 0,
      extensionFee: 0,
      lateHours: 0,
      lateFee: 0,
      fuelFee: 0,
      damageFee: 0,
      discount: form.discount,
      totalAmount: newPricing.totalAmount,
      status: 'confirmee',
      contractSigned: false,
      contractTermsSnapshot: agency.contractTerms,
      invoiceStatus: 'aucune',
      conflictStatus: 'aucun',
      archived: false,
    });
    pushToast(`Réservation ${code} créée.`);
    setShowNewModal(false);
  };

  // Prolongation
  const openExtend = (r: Reservation) => {
    setExtendTarget(r);
    setExtendEndDate(addDaysISO(r.endDate, 2));
  };

  const extendOverlaps = useMemo(() => {
    if (!extendTarget || !extendEndDate) return [];
    return findOverlappingReservations(
      reservations,
      extendTarget.vehicleId,
      extendTarget.startDate,
      extendEndDate,
      extendTarget.id
    );
  }, [extendTarget, extendEndDate, reservations]);

  const handleConfirmExtend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!extendTarget) return;
    if (extendEndDate <= extendTarget.endDate) {
      pushToast('La nouvelle date de retour doit être postérieure à la date actuelle.', 'warning');
      return;
    }
    if (extendOverlaps.length > 0) {
      pushToast('Impossible de prolonger : conflit avec une autre réservation.', 'error');
      return;
    }
    const extraDays = daysBetweenInclusive(extendTarget.endDate, extendEndDate) - 1;
    const rate = extendTarget.taxRate ?? activeTvaRate;
    const pricing = computeReservationPricing({
      startDate: extendTarget.startDate,
      endDate: extendEndDate,
      withDriver: extendTarget.withDriver,
      dailyRate: extendTarget.dailyRate,
      driverRate: extendTarget.driverRate,
      lateFee: extendTarget.lateFee,
      fuelFee: extendTarget.fuelFee,
      damageFee: extendTarget.damageFee,
      discount: extendTarget.discount,
      taxRate: rate,
    });
    await saveReservation({
      ...extendTarget,
      endDate: extendEndDate,
      extensionDays: (extendTarget.extensionDays || 0) + extraDays,
      extensionFee: (extendTarget.extensionFee || 0) + extraDays * pricing.dailyTotal,
      subtotal: pricing.subtotal,
      taxRate: pricing.taxRate,
      taxAmount: pricing.taxAmount,
      totalAmount: pricing.totalAmount,
    });
    pushToast(`Prolongation confirmée (+${extraDays} jour(s)).`);
    setExtendTarget(null);
  };

  // Check-out
  const openCheckout = (r: Reservation) => {
    const v = vehicles.find((x) => x.id === r.vehicleId);
    setCheckoutTarget(r);
    setCheckoutForm({
      checkoutKm: r.checkoutKm ?? v?.mileage ?? 0,
      checkoutFuel: r.checkoutFuel || 'Plein',
      checkoutNotes: r.checkoutNotes || '',
    });
  };

  const handleConfirmCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!checkoutTarget) return;
    await saveReservation({
      ...checkoutTarget,
      status: 'en_cours',
      checkoutKm: checkoutForm.checkoutKm,
      checkoutFuel: checkoutForm.checkoutFuel,
      checkoutNotes: checkoutForm.checkoutNotes,
      checkoutDate: todayISO(),
    });
    pushToast('Départ validé — véhicule passé en location.');
    setCheckoutTarget(null);
  };

  // Check-in
  const openCheckin = (r: Reservation) => {
    setCheckinTarget(r);
    setCheckinForm({
      checkinKm: r.checkinKm ?? r.checkoutKm ?? vehicles.find((v) => v.id === r.vehicleId)?.mileage ?? 0,
      checkinFuel: r.checkoutFuel || 'Plein',
      lateHours: r.lateHours || 0,
      damageFee: r.damageFee || 0,
      fuelFee: r.fuelFee || 0,
      checkinNotes: r.checkinNotes || '',
    });
  };

  const handleFuelChange = (nextFuel: string) => {
    const outIdx = fuelLevelToIndex(checkinTarget?.checkoutFuel || 'Plein');
    const inIdx = fuelLevelToIndex(nextFuel);
    const missingQuarters = Math.max(0, outIdx - inIdx);
    setCheckinForm((prev) => ({
      ...prev,
      checkinFuel: nextFuel,
      fuelFee: missingQuarters * agency.fuelMissingFee,
    }));
  };

  const handleConfirmCheckin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!checkinTarget) return;
    const lateFee = checkinForm.lateHours * agency.lateFeePerHour;
    const rate = checkinTarget.taxRate ?? activeTvaRate;
    const pricing = computeReservationPricing({
      startDate: checkinTarget.startDate,
      endDate: checkinTarget.endDate,
      withDriver: checkinTarget.withDriver,
      dailyRate: checkinTarget.dailyRate,
      driverRate: checkinTarget.driverRate,
      lateFee,
      fuelFee: checkinForm.fuelFee,
      damageFee: checkinForm.damageFee,
      discount: checkinTarget.discount,
      taxRate: rate,
    });
    await saveReservation({
      ...checkinTarget,
      status: 'terminee',
      checkinKm: checkinForm.checkinKm,
      checkinFuel: checkinForm.checkinFuel,
      lateHours: checkinForm.lateHours,
      lateFee,
      fuelFee: checkinForm.fuelFee,
      damageFee: checkinForm.damageFee,
      checkinNotes: checkinForm.checkinNotes,
      checkinDate: todayISO(),
      subtotal: pricing.subtotal,
      taxRate: pricing.taxRate,
      taxAmount: pricing.taxAmount,
      totalAmount: pricing.totalAmount,
    });
    pushToast('Retour enregistré — véhicule libéré.');
    setCheckinTarget(null);
  };

  const handlePreviewInvoice = async (r: Reservation) => {
    const v = vehicles.find((x) => x.id === r.vehicleId);
    const c = clients.find((x) => x.id === r.clientId);
    if (!v || !c) return;
    let updated = r;
    if (r.invoiceStatus === 'aucune') {
      const issuedNum = await issueInvoiceForReservation(r.id);
      updated = {
        ...r,
        invoiceNumber: issuedNum.startsWith('PROV-') ? r.invoiceNumber : issuedNum,
        provisionalInvoiceNumber: issuedNum.startsWith('PROV-') ? issuedNum : r.provisionalInvoiceNumber,
        invoiceStatus: issuedNum.startsWith('PROV-') ? 'provisoire' : 'officielle',
        invoiceIssuedAt: todayISO(),
      };
    }
    const { doc, filename } = buildInvoicePdfDoc({ agency, reservation: updated, vehicle: v, client: c, payments });
    const previewHtml = buildInvoiceHtml({ agency, reservation: updated, vehicle: v, client: c, payments });
    const paidNet = computePaymentTotals(updated.id, payments).paidNet;
    const share = buildShareMessage({
      agency,
      reservation: updated,
      vehicle: v,
      client: c,
      allReservations: reservations,
      paidNet,
      kind: 'facture',
    });
    const ref = updated.invoiceNumber || updated.provisionalInvoiceNumber || updated.code;
    setPreviewDoc({
      title: `Facture ${ref}`,
      filename,
      doc,
      previewHtml,
      share,
    });
  };

  const handlePreviewContract = (r: Reservation) => {
    const v = vehicles.find((x) => x.id === r.vehicleId);
    const c = clients.find((x) => x.id === r.clientId);
    if (!v || !c) return;
    const { doc, filename } = buildContractPdfDoc({ agency, reservation: r, vehicle: v, client: c });
    const previewHtml = buildContractHtml({ agency, reservation: r, vehicle: v, client: c });
    const paidNet = computePaymentTotals(r.id, payments).paidNet;
    const share = buildShareMessage({
      agency,
      reservation: r,
      vehicle: v,
      client: c,
      allReservations: reservations,
      paidNet,
      kind: 'contrat',
    });
    setPreviewDoc({
      title: `Contrat ${r.code}`,
      filename,
      doc,
      previewHtml,
      share,
    });
  };

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim();
    const list = reservations.filter((r) => {
      if (statusFilter === 'archives') {
        if (!r.archived) return false;
      } else {
        if (r.archived) return false;
        if (statusFilter === 'actives') {
          if (r.status === 'annulee') return false;
        } else if (r.status !== statusFilter) return false;
      }
      if (driverFilter === 'avec' && !r.withDriver) return false;
      if (driverFilter === 'sans' && r.withDriver) return false;
      if (!q) return true;
      const v = vehicles.find((x) => x.id === r.vehicleId);
      const c = clients.find((x) => x.id === r.clientId);
      return `${r.code} ${v?.brand || ''} ${v?.model || ''} ${v?.plate || ''} ${c?.fullName || ''}`
        .toLowerCase()
        .includes(q);
    });
    return [...list].sort((a, b) => {
      if (sortBy === 'date_asc') return a.startDate.localeCompare(b.startDate);
      if (sortBy === 'amount_desc') return b.totalAmount - a.totalAmount;
      if (sortBy === 'due_desc') {
        const dueA = Math.max(0, a.totalAmount - computePaymentTotals(a.id, payments).paidNet);
        const dueB = Math.max(0, b.totalAmount - computePaymentTotals(b.id, payments).paidNet);
        return dueB - dueA;
      }
      return b.startDate.localeCompare(a.startDate);
    });
  }, [reservations, vehicles, clients, payments, search, statusFilter, driverFilter, sortBy]);

  const summaryTotals = useMemo(() => {
    return filtered.reduce(
      (acc, r) => {
        const tva = r.taxAmount || 0;
        const ht = Math.max(0, r.totalAmount - tva);
        const paid = computePaymentTotals(r.id, payments).paidNet;
        const due = Math.max(0, r.totalAmount - paid);
        return {
          ht: acc.ht + ht,
          tva: acc.tva + tva,
          ttc: acc.ttc + r.totalAmount,
          paid: acc.paid + paid,
          due: acc.due + due,
        };
      },
      { ht: 0, tva: 0, ttc: 0, paid: 0, due: 0 }
    );
  }, [filtered, payments]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Réservations & États des lieux</h1>
          <p className="text-sm text-slate-500 mt-1">
            Contrôle anti-double réservation, TVA ({agency.tvaEnabled ? `${agency.tvaRate}%` : 'désactivée'}), départ/retour et aperçu PDF.
          </p>
        </div>
        <button
          type="button"
          onClick={openNew}
          className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 rounded-lg bg-[#0D6E5E] text-white text-sm font-medium hover:bg-[#095246] whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Nouvelle réservation</span>
        </button>
      </div>

      {/* Filters & Sort aligned on mobile */}
      <div className="space-y-2.5">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <div className="relative sm:col-span-2">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Réf., plaque, véhicule, client..."
              className="w-full min-h-[42px] pl-9 pr-3 rounded-lg border border-slate-200 bg-white text-sm"
            />
          </div>
          <select
            value={driverFilter}
            onChange={(e) => setDriverFilter(e.target.value as typeof driverFilter)}
            className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 bg-white text-sm"
          >
            <option value="tous">Avec & sans chauffeur</option>
            <option value="avec">Avec chauffeur</option>
            <option value="sans">Sans chauffeur</option>
          </select>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 bg-white text-sm"
          >
            <option value="date_desc">Tri : Départ récent</option>
            <option value="date_asc">Tri : Départ ancien</option>
            <option value="amount_desc">Tri : Montant TTC ↓</option>
            <option value="due_desc">Tri : Reste dû ↓</option>
          </select>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
          {([
            ['actives', 'Actives'],
            ['confirmee', 'Confirmées'],
            ['en_cours', 'En cours'],
            ['terminee', 'Terminées'],
            ['annulee', 'Annulées'],
            ['archives', 'Archives'],
          ] as const).map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setStatusFilter(k)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 cursor-pointer min-h-[34px] ${
                statusFilter === k ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Totals Summary Bar */}
      {filtered.length > 0 && (
        <div className="bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 text-xs">
          <div className="min-w-0">
            <div className="text-slate-500 truncate">Total HT ({filtered.length})</div>
            <div className="font-semibold text-slate-900 tabular-nums whitespace-nowrap mt-0.5">{formatAr(summaryTotals.ht)}</div>
          </div>
          <div className="min-w-0">
            <div className="text-slate-500 truncate">TVA cumulée</div>
            <div className="font-semibold text-slate-900 tabular-nums whitespace-nowrap mt-0.5">{formatAr(summaryTotals.tva)}</div>
          </div>
          <div className="min-w-0">
            <div className="text-slate-500 truncate">Total TTC</div>
            <div className="font-bold text-slate-900 tabular-nums whitespace-nowrap mt-0.5">{formatAr(summaryTotals.ttc)}</div>
          </div>
          <div className="min-w-0">
            <div className="text-slate-500 truncate">Encaissé</div>
            <div className="font-semibold text-[#0D6E5E] tabular-nums whitespace-nowrap mt-0.5">{formatAr(summaryTotals.paid)}</div>
          </div>
          <div className="min-w-0">
            <div className="text-slate-500 truncate">Reste dû</div>
            <div className={`font-semibold tabular-nums whitespace-nowrap mt-0.5 ${summaryTotals.due > 0 ? 'text-amber-700' : 'text-[#0D6E5E]'}`}>
              {formatAr(summaryTotals.due)}
            </div>
          </div>
        </div>
      )}

      {/* List */}
      {filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center space-y-2">
          <CalendarPlus className="w-10 h-10 text-slate-300 mx-auto" />
          <div className="text-base font-medium text-slate-900">Aucune réservation dans cette vue</div>
          <p className="text-sm text-slate-500">Créez une nouvelle réservation ou changez le filtre.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((r) => {
            const v = vehicles.find((x) => x.id === r.vehicleId);
            const c = clients.find((x) => x.id === r.clientId);
            const pay = computePaymentTotals(r.id, payments);
            const due = Math.max(0, r.totalAmount - pay.paidNet);
            const overdue = r.status === 'en_cours' && r.endDate < todayISO();
            const days = daysBetweenInclusive(r.startDate, r.endDate);

            return (
              <div key={r.id} className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                      <span className="font-mono font-medium text-slate-700">{r.code}</span>
                      <span aria-hidden="true">·</span>
                      <span className={overdue ? 'text-red-700 font-semibold' : r.status === 'en_cours' ? 'text-[#0D6E5E] font-semibold' : 'text-slate-700 font-medium'}>
                        {overdue ? 'Retard retour' : RESERVATION_STATUS_LABELS[r.status]}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{r.withDriver ? `Avec chauffeur${r.driverName ? ` (${r.driverName})` : ''}` : 'Sans chauffeur'}</span>
                      {r.conflictStatus === 'detecte' && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-red-700 font-semibold inline-flex items-center gap-1">
                            <AlertTriangle className="w-3.5 h-3.5" /> Conflit détecté
                          </span>
                        </>
                      )}
                      {r.contractSigned && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-[#0D6E5E]">Contrat signé</span>
                        </>
                      )}
                    </div>
                    <h3 className="text-base font-semibold text-slate-900">
                      {v ? `${v.brand} ${v.model}` : 'Véhicule'} — {c?.fullName || 'Client'}
                    </h3>
                    <div className="text-xs text-slate-600 tabular-nums">
                      <span className="font-mono">{v?.plate}</span> · {formatDateFR(r.startDate)} → {formatDateFR(r.endDate)} ({days} j)
                      {r.invoiceStatus !== 'aucune' && (
                        <> · Facture : <span className="font-mono">{r.invoiceNumber || r.provisionalInvoiceNumber}</span>{r.invoiceStatus === 'provisoire' ? ' (prov.)' : ''}</>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-row lg:flex-col items-baseline lg:items-end justify-between gap-1 shrink-0">
                    <div className="text-lg font-bold font-mono tabular-nums text-slate-900">
                      {formatAr(r.totalAmount)}
                    </div>
                    <div className="text-xs text-slate-500 font-mono tabular-nums">
                      {r.taxAmount ? `TVA ${r.taxRate ?? agency.tvaRate}% : ${formatAr(r.taxAmount)} · ` : ''}
                      Payé : {formatAr(pay.paidNet)}
                      {due > 0 ? <span className="text-amber-700 font-medium"> · Reste : {formatAr(due)}</span> : <span className="text-[#0D6E5E]"> · Soldé</span>}
                    </div>
                  </div>
                </div>

                {/* Actions */}
                <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-100">
                  {r.status === 'confirmee' && (
                    <button
                      type="button"
                      onClick={() => openCheckout(r)}
                      className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-lg bg-[#0D6E5E] text-white text-xs font-medium hover:bg-[#095246] cursor-pointer"
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                      <span>Départ (Check-out)</span>
                    </button>
                  )}
                  {r.status === 'en_cours' && (
                    <>
                      <button
                        type="button"
                        onClick={() => openCheckin(r)}
                        className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-lg bg-[#0D6E5E] text-white text-xs font-medium hover:bg-[#095246] cursor-pointer"
                      >
                        <Undo2 className="w-3.5 h-3.5" />
                        <span>Retour (Check-in)</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openExtend(r)}
                        className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-200 text-slate-700 text-xs font-medium hover:bg-slate-50 cursor-pointer"
                      >
                        <CalendarPlus className="w-3.5 h-3.5" />
                        <span>Prolonger</span>
                      </button>
                    </>
                  )}
                  {r.status === 'confirmee' && (
                    <button
                      type="button"
                      onClick={() => openExtend(r)}
                      className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-200 text-slate-700 text-xs font-medium hover:bg-slate-50 cursor-pointer"
                    >
                      <CalendarPlus className="w-3.5 h-3.5" />
                      <span>Prolonger</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onOpenDocuments?.(r.id)}
                    className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-200 text-slate-700 text-xs font-medium hover:bg-slate-50 cursor-pointer"
                  >
                    <FileSignature className="w-3.5 h-3.5" />
                    <span>{r.contractSigned ? 'Signatures / Docs' : 'Signer'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handlePreviewContract(r)}
                    className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-200 text-slate-700 text-xs font-medium hover:bg-slate-50 cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Contrat PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handlePreviewInvoice(r)}
                    className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-200 text-slate-700 text-xs font-medium hover:bg-slate-50 cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Facture PDF</span>
                  </button>
                  {r.status === 'confirmee' && (
                    <button
                      type="button"
                      onClick={() => saveReservation({ ...r, status: 'annulee' })}
                      className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-lg border border-red-200 text-red-700 text-xs font-medium hover:bg-red-50 cursor-pointer ml-auto"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Annuler</span>
                    </button>
                  )}
                  {isAdmin && (r.status === 'terminee' || r.status === 'annulee') && (
                    <button
                      type="button"
                      onClick={() => saveReservation({ ...r, archived: !r.archived })}
                      className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-200 text-slate-500 text-xs font-medium hover:bg-slate-50 cursor-pointer ml-auto"
                    >
                      <Archive className="w-3.5 h-3.5" />
                      <span>{r.archived ? 'Restaurer' : 'Archiver'}</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* New Reservation Modal */}
      <Modal
        open={showNewModal}
        onClose={() => setShowNewModal(false)}
        title="Nouvelle réservation"
        subtitle="Vérification automatique anti-double réservation et calcul TVA."
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1 text-xs font-medium text-slate-700">
              <span>Véhicule *</span>
              <select
                required
                value={form.vehicleId}
                onChange={(e) => setForm({ ...form, vehicleId: e.target.value })}
                className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 text-sm bg-white"
              >
                <option value="">Choisir...</option>
                {vehicles.filter((v) => !v.archived).map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.brand} {v.model} ({v.plate}) — {formatAr(v.dailyRate)}/j
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1 text-xs font-medium text-slate-700">
              <span>Client *</span>
              <select
                required
                value={form.clientId}
                onChange={(e) => setForm({ ...form, clientId: e.target.value })}
                className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 text-sm bg-white"
              >
                <option value="">Choisir...</option>
                {clients.filter((c) => !c.archived).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.fullName} ({c.idType} {c.idNumber})
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1 text-xs font-medium text-slate-700">
              <span>Date départ *</span>
              <input
                type="date"
                required
                value={form.startDate}
                onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 text-sm"
              />
            </label>
            <label className="block space-y-1 text-xs font-medium text-slate-700">
              <span>Date retour *</span>
              <input
                type="date"
                required
                value={form.endDate}
                onChange={(e) => setForm({ ...form, endDate: e.target.value })}
                className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 text-sm"
              />
            </label>
          </div>

          <div className="flex items-center justify-between gap-4 p-3.5 rounded-xl bg-slate-50 border border-slate-100">
            <label className="flex items-center gap-2.5 text-sm font-medium text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={form.withDriver}
                onChange={(e) => setForm({ ...form, withDriver: e.target.checked })}
                className="w-4 h-4 accent-[#0D6E5E]"
              />
              <span>Avec chauffeur ({formatAr(selectedVehicle?.driverRate || 0)}/jour)</span>
            </label>
          </div>

          {form.withDriver && (
            <div className="space-y-3">
              {drivers.filter((d) => d.status === 'actif').length > 0 && (
                <label className="block space-y-1 text-xs font-medium text-slate-700">
                  <span>Sélectionner un chauffeur enregistré</span>
                  <select
                    value={form.driverId}
                    onChange={(e) => {
                      const d = drivers.find((x) => x.id === e.target.value);
                      setForm({
                        ...form,
                        driverId: e.target.value,
                        driverName: d ? d.fullName : form.driverName,
                      });
                    }}
                    className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 text-sm bg-white"
                  >
                    <option value="">-- Chauffeur externe / saisie libre --</option>
                    {drivers
                      .filter((d) => d.status === 'actif')
                      .map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.fullName} ({d.phone})
                        </option>
                      ))}
                  </select>
                </label>
              )}
              <label className="block space-y-1 text-xs font-medium text-slate-700">
                <span>Nom du chauffeur affecté</span>
                <input
                  value={form.driverName}
                  onChange={(e) => setForm({ ...form, driverName: e.target.value })}
                  className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 text-sm"
                  placeholder="ex. Tovo Rakotomalala"
                />
              </label>
            </div>
          )}

          <label className="block space-y-1 text-xs font-medium text-slate-700">
            <span>Remise éventuelle (Ar)</span>
            <input
              type="number"
              min={0}
              step={10000}
              value={form.discount}
              onChange={(e) => setForm({ ...form, discount: Number(e.target.value) })}
              className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 text-sm font-mono"
            />
          </label>

          {overlapErrors.length > 0 && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <strong>Double réservation détectée :</strong> chevauchement avec {overlapErrors.map((x) => `${x.code} (${formatDateFR(x.startDate)}→${formatDateFR(x.endDate)})`).join(', ')}.
              </div>
            </div>
          )}
          {maintenanceBlocks.length > 0 && (
            <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <strong>Véhicule en maintenance :</strong> {maintenanceBlocks[0].title} jusqu’au {formatDateFR(maintenanceBlocks[0].endDate)}.
              </div>
            </div>
          )}
          {selectedVehicle && overlapErrors.length === 0 && maintenanceBlocks.length === 0 && (
            <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-[#0D6E5E] flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Véhicule disponible sur les {newPricing.days} jour(s) sélectionnés.</span>
            </div>
          )}

          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1 text-xs">
            <div className="flex justify-between text-slate-600">
              <span>Sous-total HT ({newPricing.days} j)</span>
              <span className="font-mono tabular-nums">{formatAr(newPricing.totalHT)}</span>
            </div>
            {agency.tvaEnabled && (
              <div className="flex justify-between text-slate-600">
                <span>TVA ({newPricing.taxRate}%)</span>
                <span className="font-mono tabular-nums">{formatAr(newPricing.taxAmount)}</span>
              </div>
            )}
            <div className="flex justify-between text-sm font-bold text-slate-900 pt-1.5 border-t border-slate-200">
              <span>Total TTC · Caution : {formatAr(selectedVehicle?.depositAmount || 0)}</span>
              <span className="font-mono tabular-nums">{formatAr(newPricing.totalAmount)}</span>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button type="button" onClick={() => setShowNewModal(false)} className="min-h-[44px] px-4 rounded-lg border border-slate-200 text-sm cursor-pointer">
              Annuler
            </button>
            <button
              type="submit"
              disabled={overlapErrors.length > 0 || maintenanceBlocks.length > 0}
              className="min-h-[44px] px-5 rounded-lg bg-[#0D6E5E] text-white text-sm font-medium hover:bg-[#095246] disabled:opacity-50 cursor-pointer"
            >
              Confirmer la réservation
            </button>
          </div>
        </form>
      </Modal>

      {/* Extend Modal */}
      <Modal
        open={!!extendTarget}
        onClose={() => setExtendTarget(null)}
        title={`Prolonger ${extendTarget?.code || ''}`}
        subtitle={extendTarget ? `Retour actuel : ${formatDateFR(extendTarget.endDate)}` : ''}
        size="md"
      >
        {extendTarget && (
          <form onSubmit={handleConfirmExtend} className="space-y-4">
            <label className="block space-y-1 text-xs font-medium text-slate-700">
              <span>Nouvelle date de retour *</span>
              <input
                type="date"
                required
                min={addDaysISO(extendTarget.endDate, 1)}
                value={extendEndDate}
                onChange={(e) => setExtendEndDate(e.target.value)}
                className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 text-sm"
              />
            </label>
            {extendOverlaps.length > 0 && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
                Conflit détecté avec {extendOverlaps[0].code} ({formatDateFR(extendOverlaps[0].startDate)} → {formatDateFR(extendOverlaps[0].endDate)}).
              </div>
            )}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setExtendTarget(null)} className="min-h-[44px] px-4 rounded-lg border border-slate-200 text-sm cursor-pointer">
                Annuler
              </button>
              <button
                type="submit"
                disabled={extendOverlaps.length > 0}
                className="min-h-[44px] px-5 rounded-lg bg-[#0D6E5E] text-white text-sm font-medium disabled:opacity-50 cursor-pointer"
              >
                Valider la prolongation
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Check-out Modal */}
      <Modal
        open={!!checkoutTarget}
        onClose={() => setCheckoutTarget(null)}
        title={`Départ (Check-out) — ${checkoutTarget?.code || ''}`}
        subtitle="Relevez le kilométrage, le carburant et l’état général avant remise des clés."
        size="md"
      >
        <form onSubmit={handleConfirmCheckout} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <label className="block space-y-1 text-xs font-medium text-slate-700">
              <span>Kilométrage départ</span>
              <input
                type="number"
                min={0}
                required
                value={checkoutForm.checkoutKm}
                onChange={(e) => setCheckoutForm({ ...checkoutForm, checkoutKm: Number(e.target.value) })}
                className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 text-sm font-mono"
              />
            </label>
            <label className="block space-y-1 text-xs font-medium text-slate-700">
              <span>Carburant départ</span>
              <select
                value={checkoutForm.checkoutFuel}
                onChange={(e) => setCheckoutForm({ ...checkoutForm, checkoutFuel: e.target.value })}
                className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 text-sm bg-white"
              >
                {FUEL_LEVELS.map((l) => (
                  <option key={l} value={l}>{l}</option>
                ))}
              </select>
            </label>
          </div>
          <label className="block space-y-1 text-xs font-medium text-slate-700">
            <span>État carrosserie, rayures & accessoires</span>
            <textarea
              rows={3}
              value={checkoutForm.checkoutNotes}
              onChange={(e) => setCheckoutForm({ ...checkoutForm, checkoutNotes: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
              placeholder="Roue de secours OK, cric OK, rayure pare-choc avant gauche..."
            />
          </label>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setCheckoutTarget(null)} className="min-h-[44px] px-4 rounded-lg border border-slate-200 text-sm cursor-pointer">
              Annuler
            </button>
            <button type="submit" className="min-h-[44px] px-5 rounded-lg bg-[#0D6E5E] text-white text-sm font-medium cursor-pointer">
              Valider le départ
            </button>
          </div>
        </form>
      </Modal>

      {/* Check-in Modal */}
      <Modal
        open={!!checkinTarget}
        onClose={() => setCheckinTarget(null)}
        title={`Retour (Check-in) — ${checkinTarget?.code || ''}`}
        subtitle="Les frais de retard, carburant manquant et TVA sont calculés automatiquement."
      >
        {checkinTarget && (
          <form onSubmit={handleConfirmCheckin} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block space-y-1 text-xs font-medium text-slate-700">
                <span>Kilométrage retour (départ : {checkinTarget.checkoutKm ?? 0} km)</span>
                <input
                  type="number"
                  min={checkinTarget.checkoutKm ?? 0}
                  required
                  value={checkinForm.checkinKm}
                  onChange={(e) => setCheckinForm({ ...checkinForm, checkinKm: Number(e.target.value) })}
                  className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 text-sm font-mono"
                />
              </label>
              <label className="block space-y-1 text-xs font-medium text-slate-700">
                <span>Carburant retour (départ : {checkinTarget.checkoutFuel || 'Plein'})</span>
                <select
                  value={checkinForm.checkinFuel}
                  onChange={(e) => handleFuelChange(e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 text-sm bg-white"
                >
                  {FUEL_LEVELS.map((l) => (
                    <option key={l} value={l}>{l}</option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1 text-xs font-medium text-slate-700">
                <span>Heures de retard ({formatAr(agency.lateFeePerHour)}/h)</span>
                <input
                  type="number"
                  min={0}
                  value={checkinForm.lateHours}
                  onChange={(e) => setCheckinForm({ ...checkinForm, lateHours: Number(e.target.value) })}
                  className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 text-sm font-mono"
                />
              </label>
              <label className="block space-y-1 text-xs font-medium text-slate-700">
                <span>Frais carburant manquant (Ar)</span>
                <input
                  type="number"
                  min={0}
                  step={5000}
                  value={checkinForm.fuelFee}
                  onChange={(e) => setCheckinForm({ ...checkinForm, fuelFee: Number(e.target.value) })}
                  className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 text-sm font-mono"
                />
              </label>
              <label className="block space-y-1 text-xs font-medium text-slate-700 sm:col-span-2">
                <span>Dégâts / frais de remise en état (Ar)</span>
                <input
                  type="number"
                  min={0}
                  step={10000}
                  value={checkinForm.damageFee}
                  onChange={(e) => setCheckinForm({ ...checkinForm, damageFee: Number(e.target.value) })}
                  className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 text-sm font-mono"
                />
              </label>
            </div>
            <label className="block space-y-1 text-xs font-medium text-slate-700">
              <span>Observations au retour</span>
              <textarea
                rows={3}
                value={checkinForm.checkinNotes}
                onChange={(e) => setCheckinForm({ ...checkinForm, checkinNotes: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                placeholder="Dégâts constatés, état intérieur, restitution caution..."
              />
            </label>
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm flex items-center justify-between">
              <span className="text-slate-600">Nouveau total TTC</span>
              <span className="font-mono font-bold text-slate-900 tabular-nums">
                {formatAr(
                  computeReservationPricing({
                    startDate: checkinTarget.startDate,
                    endDate: checkinTarget.endDate,
                    withDriver: checkinTarget.withDriver,
                    dailyRate: checkinTarget.dailyRate,
                    driverRate: checkinTarget.driverRate,
                    lateFee: checkinForm.lateHours * agency.lateFeePerHour,
                    fuelFee: checkinForm.fuelFee,
                    damageFee: checkinForm.damageFee,
                    discount: checkinTarget.discount,
                    taxRate: checkinTarget.taxRate ?? activeTvaRate,
                  }).totalAmount
                )}
              </span>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setCheckinTarget(null)} className="min-h-[44px] px-4 rounded-lg border border-slate-200 text-sm cursor-pointer">
                Annuler
              </button>
              <button type="submit" className="min-h-[44px] px-5 rounded-lg bg-[#0D6E5E] text-white text-sm font-medium cursor-pointer">
                Clôturer la location
              </button>
            </div>
          </form>
        )}
      </Modal>

      <PdfPreviewModal
        open={!!previewDoc}
        onClose={() => setPreviewDoc(null)}
        title={previewDoc?.title || ''}
        doc={previewDoc?.doc || null}
        previewHtml={previewDoc?.previewHtml || ''}
        filename={previewDoc?.filename || 'facture.pdf'}
        share={previewDoc?.share || null}
        onCopied={() => pushToast('Texte d’envoi copié.', 'success')}
        onNotify={(msg, type) => pushToast(msg, type)}
      />
    </div>
  );
};
