import React, { useMemo, useState } from 'react';
import { CheckCircle2, Lock, Plus, Search, Trash2, Wrench } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { formatAr, formatDateFR, generateId, todayISO } from '../lib/format';
import type { MaintenanceCategory, MaintenanceRecord, MaintenanceStatus } from '../types';
import { Modal } from './ui/Modal';

const CATEGORY_LABELS: Record<MaintenanceCategory, string> = {
  vidange: 'Vidange & filtres',
  pneus: 'Pneus',
  freins: 'Freins',
  mecanique: 'Mécanique',
  carrosserie: 'Carrosserie',
  visite_technique: 'Visite technique',
  assurance: 'Assurance',
  autre: 'Autre',
};

const STATUS_LABELS: Record<MaintenanceStatus, string> = {
  planifiee: 'Planifiée',
  en_cours: 'En cours',
  terminee: 'Terminée',
};

export const MaintenanceView: React.FC = () => {
  const { maintenance, vehicles, saveMaintenance, deleteMaintenance, isAdmin, pushToast } = useApp();

  const [search, setSearch] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<MaintenanceRecord | null>(null);

  const [form, setForm] = useState({
    vehicleId: '',
    title: '',
    category: 'vidange' as MaintenanceCategory,
    provider: '',
    startDate: todayISO(),
    endDate: todayISO(),
    cost: 0,
    mileageAtService: 0,
    blockVehicle: true,
    status: 'en_cours' as MaintenanceStatus,
    notes: '',
  });

  const openNew = () => {
    const first = vehicles.find((v) => !v.archived) || vehicles[0];
    setEditing(null);
    setForm({
      vehicleId: first?.id || '',
      title: '',
      category: 'vidange',
      provider: '',
      startDate: todayISO(),
      endDate: todayISO(),
      cost: 0,
      mileageAtService: first?.mileage || 0,
      blockVehicle: true,
      status: 'en_cours',
      notes: '',
    });
    setShowModal(true);
  };

  const openEdit = (m: MaintenanceRecord) => {
    setEditing(m);
    setForm({
      vehicleId: m.vehicleId,
      title: m.title,
      category: m.category,
      provider: m.provider || '',
      startDate: m.startDate,
      endDate: m.endDate,
      cost: m.cost,
      mileageAtService: m.mileageAtService || 0,
      blockVehicle: m.blockVehicle,
      status: m.status,
      notes: m.notes || '',
    });
    setShowModal(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.vehicleId || !form.title.trim()) {
      pushToast('Véhicule et intitulé requis.', 'warning');
      return;
    }
    await saveMaintenance({
      id: editing?.id || generateId('mnt'),
      ...form,
      title: form.title.trim(),
      provider: form.provider.trim(),
      notes: form.notes.trim(),
    });
    setShowModal(false);
  };

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim();
    return maintenance
      .filter((m) => {
        if (!q) return true;
        const v = vehicles.find((x) => x.id === m.vehicleId);
        return `${m.title} ${m.provider || ''} ${v?.plate || ''} ${v?.model || ''}`.toLowerCase().includes(q);
      })
      .sort((a, b) => b.startDate.localeCompare(a.startDate));
  }, [maintenance, vehicles, search]);

  const totalCost = useMemo(() => maintenance.reduce((a, m) => a + m.cost, 0), [maintenance]);
  const activeBlocked = useMemo(
    () => maintenance.filter((m) => m.blockVehicle && m.status !== 'terminee').length,
    [maintenance]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Maintenance & Réparations</h1>
          <p className="text-sm text-slate-500 mt-1">
            Coût cumulé : <span className="font-mono font-medium text-slate-800">{formatAr(totalCost)}</span> · {activeBlocked} véhicule(s) bloqué(s) automatiquement.
          </p>
        </div>
        <button
          type="button"
          onClick={openNew}
          className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-lg bg-[#0D6E5E] text-white text-sm font-medium hover:bg-[#095246] whitespace-nowrap cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Nouvelle intervention</span>
        </button>
      </div>

      <div className="relative max-w-md">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Rechercher intervention, garage, plaque..."
          className="w-full min-h-[42px] pl-9 pr-3 rounded-lg border border-slate-200 bg-white text-sm"
        />
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
          <Wrench className="w-10 h-10 text-slate-300 mx-auto mb-2" />
          <div className="text-base font-medium text-slate-900">Aucune intervention enregistrée</div>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((m) => {
            const v = vehicles.find((x) => x.id === m.vehicleId);
            return (
              <div key={m.id} className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                    <span>{CATEGORY_LABELS[m.category]}</span>
                    <span aria-hidden="true">·</span>
                    <span className={m.status === 'terminee' ? 'text-[#0D6E5E] font-medium' : 'text-amber-700 font-semibold'}>
                      {STATUS_LABELS[m.status]}
                    </span>
                    {m.blockVehicle && m.status !== 'terminee' && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1 text-red-700 font-medium">
                          <Lock className="w-3 h-3" /> Véhicule bloqué
                        </span>
                      </>
                    )}
                  </div>
                  <h3 className="text-base font-semibold text-slate-900">{m.title}</h3>
                  <div className="text-xs text-slate-600 tabular-nums">
                    {v ? `${v.brand} ${v.model} (${v.plate})` : 'Véhicule'} · {formatDateFR(m.startDate)} → {formatDateFR(m.endDate)}
                    {m.provider ? ` · ${m.provider}` : ''}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3 shrink-0">
                  <div className="text-base font-bold font-mono tabular-nums text-slate-900">
                    {formatAr(m.cost)}
                  </div>
                  {m.status !== 'terminee' && (
                    <button
                      type="button"
                      onClick={() => saveMaintenance({ ...m, status: 'terminee' })}
                      className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-lg bg-[#0D6E5E] text-white text-xs font-medium cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Terminer</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => openEdit(m)}
                    className="min-h-[38px] px-3 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    Modifier
                  </button>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => deleteMaintenance(m.id)}
                      className="p-2 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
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

      <Modal open={showModal} onClose={() => setShowModal(false)} title={editing ? 'Modifier l’intervention' : 'Nouvelle maintenance'}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1 text-xs font-medium text-slate-700">
              <span>Véhicule *</span>
              <select
                required
                value={form.vehicleId}
                onChange={(e) => setForm({ ...form, vehicleId: e.target.value })}
                className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 text-sm bg-white"
              >
                {vehicles.filter((v) => !v.archived).map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.brand} {v.model} ({v.plate})
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1 text-xs font-medium text-slate-700">
              <span>Catégorie</span>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value as MaintenanceCategory })}
                className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 text-sm bg-white"
              >
                {Object.entries(CATEGORY_LABELS).map(([k, l]) => (
                  <option key={k} value={k}>{l}</option>
                ))}
              </select>
            </label>
            <label className="block space-y-1 text-xs font-medium text-slate-700 sm:col-span-2">
              <span>Intitulé *</span>
              <input
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 text-sm"
                placeholder="ex. Remplacement plaquettes de frein avant"
              />
            </label>
            <label className="block space-y-1 text-xs font-medium text-slate-700">
              <span>Début</span>
              <input
                type="date"
                value={form.startDate}
                onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 text-sm"
              />
            </label>
            <label className="block space-y-1 text-xs font-medium text-slate-700">
              <span>Fin prévue</span>
              <input
                type="date"
                value={form.endDate}
                onChange={(e) => setForm({ ...form, endDate: e.target.value })}
                className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 text-sm"
              />
            </label>
            <label className="block space-y-1 text-xs font-medium text-slate-700">
              <span>Coût (Ar)</span>
              <input
                type="number"
                min={0}
                step={5000}
                value={form.cost}
                onChange={(e) => setForm({ ...form, cost: Number(e.target.value) })}
                className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 text-sm font-mono"
              />
            </label>
            <label className="block space-y-1 text-xs font-medium text-slate-700">
              <span>Kilométrage</span>
              <input
                type="number"
                min={0}
                value={form.mileageAtService}
                onChange={(e) => setForm({ ...form, mileageAtService: Number(e.target.value) })}
                className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 text-sm font-mono"
              />
            </label>
            <label className="block space-y-1 text-xs font-medium text-slate-700">
              <span>Garage / Prestataire</span>
              <input
                value={form.provider}
                onChange={(e) => setForm({ ...form, provider: e.target.value })}
                className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 text-sm"
              />
            </label>
            <label className="block space-y-1 text-xs font-medium text-slate-700">
              <span>Statut</span>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value as MaintenanceStatus })}
                className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 text-sm bg-white"
              >
                <option value="planifiee">Planifiée</option>
                <option value="en_cours">En cours</option>
                <option value="terminee">Terminée</option>
              </select>
            </label>
          </div>
          <label className="flex items-center gap-2.5 p-3 rounded-lg bg-slate-50 border border-slate-100 text-sm text-slate-800 cursor-pointer">
            <input
              type="checkbox"
              checked={form.blockVehicle}
              onChange={(e) => setForm({ ...form, blockVehicle: e.target.checked })}
              className="w-4 h-4 accent-[#0D6E5E]"
            />
            <span>Bloquer automatiquement le véhicule dans le planning et les réservations</span>
          </label>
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
            <button type="button" onClick={() => setShowModal(false)} className="min-h-[44px] px-4 rounded-lg border border-slate-200 text-sm cursor-pointer">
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
