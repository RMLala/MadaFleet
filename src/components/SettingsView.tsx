import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cloud,
  Database,
  RefreshCw,
  ShieldCheck,
  UploadCloud,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { formatDateFR } from '../lib/format';
import type { UserRole } from '../types';
import { PWAInstallButton } from './ui/PWAInstallButton';

export const SettingsView: React.FC = () => {
  const {
    agency,
    isAdmin,
    isOnline,
    browserOnline,
    simulatedOffline,
    setSimulatedOffline,
    isSyncing,
    lastSyncedAt,
    deviceId,
    workspaceMode,
    user,
    staffList,
    pendingMutations,
    conflicts,
    provisionalInvoices,
    auditLogs,
    clients,
    vehicles,
    saveAgencySettings,
    syncNow,
    migrateLocalToFirebase,
    seedSampleData,
    upgradeProvisionalInvoices,
    resolveReservationConflict,
    updateStaffRole,
    signInWithGoogle,
  } = useApp();

  const [tab, setTab] = useState<'sync' | 'agency' | 'team'>('sync');
  const [form, setForm] = useState(agency);

  useEffect(() => {
    setForm(agency);
  }, [agency]);

  const handleSaveAgency = async (e: React.FormEvent) => {
    e.preventDefault();
    await saveAgencySettings(form);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Synchronisation & Paramètres</h1>
        <p className="text-sm text-slate-500 mt-1">
          Centre offline-first, résolution des conflits, NIF/STAT, conditions générales et règles V3.
        </p>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start inline-flex overflow-x-auto max-w-full">
        {([
          ['sync', `Synchro & Conflits (${conflicts.length})`],
          ['agency', 'Agence & Contrat'],
          ['team', 'Équipe & Rôles'],
        ] as const).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`px-3.5 py-2 text-xs font-medium rounded-md whitespace-nowrap shrink-0 cursor-pointer ${
              tab === key ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* TAB 1: SYNC & CONFLICTS */}
      {tab === 'sync' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  {isOnline ? (
                    <Wifi className="w-5 h-5 text-[#0D6E5E]" />
                  ) : (
                    <WifiOff className="w-5 h-5 text-amber-600" />
                  )}
                  <div>
                    <div className="text-sm font-semibold text-slate-900">
                      {isOnline ? 'En ligne — synchronisation active' : 'Mode hors ligne actif'}
                    </div>
                    <div className="text-xs text-slate-500 font-mono">
                      Appareil : {deviceId} · Mode : {workspaceMode === 'firebase' ? 'Cloud Firestore' : 'Local uniquement'}
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs pt-2 border-t border-slate-100">
                <div>
                  <span className="text-slate-400 block">Dernière synchro</span>
                  <span className="font-mono text-slate-800">
                    {lastSyncedAt ? new Date(lastSyncedAt).toLocaleString('fr-FR') : 'Jamais'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block">File hors ligne</span>
                  <span className="font-mono font-semibold text-slate-900">{pendingMutations.length} opération(s)</span>
                </div>
                <div>
                  <span className="text-slate-400 block">Réseau navigateur</span>
                  <span className="text-slate-800">{browserOnline ? 'Connecté' : 'Déconnecté'}</span>
                </div>
                <div>
                  <span className="text-slate-400 block">Factures provisoires</span>
                  <span className="font-mono text-slate-800">{provisionalInvoices.length}</span>
                </div>
              </div>

              <label className="flex items-center justify-between gap-3 p-3 rounded-lg bg-slate-50 border border-slate-100 text-xs cursor-pointer">
                <div>
                  <div className="font-medium text-slate-800">Simuler le mode hors ligne</div>
                  <div className="text-slate-500">Testez la saisie, les contrats et la file d’attente sans couper votre Wi-Fi.</div>
                </div>
                <input
                  type="checkbox"
                  checked={simulatedOffline}
                  onChange={(e) => setSimulatedOffline(e.target.checked)}
                  className="w-4 h-4 accent-[#0D6E5E] shrink-0"
                />
              </label>

              <div className="flex flex-wrap gap-2 pt-1">
                {workspaceMode === 'firebase' ? (
                  <>
                    <button
                      type="button"
                      disabled={!isOnline || isSyncing}
                      onClick={syncNow}
                      className="inline-flex items-center gap-2 min-h-[40px] px-4 rounded-lg bg-[#0D6E5E] text-white text-xs font-medium disabled:opacity-50 cursor-pointer"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                      <span>Synchroniser maintenant</span>
                    </button>
                    {provisionalInvoices.length > 0 && (
                      <button
                        type="button"
                        disabled={!isOnline}
                        onClick={upgradeProvisionalInvoices}
                        className="inline-flex items-center gap-2 min-h-[40px] px-4 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 disabled:opacity-50 cursor-pointer"
                      >
                        <span>Numéroter factures FAC</span>
                      </button>
                    )}
                    {isAdmin && vehicles.length === 0 && (
                      <button
                        type="button"
                        onClick={seedSampleData}
                        className="inline-flex items-center gap-2 min-h-[40px] px-4 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 cursor-pointer"
                      >
                        <Database className="w-3.5 h-3.5" />
                        <span>Charger démo Madagascar</span>
                      </button>
                    )}
                    {isAdmin && vehicles.length > 0 && (
                      <button
                        type="button"
                        disabled={!isOnline || isSyncing}
                        onClick={migrateLocalToFirebase}
                        className="inline-flex items-center gap-2 min-h-[40px] px-4 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 disabled:opacity-50 cursor-pointer"
                      >
                        <UploadCloud className="w-3.5 h-3.5" />
                        <span>Pousser les données locales</span>
                      </button>
                    )}
                  </>
                ) : (
                  <button
                    type="button"
                    disabled={!isOnline}
                    onClick={signInWithGoogle}
                    className="inline-flex items-center gap-2 min-h-[42px] px-4 rounded-lg bg-[#0D6E5E] text-white text-xs font-medium disabled:opacity-50 cursor-pointer"
                  >
                    <Cloud className="w-4 h-4" />
                    <span>Connecter Google pour activer Cloud Sync</span>
                  </button>
                )}
              </div>
            </div>

            {/* V3 Licence & Cloud Sync Rules */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-[#0D6E5E]" />
                <h2 className="text-base font-semibold text-slate-900">Règles V3 Licence & Cloud Sync (optionnel)</h2>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Activez ou désactivez la synchronisation multi-appareils Cloud Firestore et associez votre clé de licence agence V3. Les données restent intégralement exploitables en local même sans licence active.
              </p>

              <div className="space-y-3 text-xs">
                <label className="flex items-center justify-between gap-3 p-3 rounded-lg border border-slate-200 cursor-pointer">
                  <span className="font-medium text-slate-800">Activer Cloud Sync V3 (Firestore temps réel)</span>
                  <input
                    type="checkbox"
                    disabled={!isAdmin}
                    checked={form.v3CloudSyncEnabled}
                    onChange={(e) => setForm({ ...form, v3CloudSyncEnabled: e.target.checked })}
                    className="w-4 h-4 accent-[#0D6E5E]"
                  />
                </label>
                <label className="flex items-center justify-between gap-3 p-3 rounded-lg border border-slate-200 cursor-pointer">
                  <span className="font-medium text-slate-800">Appliquer le contrôle de licence V3</span>
                  <input
                    type="checkbox"
                    disabled={!isAdmin}
                    checked={form.v3LicenseEnabled}
                    onChange={(e) => setForm({ ...form, v3LicenseEnabled: e.target.checked })}
                    className="w-4 h-4 accent-[#0D6E5E]"
                  />
                </label>
                {form.v3LicenseEnabled && (
                  <label className="block space-y-1">
                    <span className="font-medium text-slate-700">Clé de licence agence V3</span>
                    <input
                      disabled={!isAdmin}
                      value={form.v3LicenseKey || ''}
                      onChange={(e) => setForm({ ...form, v3LicenseKey: e.target.value })}
                      className="w-full min-h-[40px] px-3 rounded-lg border border-slate-200 font-mono text-xs"
                      placeholder="MF-V3-XXXX-XXXX"
                    />
                  </label>
                )}
              </div>

              {isAdmin && (
                <button
                  type="button"
                  onClick={() => saveAgencySettings(form)}
                  className="min-h-[40px] px-4 rounded-lg bg-slate-900 text-white text-xs font-medium cursor-pointer"
                >
                  Appliquer les règles V3
                </button>
              )}

              <div className="pt-2 border-t border-slate-100">
                <PWAInstallButton compact />
              </div>
            </div>
          </div>

          {/* Offline Conflicts Resolution */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h2 className="text-base font-semibold text-slate-900">Conflits de réservation hors ligne</h2>
            {conflicts.length === 0 ? (
              <div className="flex items-center gap-2 text-sm text-[#0D6E5E] py-2">
                <CheckCircle2 className="w-4 h-4" />
                <span>Aucun conflit de double réservation détecté entre les appareils.</span>
              </div>
            ) : (
              <div className="space-y-3">
                {conflicts.map(({ a, b }) => {
                  const v = vehicles.find((x) => x.id === a.vehicleId);
                  const ca = clients.find((x) => x.id === a.clientId);
                  const cb = clients.find((x) => x.id === b.clientId);
                  return (
                    <div key={`${a.id}_${b.id}`} className="p-4 rounded-xl border border-red-200 bg-red-50/50 space-y-3">
                      <div className="flex items-center gap-2 text-sm font-semibold text-red-800">
                        <AlertTriangle className="w-4 h-4" />
                        <span>Chevauchement sur {v ? `${v.brand} ${v.model} (${v.plate})` : a.vehicleId}</span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                        <div className="p-3 bg-white rounded-lg border border-slate-200 space-y-2">
                          <div className="font-mono font-semibold text-slate-900">{a.code} · {ca?.fullName}</div>
                          <div className="text-slate-600">{formatDateFR(a.startDate)} → {formatDateFR(a.endDate)}</div>
                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() => resolveReservationConflict(a.id, b.id)}
                              className="w-full min-h-[36px] rounded-lg bg-[#0D6E5E] text-white font-medium cursor-pointer"
                            >
                              Conserver {a.code}
                            </button>
                          )}
                        </div>
                        <div className="p-3 bg-white rounded-lg border border-slate-200 space-y-2">
                          <div className="font-mono font-semibold text-slate-900">{b.code} · {cb?.fullName}</div>
                          <div className="text-slate-600">{formatDateFR(b.startDate)} → {formatDateFR(b.endDate)}</div>
                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() => resolveReservationConflict(b.id, a.id)}
                              className="w-full min-h-[36px] rounded-lg bg-[#0D6E5E] text-white font-medium cursor-pointer"
                            >
                              Conserver {b.code}
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Audit log */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h2 className="text-base font-semibold text-slate-900">Journal d’audit & synchronisation</h2>
            <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto text-xs">
              {auditLogs.slice(0, 20).map((log) => (
                <div key={log.id} className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                  <div>
                    <span className="font-mono font-medium text-slate-800">{log.action}</span>
                    <span className="text-slate-500"> · {log.message}</span>
                  </div>
                  <span className="font-mono text-slate-400 whitespace-nowrap">
                    {new Date(log.createdAt).toLocaleString('fr-FR')}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: AGENCY LEGAL & TERMS */}
      {tab === 'agency' && (
        <form onSubmit={handleSaveAgency} className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1 text-xs font-medium text-slate-700">
              <span>Raison sociale de l’agence *</span>
              <input
                disabled={!isAdmin}
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 text-sm disabled:bg-slate-50"
              />
            </label>
            <label className="block space-y-1 text-xs font-medium text-slate-700">
              <span>Slogan / activité</span>
              <input
                disabled={!isAdmin}
                value={form.tagline || ''}
                onChange={(e) => setForm({ ...form, tagline: e.target.value })}
                className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 text-sm disabled:bg-slate-50"
              />
            </label>
            <label className="block space-y-1 text-xs font-medium text-slate-700">
              <span>NIF (Numéro d’Identification Fiscale) *</span>
              <input
                disabled={!isAdmin}
                required
                value={form.nif}
                onChange={(e) => setForm({ ...form, nif: e.target.value })}
                className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 text-sm font-mono disabled:bg-slate-50"
              />
            </label>
            <label className="block space-y-1 text-xs font-medium text-slate-700">
              <span>STAT *</span>
              <input
                disabled={!isAdmin}
                required
                value={form.stat}
                onChange={(e) => setForm({ ...form, stat: e.target.value })}
                className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 text-sm font-mono disabled:bg-slate-50"
              />
            </label>
            <label className="block space-y-1 text-xs font-medium text-slate-700">
              <span>RCS</span>
              <input
                disabled={!isAdmin}
                value={form.rcs || ''}
                onChange={(e) => setForm({ ...form, rcs: e.target.value })}
                className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 text-sm font-mono disabled:bg-slate-50"
              />
            </label>
            <label className="block space-y-1 text-xs font-medium text-slate-700">
              <span>Préfixe facture PDF</span>
              <input
                disabled={!isAdmin}
                value={form.invoicePrefix}
                onChange={(e) => setForm({ ...form, invoicePrefix: e.target.value.toUpperCase() })}
                className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 text-sm font-mono uppercase disabled:bg-slate-50"
              />
            </label>
            <label className="block space-y-1 text-xs font-medium text-slate-700">
              <span>Téléphone</span>
              <input
                disabled={!isAdmin}
                value={form.phone || ''}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 text-sm font-mono disabled:bg-slate-50"
              />
            </label>
            <label className="block space-y-1 text-xs font-medium text-slate-700">
              <span>Email</span>
              <input
                disabled={!isAdmin}
                type="email"
                value={form.email || ''}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 text-sm disabled:bg-slate-50"
              />
            </label>
            <label className="block space-y-1 text-xs font-medium text-slate-700">
              <span>Adresse</span>
              <input
                disabled={!isAdmin}
                value={form.address || ''}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 text-sm disabled:bg-slate-50"
              />
            </label>
            <label className="block space-y-1 text-xs font-medium text-slate-700">
              <span>Ville</span>
              <input
                disabled={!isAdmin}
                value={form.city || ''}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
                className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 text-sm disabled:bg-slate-50"
              />
            </label>
            <label className="block space-y-1 text-xs font-medium text-slate-700">
              <span>Frais de retard / heure (Ar)</span>
              <input
                disabled={!isAdmin}
                type="number"
                min={0}
                value={form.lateFeePerHour}
                onChange={(e) => setForm({ ...form, lateFeePerHour: Number(e.target.value) })}
                className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 text-sm font-mono disabled:bg-slate-50"
              />
            </label>
            <label className="block space-y-1 text-xs font-medium text-slate-700">
              <span>Forfait 1/4 réservoir manquant (Ar)</span>
              <input
                disabled={!isAdmin}
                type="number"
                min={0}
                value={form.fuelMissingFee}
                onChange={(e) => setForm({ ...form, fuelMissingFee: Number(e.target.value) })}
                className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 text-sm font-mono disabled:bg-slate-50"
              />
            </label>
          </div>

          <label className="block space-y-1.5 text-xs font-medium text-slate-700">
            <span>Conditions générales du contrat de location (intégrées aux PDF)</span>
            <textarea
              disabled={!isAdmin}
              rows={9}
              value={form.contractTerms}
              onChange={(e) => setForm({ ...form, contractTerms: e.target.value })}
              className="w-full px-3 py-2.5 rounded-lg border border-slate-200 text-xs leading-relaxed disabled:bg-slate-50"
            />
          </label>

          {isAdmin ? (
            <div className="flex justify-end pt-2 border-t border-slate-100">
              <button type="submit" className="min-h-[44px] px-6 rounded-lg bg-[#0D6E5E] text-white text-sm font-medium cursor-pointer">
                Enregistrer les paramètres
              </button>
            </div>
          ) : (
            <p className="text-xs text-amber-700">Seul un gérant peut modifier les mentions fiscales et les conditions générales.</p>
          )}
        </form>
      )}

      {/* TAB 3: TEAM & ROLES */}
      {tab === 'team' && (
        <div className="space-y-5">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <h2 className="text-base font-semibold text-slate-900">Comptes & contrôle d’accès par rôle (RBAC)</h2>
            {workspaceMode !== 'firebase' ? (
              <p className="text-sm text-slate-600">
                Connectez-vous avec Google pour activer la gestion multi-utilisateurs (Gérant / Agent) avec règles de sécurité Cloud Firestore strictes.
              </p>
            ) : !isAdmin ? (
              <p className="text-sm text-slate-600">
                Vous êtes connecté en tant qu’<strong>Agent</strong>. La gestion des rôles est réservée au gérant.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {staffList.map((member) => (
                  <div key={member.uid} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-medium text-slate-900">{member.displayName}</div>
                      <div className="text-xs text-slate-500">{member.email} · {member.deviceId}</div>
                    </div>
                    <div className="flex items-center gap-3">
                      <select
                        disabled={member.uid === user?.uid}
                        value={member.role}
                        onChange={(e) => updateStaffRole(member.uid, e.target.value as UserRole, member.active)}
                        className="min-h-[38px] px-2.5 rounded-lg border border-slate-200 text-xs bg-white disabled:bg-slate-50"
                      >
                        <option value="agent">Agent</option>
                        <option value="gerant">Gérant (Admin)</option>
                      </select>
                      <label className="inline-flex items-center gap-1.5 text-xs text-slate-700">
                        <input
                          type="checkbox"
                          disabled={member.uid === user?.uid}
                          checked={member.active}
                          onChange={(e) => updateStaffRole(member.uid, member.role, e.target.checked)}
                          className="w-4 h-4 accent-[#0D6E5E]"
                        />
                        <span>Actif</span>
                      </label>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2 text-xs text-slate-600 leading-relaxed">
            <h3 className="text-sm font-semibold text-slate-900">Packaging Android (PWA / TWA Release)</h3>
            <p>
              MadaFleet est livrée comme <strong>Progressive Web App autonome</strong> (manifest, icônes PNG 192/512/maskable, Service Worker Workbox, cache persistant Firestore multi-onglets). Sur Android, vous pouvez l’installer directement depuis Chrome ou l’empaqueter en APK/AAB signé (<span className="font-mono">minSdk 29 / targetSdk 36</span>) via Trusted Web Activity (Bubblewrap) ou Capacitor sans modifier le code métier.
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
