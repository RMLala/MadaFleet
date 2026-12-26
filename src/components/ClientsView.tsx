import React, { useMemo, useState } from 'react';
import { Archive, Edit2, Eye, Plus, Search, Users } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import {
  daysUntil,
  formatAr,
  formatDateFR,
  generateId,
  RESERVATION_STATUS_LABELS,
} from '../lib/format';
import type { Client, ClientIdType, ClientStatus } from '../types';
import { Modal } from './ui/Modal';

export const ClientsView: React.FC = () => {
  const { clients, reservations, vehicles, saveClient, isAdmin, pushToast } = useApp();

  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'actifs' | 'archives'>('actifs');
  const [idFilter, setIdFilter] = useState<'tous' | ClientIdType>('tous');
  const [sortBy, setSortBy] = useState<'name' | 'rentals' | 'ca'>('name');
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<Client | null>(null);
  const [detailClient, setDetailClient] = useState<Client | null>(null);

  const [form, setForm] = useState({
    fullName: '',
    phone: '',
    email: '',
    address: '',
    idType: 'CIN' as ClientIdType,
    idNumber: '',
    licenseNumber: '',
    licenseExpiry: '',
    status: 'actif' as ClientStatus,
    notes: '',
  });

  const openNew = () => {
    setEditing(null);
    setForm({
      fullName: '',
      phone: '+261 34 ',
      email: '',
      address: '',
      idType: 'CIN',
      idNumber: '',
      licenseNumber: '',
      licenseExpiry: '',
      status: 'actif',
      notes: '',
    });
    setShowModal(true);
  };

  const openEdit = (c: Client) => {
    setEditing(c);
    setForm({
      fullName: c.fullName,
      phone: c.phone,
      email: c.email || '',
      address: c.address || '',
      idType: c.idType,
      idNumber: c.idNumber,
      licenseNumber: c.licenseNumber || '',
      licenseExpiry: c.licenseExpiry || '',
      status: c.status,
      notes: c.notes || '',
    });
    setShowModal(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.fullName.trim() || !form.phone.trim() || !form.idNumber.trim()) {
      pushToast('Nom, téléphone et numéro de pièce (CIN/Passeport) requis.', 'warning');
      return;
    }
    await saveClient({
      id: editing?.id || generateId('cli'),
      ...form,
      fullName: form.fullName.trim(),
      phone: form.phone.trim(),
      idNumber: form.idNumber.trim(),
      archived: editing?.archived || false,
    });
    setShowModal(false);
  };

  const getClientHistory = (clientId: string) =>
    reservations.filter((r) => r.clientId === clientId).sort((a, b) => b.startDate.localeCompare(a.startDate));

  const getClientSpent = (clientId: string) =>
    reservations
      .filter((r) => r.clientId === clientId && r.status !== 'annulee')
      .reduce((acc, r) => acc + r.totalAmount, 0);

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim();
    const list = clients.filter((c) => {
      if (filter === 'archives' ? !c.archived : c.archived) return false;
      if (idFilter !== 'tous' && c.idType !== idFilter) return false;
      if (!q) return true;
      return `${c.fullName} ${c.phone} ${c.idNumber} ${c.licenseNumber || ''}`.toLowerCase().includes(q);
    });
    return [...list].sort((a, b) => {
      if (sortBy === 'rentals') return getClientHistory(b.id).length - getClientHistory(a.id).length;
      if (sortBy === 'ca') return getClientSpent(b.id) - getClientSpent(a.id);
      return a.fullName.localeCompare(b.fullName, 'fr');
    });
  }, [clients, reservations, search, filter, idFilter, sortBy]);

  const grandTotals = useMemo(() => {
    return filtered.reduce(
      (acc, c) => ({
        rentals: acc.rentals + getClientHistory(c.id).length,
        ca: acc.ca + getClientSpent(c.id),
      }),
      { rentals: 0, ca: 0 }
    );
  }, [filtered, reservations]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Clients</h1>
          <p className="text-sm text-slate-500 mt-1">
            CIN ou passeport, permis de conduire, suivi et historique complet des locations.
          </p>
        </div>
        <button
          type="button"
          onClick={openNew}
          className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 rounded-lg bg-[#0D6E5E] text-white text-sm font-medium hover:bg-[#095246] whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Nouveau client</span>
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
        <div className="relative sm:col-span-2">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Nom, téléphone, CIN, passeport, permis..."
            className="w-full min-h-[42px] pl-9 pr-3 rounded-lg border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#0D6E5E]/25 focus:border-[#0D6E5E]"
          />
        </div>
        <select
          value={idFilter}
          onChange={(e) => setIdFilter(e.target.value as 'tous' | ClientIdType)}
          className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 bg-white text-sm"
        >
          <option value="tous">Toutes pièces</option>
          <option value="CIN">CIN uniquement</option>
          <option value="Passeport">Passeport uniquement</option>
        </select>
        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
          className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 bg-white text-sm"
        >
          <option value="name">Tri : Nom (A→Z)</option>
          <option value="rentals">Tri : Nb locations</option>
          <option value="ca">Tri : Chiffre d’affaires</option>
        </select>
      </div>

      <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start w-fit">
        <button
          type="button"
          onClick={() => setFilter('actifs')}
          className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer min-h-[34px] ${
            filter === 'actifs' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
          }`}
        >
          Actifs
        </button>
        <button
          type="button"
          onClick={() => setFilter('archives')}
          className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer min-h-[34px] ${
            filter === 'archives' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
          }`}
        >
          Archives
        </button>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center space-y-2">
          <Users className="w-10 h-10 text-slate-300 mx-auto" />
          <div className="text-base font-medium text-slate-900">Aucun client trouvé</div>
          <p className="text-sm text-slate-500">Enregistrez vos clients pour accélérer la création des contrats.</p>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100 text-left text-xs font-medium text-slate-500 bg-slate-50/60">
                  <th className="py-3 px-4">Client</th>
                  <th className="py-3 px-4">Pièce d’identité</th>
                  <th className="py-3 px-4">Permis</th>
                  <th className="py-3 px-4 text-right">Locations</th>
                  <th className="py-3 px-4 text-right">Chiffre d’affaires</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((c) => {
                  const history = getClientHistory(c.id);
                  const spent = getClientSpent(c.id);
                  const licDays = daysUntil(c.licenseExpiry);
                  return (
                    <tr
                      key={c.id}
                      onClick={() => setDetailClient(c)}
                      className="hover:bg-slate-50/80 cursor-pointer"
                    >
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="font-medium text-slate-900">{c.fullName}</div>
                        <div className="text-xs text-slate-500">{c.phone}{c.status === 'surveille' ? ' · À surveiller' : ''}</div>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="text-xs text-slate-500">{c.idType}</div>
                        <div className="font-mono text-xs text-slate-800">{c.idNumber}</div>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="font-mono text-xs text-slate-800">{c.licenseNumber || '—'}</div>
                        {c.licenseExpiry && (
                          <div className={`text-xs tabular-nums ${licDays !== null && licDays <= 30 ? 'text-amber-700 font-medium' : 'text-slate-500'}`}>
                            Exp. {formatDateFR(c.licenseExpiry)}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">{history.length}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-medium text-slate-900 whitespace-nowrap">
                        {formatAr(spent)}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setDetailClient(c)}
                            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
                            title="Historique"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEdit(c)}
                            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
                            title="Modifier"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() => saveClient({ ...c, archived: !c.archived, status: c.archived ? 'actif' : 'archive' })}
                              className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
                              title={c.archived ? 'Restaurer' : 'Archiver'}
                            >
                              <Archive className="w-4 h-4" />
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
                  <td colSpan={3} className="py-3 px-4 text-xs uppercase tracking-wide text-slate-600">
                    Total général ({filtered.length} client{filtered.length > 1 ? 's' : ''})
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">{grandTotals.rentals}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">{formatAr(grandTotals.ca)}</td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}

      {/* Client Create/Edit Modal */}
      <Modal
        open={showModal}
        onClose={() => setShowModal(false)}
        title={editing ? 'Modifier la fiche client' : 'Nouveau client'}
        subtitle="Données protégées et accessibles uniquement au personnel autorisé de l’agence."
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1 text-xs font-medium text-slate-700">
              <span>Nom complet *</span>
              <input
                required
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 text-sm"
              />
            </label>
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
              <span>Email</span>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 text-sm"
              />
            </label>
            <label className="block space-y-1 text-xs font-medium text-slate-700">
              <span>Adresse</span>
              <input
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 text-sm"
              />
            </label>
            <label className="block space-y-1 text-xs font-medium text-slate-700">
              <span>Type de pièce</span>
              <select
                value={form.idType}
                onChange={(e) => setForm({ ...form, idType: e.target.value as ClientIdType })}
                className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 text-sm bg-white"
              >
                <option value="CIN">CIN (Carte d’Identité Nationale)</option>
                <option value="Passeport">Passeport</option>
              </select>
            </label>
            <label className="block space-y-1 text-xs font-medium text-slate-700">
              <span>Numéro CIN / Passeport *</span>
              <input
                required
                value={form.idNumber}
                onChange={(e) => setForm({ ...form, idNumber: e.target.value })}
                className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 text-sm font-mono"
              />
            </label>
            <label className="block space-y-1 text-xs font-medium text-slate-700">
              <span>N° permis de conduire</span>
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
              <span>Statut client</span>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value as ClientStatus })}
                className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 text-sm bg-white"
              >
                <option value="actif">Actif</option>
                <option value="surveille">À surveiller</option>
              </select>
            </label>
          </div>
          <label className="block space-y-1 text-xs font-medium text-slate-700">
            <span>Notes internes</span>
            <textarea
              rows={2}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
            />
          </label>
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setShowModal(false)}
              className="min-h-[44px] px-4 rounded-lg border border-slate-200 text-sm font-medium text-slate-700 cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="submit"
              className="min-h-[44px] px-5 rounded-lg bg-[#0D6E5E] text-sm font-medium text-white hover:bg-[#095246] cursor-pointer"
            >
              Enregistrer
            </button>
          </div>
        </form>
      </Modal>

      {/* Client History Modal */}
      <Modal
        open={!!detailClient}
        onClose={() => setDetailClient(null)}
        title={detailClient?.fullName || ''}
        subtitle={detailClient ? `${detailClient.idType} ${detailClient.idNumber} · ${detailClient.phone}` : ''}
      >
        {detailClient && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 text-xs bg-slate-50 border border-slate-100 rounded-xl p-4">
              <div><span className="text-slate-400 block">Adresse</span>{detailClient.address || '—'}</div>
              <div><span className="text-slate-400 block">Email</span>{detailClient.email || '—'}</div>
              <div><span className="text-slate-400 block">Permis</span>{detailClient.licenseNumber || '—'}</div>
              <div><span className="text-slate-400 block">Expiration</span>{formatDateFR(detailClient.licenseExpiry)}</div>
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-900 mb-2">Historique des locations</h3>
              {getClientHistory(detailClient.id).length === 0 ? (
                <p className="text-sm text-slate-500">Aucune location enregistrée pour ce client.</p>
              ) : (
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
                  {getClientHistory(detailClient.id).map((r) => {
                    const v = vehicles.find((x) => x.id === r.vehicleId);
                    return (
                      <div key={r.id} className="p-3.5 flex items-center justify-between gap-3 text-sm">
                        <div>
                          <div className="font-medium text-slate-900">
                            {v ? `${v.brand} ${v.model} (${v.plate})` : 'Véhicule'}
                          </div>
                          <div className="text-xs text-slate-500 font-mono">
                            {r.code} · {formatDateFR(r.startDate)} → {formatDateFR(r.endDate)} · {RESERVATION_STATUS_LABELS[r.status]}
                          </div>
                        </div>
                        <div className="font-mono font-medium text-slate-900 tabular-nums whitespace-nowrap">
                          {formatAr(r.totalAmount)}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
