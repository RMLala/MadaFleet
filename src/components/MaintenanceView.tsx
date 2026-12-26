import React, { useMemo, useState } from 'react';
import { CheckCircle2, Lock, Plus, Search, Tags, Trash2, Wrench, Pencil, Check, X } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { formatAr, formatDateFR, generateId, todayISO } from '../lib/format';
import { DEFAULT_MAINTENANCE_CATEGORIES, type MaintenanceRecord, type MaintenanceStatus } from '../types';
import { KpiCard } from './ui/KpiCard';
import { Modal } from './ui/Modal';

const STATUS_LABELS: Record<MaintenanceStatus, string> = {
  planifiee: 'Planifiée',
  en_cours: 'En cours',
  terminee: 'Terminée',
};

export const MaintenanceView: React.FC = () => {
  const {
    agency,
    maintenance,
    vehicles,
    saveMaintenance,
    deleteMaintenance,
    updateMaintenanceCategories,
    isAdmin,
    pushToast,
  } = useApp();

  const categories =
    agency.maintenanceCategories && agency.maintenanceCategories.length > 0
      ? agency.maintenanceCategories
      : DEFAULT_MAINTENANCE_CATEGORIES;

  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState<string>('toutes');
  const [statusFilter, setStatusFilter] = useState<'tous' | MaintenanceStatus>('tous');
  const [sortBy, setSortBy] = useState<'date_desc' | 'date_asc' | 'cost_desc' | 'cost_asc'>('date_desc');

  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<MaintenanceRecord | null>(null);

  // Category manager modal state
  const [showCatModal, setShowCatModal] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [editingCatIdx, setEditingCatIdx] = useState<number | null>(null);
  const [editingCatValue, setEditingCatValue] = useState('');

  const [form, setForm] = useState({
    vehicleId: '',
    title: '',
    category: categories[0] || 'Autre',
    provider: '',
    startDate: todayISO(),
    endDate: todayISO(),
    cost: 0,
    paid: true,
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
      category: categories[0] || 'Autre',
      provider: '',
      startDate: todayISO(),
      endDate: todayISO(),
      cost: 0,
      paid: true,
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
      paid: m.paid !== false,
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

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const val = newCatName.trim();
    if (!val) return;
    if (categories.some((c) => c.toLowerCase() === val.toLowerCase())) {
      pushToast('Cette catégorie existe déjà.', 'warning');
      return;
    }
    await updateMaintenanceCategories([...categories, val]);
    setNewCatName('');
  };

  const handleRenameCategory = async (idx: number) => {
    const val = editingCatValue.trim();
    if (!val) return;
    const oldName = categories[idx];
    const next = categories.map((c, i) => (i === idx ? val : c));
    await updateMaintenanceCategories(next);
    // Keep existing records in sync with renamed category
    for (const m of maintenance) {
      if (m.category === oldName) {
        await saveMaintenance({ ...m, category: val });
      }
    }
    setEditingCatIdx(null);
  };

  const handleDeleteCategory = async (cat: string) => {
    if (categories.length <= 1) {
      pushToast('Conservez au moins une catégorie.', 'warning');
      return;
    }
    await updateMaintenanceCategories(categories.filter((c) => c !== cat));
  };

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim();
    const list = maintenance.filter((m) => {
      if (catFilter !== 'toutes' && m.category !== catFilter) return false;
      if (statusFilter !== 'tous' && m.status !== statusFilter) return false;
      if (!q) return true;
      const v = vehicles.find((x) => x.id === m.vehicleId);
      return `${m.title} ${m.category} ${m.provider || ''} ${v?.plate || ''} ${v?.model || ''}`.toLowerCase().includes(q);
    });
    return [...list].sort((a, b) => {
      if (sortBy === 'date_asc') return a.startDate.localeCompare(b.startDate);
      if (sortBy === 'cost_desc') return b.cost - a.cost;
      if (sortBy === 'cost_asc') return a.cost - b.cost;
      return b.startDate.localeCompare(a.startDate);
    });
  }, [maintenance, vehicles, search, catFilter, statusFilter, sortBy]);

  const totalCost = useMemo(() => filtered.reduce((a, m) => a + m.cost, 0), [filtered]);
  const unpaidTotal = useMemo(
    () => filtered.filter((m) => m.paid === false).reduce((a, m) => a + m.cost, 0),
    [filtered]
  );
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
            Coût affiché : <span className="font-mono font-medium text-slate-800">{formatAr(totalCost)}</span>
            {unpaidTotal > 0 ? ` · Impayé : ${formatAr(unpaidTotal)}` : ''} · {activeBlocked} véhicule(s) bloqué(s).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowCatModal(true)}
            className="inline-flex items-center gap-2 min-h-[44px] px-3.5 rounded-lg border border-slate-200 bg-white text-slate-700 text-sm font-medium hover:bg-slate-50 whitespace-nowrap cursor-pointer"
          >
            <Tags className="w-4 h-4" />
            <span>Gérer les catégories</span>
          </button>
          <button
            type="button"
            onClick={openNew}
            className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-lg bg-[#0D6E5E] text-white text-sm font-medium hover:bg-[#095246] whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Nouvelle intervention</span>
          </button>
        </div>
      </div>

      {/* Aligned KPI summary strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-stretch">
        <KpiCard
          label="Coût atelier affiché"
          value={formatAr(totalCost)}
          formula="Somme des coûts des interventions correspondant aux filtres actifs."
          subtext={`${filtered.length} intervention(s)`}
        />
        <KpiCard
          label="Impayés atelier"
          value={formatAr(unpaidTotal)}
          formula="Somme des interventions affichées marquées comme non payées (dette)."
          valueTone={unpaidTotal > 0 ? 'danger' : 'default'}
          subtext={unpaidTotal > 0 ? 'À régler' : 'Tout est payé'}
        />
        <KpiCard
          label="Véhicules bloqués"
          value={String(activeBlocked)}
          formula="Interventions non terminées avec l’option « Bloquer le véhicule » activée."
          valueTone={activeBlocked > 0 ? 'warning' : 'primary'}
          subtext="Indisponibles à la location"
        />
      </div>

      {/* Aligned mobile filter & sort bar */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Intervention, garage, plaque..."
            className="w-full min-h-[42px] pl-9 pr-3 rounded-lg border border-slate-200 bg-white text-sm"
          />
        </div>
        <select
          value={catFilter}
          onChange={(e) => setCatFilter(e.target.value)}
          className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 bg-white text-sm"
        >
          <option value="toutes">Toutes catégories</option>
          {categories.map((cat) => (
            <option key={cat} value={cat}>{cat}</option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'tous' | MaintenanceStatus)}
          className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 bg-white text-sm"
        >
          <option value="tous">Tous statuts</option>
          <option value="planifiee">Planifiée</option>
          <option value="en_cours">En cours</option>
          <option value="terminee">Terminée</option>
        </select>
        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
          className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 bg-white text-sm"
        >
          <option value="date_desc">Tri : Plus récent</option>
          <option value="date_asc">Tri : Plus ancien</option>
          <option value="cost_desc">Tri : Coût décroissant</option>
          <option value="cost_asc">Tri : Coût croissant</option>
        </select>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
          <Wrench className="w-10 h-10 text-slate-300 mx-auto mb-2" />
          <div className="text-base font-medium text-slate-900">Aucune intervention trouvée</div>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((m) => {
            const v = vehicles.find((x) => x.id === m.vehicleId);
            return (
              <div
                key={m.id}
                className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                    <span className="font-medium text-slate-700">{m.category}</span>
                    <span aria-hidden="true">·</span>
                    <span className={m.status === 'terminee' ? 'text-[#0D6E5E] font-medium' : 'text-amber-700 font-semibold'}>
                      {STATUS_LABELS[m.status]}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className={m.paid === false ? 'text-red-700 font-medium' : 'text-slate-600'}>
                      {m.paid === false ? 'Impayée (dette)' : 'Payée'}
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

          {/* Total général summary row */}
          <div className="bg-slate-50 border-2 border-slate-200 rounded-xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-600">
              Total général ({filtered.length} intervention{filtered.length > 1 ? 's' : ''})
            </span>
            <div className="flex flex-wrap items-center gap-4 text-sm font-mono tabular-nums">
              {unpaidTotal > 0 && (
                <span className="text-red-700 font-medium">Impayé : {formatAr(unpaidTotal)}</span>
              )}
              <span className="font-bold text-slate-900">{formatAr(totalCost)}</span>
            </div>
          </div>
        </div>
      )}

      {/* Intervention modal */}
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
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 text-sm bg-white"
              >
                {categories.map((cat) => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
                {!categories.includes(form.category) && (
                  <option value={form.category}>{form.category}</option>
                )}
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

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <label className="flex items-center gap-2.5 p-3 rounded-lg bg-slate-50 border border-slate-100 text-xs font-medium text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={form.blockVehicle}
                onChange={(e) => setForm({ ...form, blockVehicle: e.target.checked })}
                className="w-4 h-4 accent-[#0D6E5E] shrink-0"
              />
              <span>Bloquer le véhicule dans le planning</span>
            </label>
            <label className="flex items-center gap-2.5 p-3 rounded-lg bg-slate-50 border border-slate-100 text-xs font-medium text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={form.paid}
                onChange={(e) => setForm({ ...form, paid: e.target.checked })}
                className="w-4 h-4 accent-[#0D6E5E] shrink-0"
              />
              <span>Intervention payée (décaissement)</span>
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
            <button type="button" onClick={() => setShowModal(false)} className="min-h-[44px] px-4 rounded-lg border border-slate-200 text-sm cursor-pointer">
              Annuler
            </button>
            <button type="submit" className="min-h-[44px] px-5 rounded-lg bg-[#0D6E5E] text-white text-sm font-medium cursor-pointer">
              Enregistrer
            </button>
          </div>
        </form>
      </Modal>

      {/* Manage Categories Modal */}
      <Modal
        open={showCatModal}
        onClose={() => {
          setShowCatModal(false);
          setEditingCatIdx(null);
        }}
        title="Catégories de maintenance"
        subtitle="Ajoutez, renommez ou supprimez librement les catégories d’atelier."
        size="md"
      >
        <div className="space-y-4">
          <form onSubmit={handleAddCategory} className="flex gap-2">
            <input
              type="text"
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
              placeholder="Nouvelle catégorie (ex. Climatisation)"
              className="flex-1 min-h-[42px] px-3 rounded-lg border border-slate-200 text-sm"
            />
            <button
              type="submit"
              className="min-h-[42px] px-4 rounded-lg bg-[#0D6E5E] text-white text-sm font-medium cursor-pointer shrink-0"
            >
              Ajouter
            </button>
          </form>

          <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl max-h-72 overflow-y-auto">
            {categories.map((cat, idx) => (
              <div key={`${cat}_${idx}`} className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                {editingCatIdx === idx ? (
                  <div className="flex-1 flex items-center gap-2">
                    <input
                      autoFocus
                      value={editingCatValue}
                      onChange={(e) => setEditingCatValue(e.target.value)}
                      className="flex-1 min-h-[36px] px-2.5 rounded-lg border border-[#0D6E5E] text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => handleRenameCategory(idx)}
                      className="p-2 rounded-lg bg-[#0D6E5E] text-white cursor-pointer"
                      aria-label="Valider"
                    >
                      <Check className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingCatIdx(null)}
                      className="p-2 rounded-lg border border-slate-200 text-slate-500 cursor-pointer"
                      aria-label="Annuler"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <>
                    <span className="text-sm text-slate-800 font-medium truncate">{cat}</span>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingCatIdx(idx);
                          setEditingCatValue(cat);
                        }}
                        className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
                        aria-label="Renommer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteCategory(cat)}
                        className="p-2 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                        aria-label="Supprimer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </>
                )}
              </div>
            ))}
          </div>
        </div>
      </Modal>
    </div>
  );
};
