import React, { useMemo, useState } from 'react';
import { Archive, Car, Edit2, Plus, Search, Trash2, Upload } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import {
  compressImageToDataUrl,
  daysUntil,
  formatAr,
  formatDateFR,
  formatNumber,
  generateId,
  todayISO,
  VEHICLE_STATUS_LABELS,
} from '../lib/format';
import { ASSET_IMAGES, type FuelType, type TransmissionType, type Vehicle, type VehicleCategory, type VehicleStatus } from '../types';
import { Modal } from './ui/Modal';

const CATEGORIES: VehicleCategory[] = ['4x4', 'SUV', 'Berline', 'Minibus', 'Citadine', 'Pick-up'];

export const VehiclesView: React.FC = () => {
  const { vehicles, reservations, maintenance, saveVehicle, deleteVehicle, isAdmin, pushToast } = useApp();

  const [queryText, setQueryText] = useState('');
  const [statusFilter, setStatusFilter] = useState<'tous' | VehicleStatus | 'archives'>('tous');
  const [categoryFilter, setCategoryFilter] = useState<'toutes' | VehicleCategory>('toutes');
  const [sortBy, setSortBy] = useState<'brand' | 'rate_asc' | 'rate_desc' | 'mileage' | 'insurance' | 'inspection'>('brand');
  const [editing, setEditing] = useState<Vehicle | null>(null);
  const [showModal, setShowModal] = useState(false);

  const [form, setForm] = useState({
    brand: '',
    model: '',
    year: new Date().getFullYear(),
    plate: '',
    category: '4x4' as VehicleCategory,
    transmission: 'Manuelle' as TransmissionType,
    fuelType: 'Diesel' as FuelType,
    seats: 5,
    color: '',
    dailyRate: 300000,
    driverRate: 70000,
    depositAmount: 1000000,
    mileage: 0,
    nextServiceMileage: 10000,
    insuranceExpiry: todayISO(),
    inspectionExpiry: todayISO(),
    status: 'disponible' as VehicleStatus,
    photoUrl: '',
    notes: '',
  });

  const openNew = () => {
    setEditing(null);
    setForm({
      brand: '',
      model: '',
      year: new Date().getFullYear(),
      plate: '',
      category: '4x4',
      transmission: 'Manuelle',
      fuelType: 'Diesel',
      seats: 5,
      color: 'Blanc',
      dailyRate: 300000,
      driverRate: 70000,
      depositAmount: 1000000,
      mileage: 0,
      nextServiceMileage: 10000,
      insuranceExpiry: todayISO(),
      inspectionExpiry: todayISO(),
      status: 'disponible',
      photoUrl: ASSET_IMAGES.landCruiser,
      notes: '',
    });
    setShowModal(true);
  };

  const openEdit = (v: Vehicle) => {
    setEditing(v);
    setForm({
      brand: v.brand,
      model: v.model,
      year: v.year,
      plate: v.plate,
      category: v.category,
      transmission: v.transmission || 'Manuelle',
      fuelType: v.fuelType || 'Diesel',
      seats: v.seats || 5,
      color: v.color || '',
      dailyRate: v.dailyRate,
      driverRate: v.driverRate,
      depositAmount: v.depositAmount,
      mileage: v.mileage,
      nextServiceMileage: v.nextServiceMileage || 0,
      insuranceExpiry: v.insuranceExpiry,
      inspectionExpiry: v.inspectionExpiry,
      status: v.status,
      photoUrl: v.photoUrl || '',
      notes: v.notes || '',
    });
    setShowModal(true);
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageToDataUrl(file, 640, 0.72);
      if (dataUrl.length > 175000) {
        pushToast('Photo trop volumineuse après compression.', 'warning');
        return;
      }
      setForm((prev) => ({ ...prev, photoUrl: dataUrl }));
      pushToast('Photo optimisée pour le mode hors ligne.');
    } catch {
      pushToast('Impossible de traiter cette image.', 'error');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.brand.trim() || !form.model.trim() || !form.plate.trim()) {
      pushToast('Veuillez renseigner la marque, le modèle et l’immatriculation.', 'warning');
      return;
    }
    await saveVehicle({
      id: editing?.id || generateId('veh'),
      ...form,
      brand: form.brand.trim(),
      model: form.model.trim(),
      plate: form.plate.trim().toUpperCase(),
      archived: editing?.archived || false,
    });
    setShowModal(false);
  };

  const filtered = useMemo(() => {
    const q = queryText.toLowerCase().trim();
    const list = vehicles.filter((v) => {
      if (statusFilter === 'archives') {
        if (!v.archived) return false;
      } else {
        if (v.archived) return false;
        if (statusFilter !== 'tous' && v.status !== statusFilter) return false;
      }
      if (categoryFilter !== 'toutes' && v.category !== categoryFilter) return false;
      if (!q) return true;
      return `${v.brand} ${v.model} ${v.plate} ${v.category}`.toLowerCase().includes(q);
    });
    return [...list].sort((a, b) => {
      if (sortBy === 'rate_asc') return a.dailyRate - b.dailyRate;
      if (sortBy === 'rate_desc') return b.dailyRate - a.dailyRate;
      if (sortBy === 'mileage') return b.mileage - a.mileage;
      if (sortBy === 'insurance') return (a.insuranceExpiry || '9999').localeCompare(b.insuranceExpiry || '9999');
      if (sortBy === 'inspection') return (a.inspectionExpiry || '9999').localeCompare(b.inspectionExpiry || '9999');
      return `${a.brand} ${a.model}`.localeCompare(`${b.brand} ${b.model}`, 'fr');
    });
  }, [vehicles, queryText, statusFilter, categoryFilter, sortBy]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Flotte de véhicules</h1>
          <p className="text-sm text-slate-500 mt-1">
            Tarifs journaliers en Ariary, kilométrage, assurances, visites techniques et photos hors ligne.
          </p>
        </div>
        <button
          type="button"
          onClick={openNew}
          className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 rounded-lg bg-[#0D6E5E] text-white text-sm font-medium hover:bg-[#095246] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Ajouter un véhicule</span>
        </button>
      </div>

      {/* Filters & Sort (aligned on mobile) */}
      <div className="space-y-2.5">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <div className="relative sm:col-span-2">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              placeholder="Rechercher marque, modèle, plaque..."
              className="w-full min-h-[42px] pl-9 pr-3 rounded-lg border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#0D6E5E]/25 focus:border-[#0D6E5E]"
            />
          </div>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as 'toutes' | VehicleCategory)}
            className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 bg-white text-sm"
            aria-label="Filtrer par catégorie"
          >
            <option value="toutes">Toutes catégories</option>
            {CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>{cat}</option>
            ))}
          </select>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 bg-white text-sm"
            aria-label="Trier les véhicules"
          >
            <option value="brand">Tri : Marque (A→Z)</option>
            <option value="rate_asc">Tri : Tarif croissant</option>
            <option value="rate_desc">Tri : Tarif décroissant</option>
            <option value="mileage">Tri : Kilométrage</option>
            <option value="insurance">Tri : Échéance assurance</option>
            <option value="inspection">Tri : Échéance visite</option>
          </select>
        </div>
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
          {([
            ['tous', 'Tous'],
            ['disponible', 'Disponibles'],
            ['loue', 'En location'],
            ['maintenance', 'Maintenance'],
            ['archives', 'Archives'],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setStatusFilter(key)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors cursor-pointer min-h-[34px] ${
                statusFilter === key ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Grid */}
      {filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center space-y-3">
          <Car className="w-10 h-10 text-slate-300 mx-auto" />
          <div className="text-base font-medium text-slate-900">Aucun véhicule trouvé</div>
          <p className="text-sm text-slate-500">Modifiez les filtres ou ajoutez votre premier véhicule.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filtered.map((v) => {
            const insDays = daysUntil(v.insuranceExpiry);
            const inspDays = daysUntil(v.inspectionExpiry);
            const vehRentals = reservations.filter((r) => r.vehicleId === v.id && r.status !== 'annulee').length;
            const vehMnt = maintenance.filter((m) => m.vehicleId === v.id).reduce((a, m) => a + m.cost, 0);

            return (
              <div key={v.id} className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
                <div className="relative aspect-[4/3] bg-slate-100 overflow-hidden">
                  {v.photoUrl ? (
                    <img
                      src={v.photoUrl}
                      alt={`${v.brand} ${v.model}`}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center text-slate-400">
                      <Car className="w-10 h-10" />
                    </div>
                  )}
                </div>

                <div className="p-4 flex-1 flex flex-col gap-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs text-slate-500">
                        {v.category} · {v.year} · <span className="font-mono text-slate-700">{v.plate}</span>
                      </div>
                      <h3 className="text-base font-semibold text-slate-900 truncate mt-0.5">
                        {v.brand} {v.model}
                      </h3>
                    </div>
                    <span
                      className={`text-xs font-semibold whitespace-nowrap shrink-0 ${
                        v.status === 'disponible'
                          ? 'text-[#0D6E5E]'
                          : v.status === 'loue'
                          ? 'text-slate-900'
                          : v.status === 'maintenance'
                          ? 'text-amber-700'
                          : 'text-slate-400'
                      }`}
                    >
                      {VEHICLE_STATUS_LABELS[v.status] || v.status}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-y-2 gap-x-3 text-xs pt-2 border-t border-slate-100">
                    <div>
                      <span className="text-slate-400 block">Tarif / jour</span>
                      <span className="font-mono font-semibold text-slate-900 tabular-nums">{formatAr(v.dailyRate)}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block">Kilométrage</span>
                      <span className="font-mono text-slate-800 tabular-nums">{formatNumber(v.mileage)} km</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block">Assurance</span>
                      <span className={`font-mono tabular-nums ${insDays !== null && insDays <= 30 ? 'text-red-700 font-semibold' : 'text-slate-700'}`}>
                        {formatDateFR(v.insuranceExpiry)}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block">Visite tech.</span>
                      <span className={`font-mono tabular-nums ${inspDays !== null && inspDays <= 30 ? 'text-amber-700 font-semibold' : 'text-slate-700'}`}>
                        {formatDateFR(v.inspectionExpiry)}
                      </span>
                    </div>
                  </div>

                  <div className="text-xs text-slate-500 pt-2 border-t border-slate-100">
                    {vehRentals} location(s) · Entretien cumulé : <span className="font-mono tabular-nums">{formatAr(vehMnt)}</span>
                  </div>

                  <div className="flex items-center gap-2 mt-auto pt-1">
                    <button
                      type="button"
                      onClick={() => openEdit(v)}
                      className="flex-1 min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                      <span>Modifier</span>
                    </button>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => saveVehicle({ ...v, archived: !v.archived, status: v.archived ? 'disponible' : 'archive' })}
                        className="min-h-[40px] px-3 rounded-lg border border-slate-200 text-slate-500 hover:text-slate-900 hover:bg-slate-50 cursor-pointer"
                        title={v.archived ? 'Restaurer' : 'Archiver'}
                        aria-label={v.archived ? 'Restaurer' : 'Archiver'}
                      >
                        <Archive className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {isAdmin && v.archived && (
                      <button
                        type="button"
                        onClick={() => deleteVehicle(v.id)}
                        className="min-h-[40px] px-3 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 cursor-pointer"
                        title="Supprimer définitivement"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal */}
      <Modal
        open={showModal}
        onClose={() => setShowModal(false)}
        title={editing ? `Modifier ${editing.plate}` : 'Nouveau véhicule'}
        subtitle="Toutes les valeurs monétaires sont en Ariary (Ar)."
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1 text-xs font-medium text-slate-700">
              <span>Marque *</span>
              <input
                required
                value={form.brand}
                onChange={(e) => setForm({ ...form, brand: e.target.value })}
                className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 text-sm"
                placeholder="ex. Toyota"
              />
            </label>
            <label className="block space-y-1 text-xs font-medium text-slate-700">
              <span>Modèle *</span>
              <input
                required
                value={form.model}
                onChange={(e) => setForm({ ...form, model: e.target.value })}
                className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 text-sm"
                placeholder="ex. Land Cruiser Prado"
              />
            </label>
            <label className="block space-y-1 text-xs font-medium text-slate-700">
              <span>Immatriculation *</span>
              <input
                required
                value={form.plate}
                onChange={(e) => setForm({ ...form, plate: e.target.value })}
                className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 text-sm font-mono uppercase"
                placeholder="ex. 4821 TBA"
              />
            </label>
            <label className="block space-y-1 text-xs font-medium text-slate-700">
              <span>Catégorie</span>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value as VehicleCategory })}
                className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 text-sm bg-white"
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>
            </label>
            <label className="block space-y-1 text-xs font-medium text-slate-700">
              <span>Année</span>
              <input
                type="number"
                min={1980}
                max={2100}
                value={form.year}
                onChange={(e) => setForm({ ...form, year: Number(e.target.value) })}
                className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 text-sm font-mono"
              />
            </label>
            <label className="block space-y-1 text-xs font-medium text-slate-700">
              <span>Statut</span>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value as VehicleStatus })}
                className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 text-sm bg-white"
              >
                <option value="disponible">Disponible</option>
                <option value="loue">En location</option>
                <option value="maintenance">Maintenance</option>
              </select>
            </label>
            <label className="block space-y-1 text-xs font-medium text-slate-700">
              <span>Tarif / jour (Ar)</span>
              <input
                type="number"
                min={0}
                step={5000}
                value={form.dailyRate}
                onChange={(e) => setForm({ ...form, dailyRate: Number(e.target.value) })}
                className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 text-sm font-mono"
              />
            </label>
            <label className="block space-y-1 text-xs font-medium text-slate-700">
              <span>Supplément chauffeur / jour (Ar)</span>
              <input
                type="number"
                min={0}
                step={5000}
                value={form.driverRate}
                onChange={(e) => setForm({ ...form, driverRate: Number(e.target.value) })}
                className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 text-sm font-mono"
              />
            </label>
            <label className="block space-y-1 text-xs font-medium text-slate-700">
              <span>Caution standard (Ar)</span>
              <input
                type="number"
                min={0}
                step={50000}
                value={form.depositAmount}
                onChange={(e) => setForm({ ...form, depositAmount: Number(e.target.value) })}
                className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 text-sm font-mono"
              />
            </label>
            <label className="block space-y-1 text-xs font-medium text-slate-700">
              <span>Kilométrage actuel</span>
              <input
                type="number"
                min={0}
                value={form.mileage}
                onChange={(e) => setForm({ ...form, mileage: Number(e.target.value) })}
                className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 text-sm font-mono"
              />
            </label>
            <label className="block space-y-1 text-xs font-medium text-slate-700">
              <span>Prochaine vidange (km)</span>
              <input
                type="number"
                min={0}
                value={form.nextServiceMileage}
                onChange={(e) => setForm({ ...form, nextServiceMileage: Number(e.target.value) })}
                className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 text-sm font-mono"
              />
            </label>
            <label className="block space-y-1 text-xs font-medium text-slate-700">
              <span>Places / Boîte</span>
              <div className="flex gap-2">
                <input
                  type="number"
                  min={2}
                  max={30}
                  value={form.seats}
                  onChange={(e) => setForm({ ...form, seats: Number(e.target.value) })}
                  className="w-20 min-h-[42px] px-2 rounded-lg border border-slate-200 text-sm font-mono"
                />
                <select
                  value={form.transmission}
                  onChange={(e) => setForm({ ...form, transmission: e.target.value as TransmissionType })}
                  className="flex-1 min-h-[42px] px-2 rounded-lg border border-slate-200 text-sm bg-white"
                >
                  <option value="Manuelle">Manuelle</option>
                  <option value="Automatique">Automatique</option>
                </select>
              </div>
            </label>
            <label className="block space-y-1 text-xs font-medium text-slate-700">
              <span>Échéance assurance</span>
              <input
                type="date"
                value={form.insuranceExpiry}
                onChange={(e) => setForm({ ...form, insuranceExpiry: e.target.value })}
                className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 text-sm"
              />
            </label>
            <label className="block space-y-1 text-xs font-medium text-slate-700">
              <span>Échéance visite technique</span>
              <input
                type="date"
                value={form.inspectionExpiry}
                onChange={(e) => setForm({ ...form, inspectionExpiry: e.target.value })}
                className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 text-sm"
              />
            </label>
          </div>

          <div className="space-y-2">
            <span className="text-xs font-medium text-slate-700 block">Photo du véhicule (compressée hors ligne)</span>
            <div className="flex items-center gap-3">
              {form.photoUrl && (
                <img
                  src={form.photoUrl}
                  alt="Aperçu"
                  className="w-24 h-16 rounded-lg object-cover border border-slate-200"
                />
              )}
              <label className="inline-flex items-center gap-2 min-h-[40px] px-3.5 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer">
                <Upload className="w-4 h-4" />
                <span>Importer une photo</span>
                <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
              </label>
            </div>
          </div>

          <label className="block space-y-1 text-xs font-medium text-slate-700">
            <span>Notes & équipements</span>
            <textarea
              rows={2}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
              placeholder="Climatisation, galerie toit, équipements..."
            />
          </label>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setShowModal(false)}
              className="min-h-[44px] px-4 py-2 rounded-lg border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="submit"
              className="min-h-[44px] px-5 py-2 rounded-lg bg-[#0D6E5E] text-sm font-medium text-white hover:bg-[#095246] cursor-pointer"
            >
              Enregistrer
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
