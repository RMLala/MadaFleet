import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  CheckCircle2,
  Database,
  Download,
  DownloadCloud,
  FolderOpen,
  History,
  KeyRound,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  UploadCloud,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import {
  computeBackupCounts,
  isCapacitorNativeAndroid,
  isDirectoryPickerSupported,
  parseBackupFile,
  type BackupCounts,
  type MadaFleetBackupPayload,
} from '../lib/backupService';
import { formatDateFR } from '../lib/format';
import {
  dispatchBrowserNotification,
  getNotificationPermission,
  requestNotificationPermission,
} from '../lib/notifications';
import { APP_IDENTIFIERS } from '../types';
import { Modal } from './ui/Modal';
import { PWAInstallButton } from './ui/PWAInstallButton';

export const SettingsView: React.FC = () => {
  const {
    agency,
    isOnline,
    browserOnline,
    simulatedOffline,
    setSimulatedOffline,
    isSyncing,
    lastSyncedAt,
    pendingMutations,
    conflicts,
    expiryAlerts,
    auditLogs,
    clients,
    vehicles,
    drivers,
    reservations,
    payments,
    maintenance,
    expenses,
    saveAgencySettings,
    seedSampleData,
    clearDemoData,
    resolveReservationConflict,
    appforgeEntitlement,
    appforgeBusy,
    verifyAppForgeStatus,
    compareLocalWithCloud,
    pushAppForgeSnapshot,
    pullAppForgeSnapshot,
    autoSyncPausedReason,
    clearAutoSyncPause,
    restorePoints,
    backupFolderName,
    lastLocalBackupAt,
    createManualLocalBackup,
    restoreFromRestorePoint,
    deleteRestorePoint,
    downloadRestorePoint,
    importJsonBackup,
    chooseBackupFolder,
    disconnectBackupFolder,
    licenseInfo,
    activateTrial7Days,
    activateLicenseKey,
    deactivateLicense,
    pushToast,
  } = useApp();

  const [tab, setTab] = useState<'sync' | 'agency' | 'alerts'>('sync');
  const [form, setForm] = useState(agency);
  const [keyInput, setKeyInput] = useState('');
  const [keyMsg, setKeyMsg] = useState<{ ok: boolean; message: string } | null>(null);
  const [showClearModal, setShowClearModal] = useState(false);
  const [notifPerm, setNotifPerm] = useState(() => getNotificationPermission());

  // Local vs Cloud comparison modal state
  const [compareState, setCompareState] = useState<{
    intent: 'push' | 'pull' | 'compare';
    exists: boolean;
    revision: number;
    updatedAt?: string;
    localCounts: BackupCounts;
    cloudCounts: BackupCounts | null;
    cloudSnapshot: Record<string, unknown> | null;
    hasPotentialLoss: boolean;
  } | null>(null);
  const [comparing, setComparing] = useState(false);

  // JSON import state
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [pendingImport, setPendingImport] = useState<{
    filename: string;
    payload: MadaFleetBackupPayload;
    counts: BackupCounts;
  } | null>(null);

  const dirPickerSupported = isDirectoryPickerSupported();
  const isNativeAndroid = isCapacitorNativeAndroid();

  const localCountsNow = computeBackupCounts({
    vehicles,
    clients,
    drivers,
    reservations,
    payments,
    maintenance,
    expenses,
  });

  const openCloudComparison = async (intent: 'push' | 'pull' | 'compare') => {
    setComparing(true);
    const res = await compareLocalWithCloud();
    setComparing(false);
    if (!res.ok) {
      pushToast(res.message || 'Impossible de comparer avec le Cloud.', 'error');
      return;
    }
    setCompareState({
      intent,
      exists: res.exists,
      revision: res.revision,
      updatedAt: res.updatedAt,
      localCounts: res.localCounts,
      cloudCounts: res.cloudCounts,
      cloudSnapshot: res.cloudSnapshot as Record<string, unknown> | null,
      hasPotentialLoss: res.hasPotentialLoss,
    });
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const payload = await parseBackupFile(file);
      setPendingImport({
        filename: file.name,
        payload,
        counts: computeBackupCounts(payload),
      });
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Fichier invalide.', 'error');
    }
  };

  useEffect(() => {
    setForm(agency);
  }, [agency]);

  const handleSaveAgency = async (e: React.FormEvent) => {
    e.preventDefault();
    await saveAgencySettings(form);
  };

  const handleEnableNotifs = async () => {
    const perm = await requestNotificationPermission();
    setNotifPerm(perm);
    if (perm === 'granted') {
      await saveAgencySettings({ ...form, notificationsEnabled: true });
      pushToast('Notifications push activées pour assurance et visite technique.', 'success');
    } else if (perm === 'denied') {
      pushToast('Notifications bloquées dans les réglages du navigateur.', 'warning');
    } else {
      pushToast('Notifications push non prises en charge sur ce navigateur.', 'info');
    }
  };

  const handleTestNotif = async () => {
    const perm = notifPerm === 'granted' ? 'granted' : await requestNotificationPermission();
    setNotifPerm(perm);
    if (perm !== 'granted') {
      pushToast('Autorisez d’abord les notifications pour recevoir le test.', 'warning');
      return;
    }
    const ok = await dispatchBrowserNotification(
      'MadaFleet · Test d’alerte',
      `${expiryAlerts.length} alerte(s) active(s) (visite technique, assurance, permis).`,
      'madafleet-test'
    );
    pushToast(ok ? 'Notification test envoyée.' : 'Impossible d’envoyer la notification.', ok ? 'success' : 'warning');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Synchro & Réglages</h1>
          <p className="text-sm text-slate-500 mt-1">
            Sauvegarde Cloud, licence, TVA optionnelle, alertes push automatiques et gestion des données.
          </p>
        </div>
        <span className="text-xs font-mono text-slate-500 bg-slate-100 px-2.5 py-1 rounded-md">
          MadaFleet v{APP_IDENTIFIERS.version}
        </span>
      </div>

      {/* Tabs */}
      <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg max-w-full">
        {([
          ['sync', `Synchro & Licence (${conflicts.length})`],
          ['agency', 'Agence, TVA & Contrat'],
          ['alerts', `Alertes Push (${expiryAlerts.length})`],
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

      {/* TAB 1: SYNC, LICENSE & DEMO RESET */}
      {tab === 'sync' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Local + Cloud sync card */}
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
                      {isOnline ? 'En ligne' : 'Mode hors ligne'}
                    </div>
                    <div className="text-xs text-slate-500">
                      Stockage local permanent + sauvegarde Cloud
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs pt-2 border-t border-slate-100">
                <div>
                  <span className="text-slate-400 block">Dernière sauvegarde Cloud</span>
                  <span className="font-mono text-slate-800">
                    {lastSyncedAt ? new Date(lastSyncedAt).toLocaleString('fr-FR') : 'Jamais'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block">Statut local</span>
                  <span className="font-medium text-slate-800">
                    {pendingMutations.length > 0 ? 'Modifications à envoyer' : 'À jour'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block">Réseau</span>
                  <span className="text-slate-800">{browserOnline ? 'Connecté' : 'Déconnecté'}</span>
                </div>
                <div>
                  <span className="text-slate-400 block">Données actives</span>
                  <span className="text-slate-800">{vehicles.length} véh. · {clients.length} cli.</span>
                </div>
              </div>

              <label className="flex items-center justify-between gap-3 p-3 rounded-lg bg-slate-50 border border-slate-100 text-xs cursor-pointer">
                <div>
                  <div className="font-medium text-slate-800">Simuler le mode hors ligne</div>
                  <div className="text-slate-500">Testez l’application sans réseau.</div>
                </div>
                <input
                  type="checkbox"
                  checked={simulatedOffline}
                  onChange={(e) => setSimulatedOffline(e.target.checked)}
                  className="w-4 h-4 accent-[#0D6E5E] shrink-0"
                />
              </label>

              {autoSyncPausedReason && (
                <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-2">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                    <span>{autoSyncPausedReason}</span>
                  </div>
                  <div className="flex flex-wrap gap-2 pl-6">
                    <button
                      type="button"
                      onClick={() => openCloudComparison('compare')}
                      disabled={!isOnline || comparing || appforgeBusy}
                      className="px-2.5 py-1 rounded bg-amber-700 text-white font-medium cursor-pointer disabled:opacity-50"
                    >
                      Comparer Local / Cloud
                    </button>
                    <button
                      type="button"
                      onClick={clearAutoSyncPause}
                      className="px-2.5 py-1 rounded border border-amber-300 text-amber-900 cursor-pointer"
                    >
                      Maintenir mon état local
                    </button>
                  </div>
                </div>
              )}

              {appforgeEntitlement.licenseToken && (
                <div className="space-y-2 pt-1">
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={!isOnline || isSyncing || appforgeBusy || comparing}
                      onClick={() => openCloudComparison('push')}
                      className="inline-flex items-center gap-2 min-h-[40px] px-4 rounded-lg bg-[#0D6E5E] text-white text-xs font-medium disabled:opacity-50 cursor-pointer"
                    >
                      <UploadCloud className="w-3.5 h-3.5" />
                      <span>{comparing ? 'Comparaison...' : 'Sauvegarder sur le Cloud'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={!isOnline || isSyncing || appforgeBusy || comparing}
                      onClick={() => openCloudComparison('pull')}
                      className="inline-flex items-center gap-2 min-h-[40px] px-4 rounded-lg border border-slate-300 text-slate-800 text-xs font-medium disabled:opacity-50 cursor-pointer"
                    >
                      <DownloadCloud className="w-3.5 h-3.5" />
                      <span>Restaurer depuis le Cloud</span>
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Avant toute écriture ou restauration Cloud, un comparatif <strong>Local vs Cloud</strong> vous laisse choisir quel côté conserver.
                  </p>
                </div>
              )}

              {/* Clear Demo Data / Reload Demo */}
              <div className="pt-3 border-t border-slate-100 space-y-2">
                <div className="text-xs font-semibold text-slate-800">Données de démonstration</div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setShowClearModal(true)}
                    className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 rounded-lg border border-red-200 bg-red-50 text-red-700 text-xs font-medium hover:bg-red-100 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Effacer les données d’exemple</span>
                  </button>
                  <button
                    type="button"
                    onClick={seedSampleData}
                    className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 rounded-lg border border-slate-200 text-slate-700 text-xs font-medium hover:bg-slate-50 cursor-pointer"
                  >
                    <Database className="w-3.5 h-3.5" />
                    <span>Charger démo Madagascar</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Clean Customer-Facing License Card (NO internal Product ID / URL clutter) */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-[#0D6E5E] shrink-0" />
                  <h2 className="text-base font-semibold text-slate-900">Licence & Cloud Sync</h2>
                </div>
                <span className={`text-xs font-semibold shrink-0 ${licenseInfo.cloudUnlocked ? 'text-[#0D6E5E]' : 'text-amber-700'}`}>
                  {licenseInfo.status === 'trial'
                    ? 'Essai 7j'
                    : licenseInfo.status === 'active'
                    ? 'Active'
                    : licenseInfo.status === 'expired'
                    ? 'Expirée'
                    : 'Non activée'}
                </span>
              </div>

              <div className="rounded-lg bg-slate-50 border border-slate-200 p-3.5 text-xs text-slate-700 space-y-1">
                <div className="font-semibold text-slate-900">{licenseInfo.label}</div>
                {appforgeEntitlement.expiresAt && (
                  <div>
                    Échéance : <strong className="font-mono">{formatDateFR(appforgeEntitlement.expiresAt)}</strong>
                  </div>
                )}
                <p className="text-slate-500 leading-relaxed pt-0.5">
                  Si votre licence expire, toutes vos données locales et les exports PDF/CSV restent accessibles ; seule la sauvegarde Cloud est suspendue jusqu’au renouvellement.
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                {!licenseInfo.cloudUnlocked && licenseInfo.status !== 'expired' && (
                  <button
                    type="button"
                    disabled={appforgeBusy || !isOnline}
                    onClick={async () => {
                      const res = await activateTrial7Days();
                      setKeyMsg(res);
                    }}
                    className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 rounded-lg bg-[#0D6E5E] text-white text-xs font-medium disabled:opacity-50 cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Essai gratuit 7 jours</span>
                  </button>
                )}
                {appforgeEntitlement.licenseToken && (
                  <button
                    type="button"
                    disabled={appforgeBusy || !isOnline}
                    onClick={async () => {
                      const res = await verifyAppForgeStatus();
                      setKeyMsg(res);
                    }}
                    className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-lg border border-slate-200 text-slate-700 text-xs font-medium hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${appforgeBusy ? 'animate-spin' : ''}`} />
                    <span>Vérifier ma licence</span>
                  </button>
                )}
                {(appforgeEntitlement.licenseToken || appforgeEntitlement.revokedAt) && (
                  <button
                    type="button"
                    disabled={appforgeBusy}
                    onClick={() => deactivateLicense()}
                    className="min-h-[38px] px-3 rounded-lg border border-slate-200 text-slate-600 text-xs font-medium hover:bg-slate-50 cursor-pointer"
                  >
                    Retirer la clé
                  </button>
                )}
              </div>

              <div className="space-y-2 pt-2 border-t border-slate-100">
                <label className="block space-y-1 text-xs">
                  <span className="font-medium text-slate-700">Activer une clé de licence</span>
                  <div className="flex gap-2">
                    <input
                      value={keyInput}
                      onChange={(e) => setKeyInput(e.target.value)}
                      className="flex-1 min-h-[40px] px-3 rounded-lg border border-slate-200 font-mono text-xs uppercase"
                      placeholder="APF-XXXXX-XXXXX-XXXXX-XXXXX"
                    />
                    <button
                      type="button"
                      disabled={appforgeBusy || !keyInput.trim() || !isOnline}
                      onClick={async () => {
                        const res = await activateLicenseKey(keyInput);
                        setKeyMsg(res);
                        if (res.ok) setKeyInput('');
                      }}
                      className="inline-flex items-center gap-1 min-h-[40px] px-3.5 rounded-lg bg-slate-900 text-white text-xs font-medium disabled:opacity-50 cursor-pointer shrink-0"
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                      <span>Activer</span>
                    </button>
                  </div>
                </label>
                {keyMsg && (
                  <p className={`text-xs rounded-lg px-3 py-2 border ${keyMsg.ok ? 'text-emerald-800 bg-emerald-50 border-emerald-200' : 'text-red-700 bg-red-50 border-red-200'}`}>
                    {keyMsg.message}
                  </p>
                )}
              </div>

              <label className="flex items-start justify-between gap-3 p-3 rounded-lg border border-slate-200 text-xs cursor-pointer">
                <div className="space-y-0.5">
                  <div className="font-medium text-slate-800">Sauvegarde Cloud automatique</div>
                  <div className="text-[11px] text-slate-500 leading-snug">
                    Mode manuel recommandé. Si activée, la synchro se met automatiquement en pause dès qu’une ligne est supprimée.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={form.v3CloudSyncEnabled}
                  onChange={(e) => {
                    const next = { ...form, v3CloudSyncEnabled: e.target.checked };
                    setForm(next);
                    saveAgencySettings(next);
                  }}
                  className="w-4 h-4 accent-[#0D6E5E] mt-0.5 shrink-0"
                />
              </label>

              <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2 text-[11px] text-slate-500">
                <span>Application : {APP_IDENTIFIERS.appName}</span>
                <PWAInstallButton compact />
              </div>
            </div>
          </div>

          {/* Local Backup & Download/backup Card */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <History className="w-5 h-5 text-[#0D6E5E] shrink-0" />
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    Sauvegarde locale & dossier <span className="font-mono text-sm">Download/backup</span>
                  </h2>
                  <p className="text-xs text-slate-500">
                    Copie de sécurité automatique avant chaque suppression, restauration Cloud ou import ·{' '}
                    {lastLocalBackupAt
                      ? `Dernière : ${new Date(lastLocalBackupAt).toLocaleString('fr-FR')}`
                      : 'Aucune sauvegarde récente'}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => createManualLocalBackup(true)}
                  className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 rounded-lg bg-[#0D6E5E] text-white text-xs font-medium hover:bg-[#095246] cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Sauvegarder maintenant (.json)</span>
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 rounded-lg border border-slate-300 text-slate-800 text-xs font-medium hover:bg-slate-50 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Importer un fichier .json</span>
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json,application/json"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <label className="flex items-start justify-between gap-3 p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs cursor-pointer">
                <div className="space-y-0.5">
                  <div className="font-medium text-slate-800">Sauvegarde locale automatique quotidienne</div>
                  <div className="text-[11px] text-slate-500">
                    Crée un point de restauration interne chaque jour et écrit un fichier `.json` dans le dossier connecté (ou `Download/backup` dans l’APK Android).
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={form.autoLocalBackupEnabled ?? true}
                  onChange={(e) => {
                    const next = { ...form, autoLocalBackupEnabled: e.target.checked };
                    setForm(next);
                    saveAgencySettings(next);
                  }}
                  className="w-4 h-4 accent-[#0D6E5E] mt-0.5 shrink-0"
                />
              </label>

              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-slate-800">Dossier de sauvegarde automatique</span>
                  {isNativeAndroid ? (
                    <span className="font-mono text-[11px] text-[#0D6E5E] font-semibold">Download/backup (APK)</span>
                  ) : backupFolderName ? (
                    <span className="font-mono text-[11px] text-[#0D6E5E] font-semibold">{backupFolderName}</span>
                  ) : (
                    <span className="text-[11px] text-slate-500">Non connecté</span>
                  )}
                </div>
                {!isNativeAndroid && (
                  <div className="flex flex-wrap items-center gap-2">
                    {dirPickerSupported ? (
                      <>
                        <button
                          type="button"
                          onClick={chooseBackupFolder}
                          className="inline-flex items-center gap-1.5 min-h-[34px] px-3 rounded-lg bg-white border border-slate-300 text-slate-800 font-medium hover:bg-slate-100 cursor-pointer"
                        >
                          <FolderOpen className="w-3.5 h-3.5" />
                          <span>{backupFolderName ? 'Changer de dossier' : 'Choisir Download/backup'}</span>
                        </button>
                        {backupFolderName && (
                          <button
                            type="button"
                            onClick={disconnectBackupFolder}
                            className="text-slate-500 underline cursor-pointer"
                          >
                            Déconnecter
                          </button>
                        )}
                      </>
                    ) : (
                      <span className="text-[11px] text-slate-500">
                        Ce navigateur bloque l’écriture directe dans un dossier ; les sauvegardes restent stockées ci-dessous et téléchargeables vers <strong>Téléchargements</strong> en un clic.
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Internal rolling restore points */}
            <div className="space-y-2">
              <div className="text-xs font-semibold text-slate-800">
                Points de restauration internes automatiques ({restorePoints.length} / 8)
              </div>
              {restorePoints.length === 0 ? (
                <p className="text-xs text-slate-500 py-2">
                  Aucun point enregistré pour l’instant. Un point est créé automatiquement avant chaque suppression, restauration Cloud ou une fois par jour.
                </p>
              ) : (
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg overflow-hidden max-h-64 overflow-y-auto">
                  {restorePoints.map((pt) => (
                    <div key={pt.id} className="p-3 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <div className="font-medium text-slate-900 truncate">{pt.reason}</div>
                        <div className="text-[11px] text-slate-500 font-mono">
                          {new Date(pt.createdAt).toLocaleString('fr-FR')} · {pt.counts.vehicles} véh. · {pt.counts.clients} cli. · {pt.counts.reservations} rés. · {pt.counts.payments} paiem.
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => restoreFromRestorePoint(pt.id)}
                          className="inline-flex items-center gap-1 min-h-[32px] px-2.5 rounded-md bg-[#E8F4F1] text-[#0D6E5E] font-medium hover:bg-[#D5ECE6] cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Restaurer</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => downloadRestorePoint(pt.id)}
                          className="inline-flex items-center justify-center w-8 h-8 rounded-md border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
                          title="Télécharger ce point (.json)"
                          aria-label="Télécharger ce point"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteRestorePoint(pt.id)}
                          className="inline-flex items-center justify-center w-8 h-8 rounded-md border border-slate-200 text-slate-400 hover:text-red-600 hover:border-red-200 cursor-pointer"
                          title="Supprimer ce point"
                          aria-label="Supprimer ce point"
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

          {/* Offline Conflicts */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h2 className="text-base font-semibold text-slate-900">Conflits de réservation</h2>
            {conflicts.length === 0 ? (
              <div className="flex items-center gap-2 text-sm text-[#0D6E5E] py-2">
                <CheckCircle2 className="w-4 h-4" />
                <span>Aucun chevauchement de réservation détecté.</span>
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
                          <button
                            type="button"
                            onClick={() => resolveReservationConflict(a.id, b.id)}
                            className="w-full min-h-[36px] rounded-lg bg-[#0D6E5E] text-white font-medium cursor-pointer"
                          >
                            Conserver {a.code}
                          </button>
                        </div>
                        <div className="p-3 bg-white rounded-lg border border-slate-200 space-y-2">
                          <div className="font-mono font-semibold text-slate-900">{b.code} · {cb?.fullName}</div>
                          <div className="text-slate-600">{formatDateFR(b.startDate)} → {formatDateFR(b.endDate)}</div>
                          <button
                            type="button"
                            onClick={() => resolveReservationConflict(b.id, a.id)}
                            className="w-full min-h-[36px] rounded-lg bg-[#0D6E5E] text-white font-medium cursor-pointer"
                          >
                            Conserver {b.code}
                          </button>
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
            <h2 className="text-base font-semibold text-slate-900">Journal d’activité</h2>
            <div className="divide-y divide-slate-100 max-h-56 overflow-y-auto text-xs">
              {auditLogs.slice(0, 20).map((log) => (
                <div key={log.id} className="py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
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

      {/* TAB 2: AGENCY, OPTIONAL TVA & CONTRACT */}
      {tab === 'agency' && (
        <form onSubmit={handleSaveAgency} className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1 text-xs font-medium text-slate-700">
              <span>Raison sociale de l’agence *</span>
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 text-sm"
              />
            </label>
            <label className="block space-y-1 text-xs font-medium text-slate-700">
              <span>Slogan / activité</span>
              <input
                value={form.tagline || ''}
                onChange={(e) => setForm({ ...form, tagline: e.target.value })}
                className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 text-sm"
              />
            </label>
            <label className="block space-y-1 text-xs font-medium text-slate-700">
              <span>NIF *</span>
              <input
                required
                value={form.nif}
                onChange={(e) => setForm({ ...form, nif: e.target.value })}
                className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 text-sm font-mono"
              />
            </label>
            <label className="block space-y-1 text-xs font-medium text-slate-700">
              <span>STAT *</span>
              <input
                required
                value={form.stat}
                onChange={(e) => setForm({ ...form, stat: e.target.value })}
                className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 text-sm font-mono"
              />
            </label>
            <label className="block space-y-1 text-xs font-medium text-slate-700">
              <span>RCS</span>
              <input
                value={form.rcs || ''}
                onChange={(e) => setForm({ ...form, rcs: e.target.value })}
                className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 text-sm font-mono"
              />
            </label>
            <label className="block space-y-1 text-xs font-medium text-slate-700">
              <span>Préfixe facture PDF</span>
              <input
                value={form.invoicePrefix}
                onChange={(e) => setForm({ ...form, invoicePrefix: e.target.value.toUpperCase() })}
                className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 text-sm font-mono uppercase"
              />
            </label>
            <label className="block space-y-1 text-xs font-medium text-slate-700">
              <span>Téléphone</span>
              <input
                value={form.phone || ''}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 text-sm font-mono"
              />
            </label>
            <label className="block space-y-1 text-xs font-medium text-slate-700">
              <span>Email</span>
              <input
                type="email"
                value={form.email || ''}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 text-sm"
              />
            </label>
            <label className="block space-y-1 text-xs font-medium text-slate-700">
              <span>Adresse</span>
              <input
                value={form.address || ''}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 text-sm"
              />
            </label>
            <label className="block space-y-1 text-xs font-medium text-slate-700">
              <span>Ville</span>
              <input
                value={form.city || ''}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
                className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 text-sm"
              />
            </label>
            <label className="block space-y-1 text-xs font-medium text-slate-700">
              <span>Frais de retard / heure (Ar)</span>
              <input
                type="number"
                min={0}
                value={form.lateFeePerHour}
                onChange={(e) => setForm({ ...form, lateFeePerHour: Number(e.target.value) })}
                className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 text-sm font-mono"
              />
            </label>
            <label className="block space-y-1 text-xs font-medium text-slate-700">
              <span>Forfait 1/4 réservoir manquant (Ar)</span>
              <input
                type="number"
                min={0}
                value={form.fuelMissingFee}
                onChange={(e) => setForm({ ...form, fuelMissingFee: Number(e.target.value) })}
                className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 text-sm font-mono"
              />
            </label>

            {/* Optional TVA Toggle */}
            <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-xl bg-slate-50 border border-slate-200">
              <div className="space-y-1">
                <label className="flex items-center gap-2.5 text-sm font-medium text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.tvaEnabled}
                    onChange={(e) => setForm({ ...form, tvaEnabled: e.target.checked })}
                    className="w-4 h-4 accent-[#0D6E5E]"
                  />
                  <span>Activer la TVA (optionnel)</span>
                </label>
                <p className="text-[11px] text-slate-500 pl-6">
                  Désactivée : facturation en régime HT (sans TVA). Activée : TVA ajoutée sur les nouvelles réservations et factures.
                </p>
              </div>
              <label className="block space-y-1 text-xs font-medium text-slate-700">
                <span>Taux de TVA (%) — 20 % par défaut</span>
                <input
                  disabled={!form.tvaEnabled}
                  type="number"
                  min={0}
                  max={50}
                  step={0.5}
                  value={form.tvaRate}
                  onChange={(e) => setForm({ ...form, tvaRate: Number(e.target.value) })}
                  className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 text-sm font-mono bg-white disabled:bg-slate-100"
                />
              </label>
            </div>
          </div>

          <label className="block space-y-1.5 text-xs font-medium text-slate-700">
            <span>Conditions générales du contrat de location (intégrées aux PDF)</span>
            <textarea
              rows={8}
              value={form.contractTerms}
              onChange={(e) => setForm({ ...form, contractTerms: e.target.value })}
              className="w-full px-3 py-2.5 rounded-lg border border-slate-200 text-xs leading-relaxed"
            />
          </label>

          <div className="flex justify-end pt-2 border-t border-slate-100">
            <button type="submit" className="min-h-[44px] px-6 rounded-lg bg-[#0D6E5E] text-white text-sm font-medium cursor-pointer">
              Enregistrer les paramètres
            </button>
          </div>
        </form>
      )}

      {/* TAB 3: AUTOMATIC PUSH ALERTS */}
      {tab === 'alerts' && (
        <div className="space-y-5">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex items-center gap-2">
              <BellRing className="w-5 h-5 text-[#0D6E5E]" />
              <h2 className="text-base font-semibold text-slate-900">Notifications push automatiques</h2>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Recevez automatiquement une notification avant l’échéance des <strong>visites techniques</strong>, <strong>assurances</strong>, <strong>vidanges</strong> et <strong>permis chauffeurs</strong>.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-slate-200 text-xs cursor-pointer">
                <span className="font-medium text-slate-800">Activer les alertes automatiques</span>
                <input
                  type="checkbox"
                  checked={form.notificationsEnabled ?? true}
                  onChange={(e) => {
                    const next = { ...form, notificationsEnabled: e.target.checked };
                    setForm(next);
                    saveAgencySettings(next);
                  }}
                  className="w-4 h-4 accent-[#0D6E5E]"
                />
              </label>

              <label className="block space-y-1 text-xs font-medium text-slate-700">
                <span>Délai d’alerte avant échéance</span>
                <select
                  value={form.alertLeadDays ?? 30}
                  onChange={(e) => {
                    const next = { ...form, alertLeadDays: Number(e.target.value) };
                    setForm(next);
                    saveAgencySettings(next);
                  }}
                  className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 text-sm bg-white"
                >
                  <option value={7}>7 jours avant</option>
                  <option value={15}>15 jours avant</option>
                  <option value={30}>30 jours avant</option>
                  <option value={45}>45 jours avant</option>
                  <option value={60}>60 jours avant</option>
                </select>
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={handleEnableNotifs}
                className="min-h-[40px] px-4 rounded-lg bg-[#0D6E5E] text-white text-xs font-medium cursor-pointer"
              >
                {notifPerm === 'granted' ? 'Notifications autorisées' : 'Autoriser les notifications'}
              </button>
              <button
                type="button"
                onClick={handleTestNotif}
                className="min-h-[40px] px-4 rounded-lg border border-slate-300 text-slate-800 text-xs font-medium cursor-pointer"
              >
                Tester une notification
              </button>
              <span className="text-xs text-slate-500">
                Statut navigateur :{' '}
                <strong>
                  {notifPerm === 'granted'
                    ? 'Autorisé'
                    : notifPerm === 'denied'
                    ? 'Bloqué'
                    : notifPerm === 'unsupported'
                    ? 'Non supporté'
                    : 'En attente'}
                </strong>
              </span>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900">
              Échéances détectées ({expiryAlerts.length})
            </h3>
            {expiryAlerts.length === 0 ? (
              <p className="text-sm text-[#0D6E5E] flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4" />
                <span>Aucune échéance critique dans les {form.alertLeadDays ?? 30} prochains jours.</span>
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {expiryAlerts.map((a) => (
                  <div key={a.id} className="py-2.5 flex items-start gap-3 text-xs">
                    <AlertTriangle className={`w-4 h-4 mt-0.5 shrink-0 ${a.level === 'high' ? 'text-red-600' : 'text-amber-600'}`} />
                    <div>
                      <div className="font-semibold text-slate-900">{a.title}</div>
                      <div className="text-slate-600">{a.body}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Confirmation Modal for clearing demo data */}
      <Modal
        open={showClearModal}
        onClose={() => setShowClearModal(false)}
        title="Effacer les données d’exemple ?"
        size="md"
      >
        <div className="space-y-4 text-sm text-slate-600">
          <p>
            Cette action supprime tous les véhicules, clients, chauffeurs, réservations, paiements, maintenances et dépenses enregistrés localement afin de repartir d’une <strong>base vierge</strong>. Les paramètres légaux de l’agence et votre licence sont conservés.
          </p>
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setShowClearModal(false)}
              className="min-h-[42px] px-4 rounded-lg border border-slate-200 text-sm cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="button"
              onClick={async () => {
                await clearDemoData();
                setShowClearModal(false);
              }}
              className="min-h-[42px] px-5 rounded-lg bg-red-600 text-white text-sm font-medium hover:bg-red-700 cursor-pointer"
            >
              Confirmer l’effacement
            </button>
          </div>
        </div>
      </Modal>

      {/* Local vs Cloud Comparison Modal */}
      <Modal
        open={Boolean(compareState)}
        onClose={() => setCompareState(null)}
        title="Comparer Local vs Cloud avant synchro"
        size="lg"
      >
        {compareState && (
          <div className="space-y-4 text-xs">
            {compareState.hasPotentialLoss && (
              <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <span>
                  <strong>Attention :</strong> votre base locale contient moins de données que la sauvegarde Cloud (possible suppression accidentelle). Vérifiez avant de copier le local vers le Cloud.
                </span>
              </div>
            )}

            {!compareState.exists ? (
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-slate-700">
                Aucune sauvegarde existante dans le Cloud pour cette licence. Vous pouvez envoyer votre base locale ({localCountsNow.total} éléments).
              </div>
            ) : (
              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="py-2 px-3 text-left">Module</th>
                      <th className="py-2 px-3 text-right">Local (cet appareil)</th>
                      <th className="py-2 px-3 text-right">Cloud (sauvegardé)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-mono">
                    {([
                      ['Véhicules', 'vehicles'],
                      ['Clients', 'clients'],
                      ['Chauffeurs', 'drivers'],
                      ['Réservations', 'reservations'],
                      ['Paiements', 'payments'],
                      ['Maintenances', 'maintenance'],
                      ['Dépenses', 'expenses'],
                    ] as const).map(([label, key]) => {
                      const loc = compareState.localCounts[key];
                      const cld = compareState.cloudCounts?.[key] ?? 0;
                      const diff = loc < cld;
                      return (
                        <tr key={key} className={diff ? 'bg-amber-50/70' : ''}>
                          <td className="py-2 px-3 font-sans text-slate-800">{label}</td>
                          <td className={`py-2 px-3 text-right font-semibold ${diff ? 'text-amber-800' : 'text-slate-900'}`}>
                            {loc}
                          </td>
                          <td className="py-2 px-3 text-right text-slate-700">{cld}</td>
                        </tr>
                      );
                    })}
                    <tr className="bg-slate-50 font-semibold border-t border-slate-200">
                      <td className="py-2 px-3 font-sans">Total lignes</td>
                      <td className="py-2 px-3 text-right">{compareState.localCounts.total}</td>
                      <td className="py-2 px-3 text-right">{compareState.cloudCounts?.total ?? 0}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            )}

            {compareState.updatedAt && (
              <p className="text-[11px] text-slate-500">
                Dernière sauvegarde Cloud :{' '}
                <strong className="font-mono">
                  {new Date(compareState.updatedAt).toLocaleString('fr-FR')}
                </strong>
              </p>
            )}

            <div className="flex flex-wrap justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setCompareState(null)}
                className="min-h-[40px] px-4 rounded-lg border border-slate-200 text-slate-700 cursor-pointer"
              >
                Annuler
              </button>
              {compareState.exists && compareState.cloudSnapshot && (
                <button
                  type="button"
                  disabled={appforgeBusy}
                  onClick={async () => {
                    await pullAppForgeSnapshot(compareState.cloudSnapshot);
                    setCompareState(null);
                  }}
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-lg bg-slate-900 text-white font-medium disabled:opacity-50 cursor-pointer"
                >
                  <DownloadCloud className="w-3.5 h-3.5" />
                  <span>Restaurer le Cloud vers local</span>
                </button>
              )}
              <button
                type="button"
                disabled={appforgeBusy}
                onClick={async () => {
                  await pushAppForgeSnapshot({ force: true });
                  setCompareState(null);
                }}
                className={`inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-lg text-white font-medium disabled:opacity-50 cursor-pointer ${
                  compareState.hasPotentialLoss ? 'bg-amber-700 hover:bg-amber-800' : 'bg-[#0D6E5E] hover:bg-[#095246]'
                }`}
              >
                <UploadCloud className="w-3.5 h-3.5" />
                <span>
                  {compareState.hasPotentialLoss ? 'Forcer copie local → Cloud' : 'Copier le local vers Cloud'}
                </span>
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* JSON Backup Import Confirmation Modal */}
      <Modal
        open={Boolean(pendingImport)}
        onClose={() => setPendingImport(null)}
        title="Confirmer l’import de la sauvegarde"
        size="md"
      >
        {pendingImport && (
          <div className="space-y-4 text-xs text-slate-600">
            <p>
              Fichier : <strong className="font-mono text-slate-900">{pendingImport.filename}</strong>
            </p>
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 font-mono text-slate-800 space-y-1">
              <div>{pendingImport.counts.vehicles} véhicules · {pendingImport.counts.clients} clients</div>
              <div>{pendingImport.counts.reservations} réservations · {pendingImport.counts.payments} paiements</div>
              <div>{pendingImport.counts.maintenance} maintenances · {pendingImport.counts.expenses} dépenses</div>
            </div>
            <p className="text-[11px] text-slate-500">
              Un point de restauration interne de votre état actuel sera créé automatiquement avant l’import.
            </p>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setPendingImport(null)}
                className="min-h-[40px] px-4 rounded-lg border border-slate-200 text-sm cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={async () => {
                  await importJsonBackup(pendingImport.payload);
                  setPendingImport(null);
                }}
                className="min-h-[40px] px-5 rounded-lg bg-[#0D6E5E] text-white text-sm font-medium cursor-pointer"
              >
                Restaurer ce fichier
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
