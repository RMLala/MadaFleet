import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  addDaysISO,
  datesOverlap,
  generateId,
  getDeviceId,
  getOfficialInvoiceNumber,
  todayISO,
} from '../lib/format';
import {
  appforgeActivateLicense,
  appforgeCheckStatus,
  appforgePullSnapshot,
  appforgePushSnapshot,
  appforgeStartTrial,
  evaluateAppForgeEntitlement,
  loadEntitlement,
  resetEntitlement,
  type AppForgeEntitlement,
} from '../lib/appforgeClient';
import {
  computeExpiryAlerts,
  dispatchDailyExpiryNotifications,
  type ExpiryAlert,
} from '../lib/notifications';
import {
  appendRestorePoint,
  buildCompactPayload,
  computeBackupCounts,
  downloadJsonBackup,
  forgetBackupDirectory,
  formatBackupFilename,
  getLastDailyBackupDay,
  getSavedBackupDirectoryName,
  loadRestorePoints,
  markDailyBackupDone,
  pickBackupDirectory,
  removeRestorePoint,
  tryAutoWriteToBackupFolder,
  type BackupCounts,
  type LocalRestorePoint,
  type MadaFleetBackupPayload,
} from '../lib/backupService';
import { createDefaultAgencySettings, createInitialSeedData } from '../lib/seedData';
import {
  DEFAULT_MAINTENANCE_CATEGORIES,
  type AgencySettings,
  type AuditLog,
  type Client,
  type Driver,
  type DriverPayment,
  type Expense,
  type LicenseStatus,
  type MaintenanceRecord,
  type Payment,
  type PendingMutation,
  type Reservation,
  type UserProfile,
  type UserRole,
  type Vehicle,
  type WorkspaceMode,
} from '../types';

const STORAGE_KEY = 'madafleet_offline_store_v2';
const MODE_KEY = 'madafleet_workspace_mode_v2';
const INV_SEQ_KEY = 'madafleet_invoice_seq_v2';

interface LocalSnapshot {
  agency: AgencySettings;
  vehicles: Vehicle[];
  clients: Client[];
  drivers: Driver[];
  driverPayments: DriverPayment[];
  reservations: Reservation[];
  payments: Payment[];
  maintenance: MaintenanceRecord[];
  expenses: Expense[];
  auditLogs: AuditLog[];
  pendingMutations: PendingMutation[];
  lastSyncedAt: string | null;
}

export interface ToastItem {
  id: string;
  type: 'success' | 'error' | 'info' | 'warning';
  message: string;
}

function createSampleDrivers(): Driver[] {
  const now = new Date().toISOString();
  const today = todayISO();
  return [
    {
      id: 'drv_rabe',
      fullName: 'Jean-Baptiste Rabe',
      phone: '+261 34 11 223 44',
      licenseNumber: 'B-101-88412',
      licenseExpiry: addDaysISO(today, 22),
      dailyPrimeRate: 30000,
      status: 'actif',
      notes: 'Spécialiste RN7 et circuits touristiques Sud.',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'drv_rakoto',
      fullName: 'Hery Rakotoarisoa',
      phone: '+261 33 55 901 22',
      licenseNumber: 'D-101-44290',
      licenseExpiry: addDaysISO(today, 280),
      dailyPrimeRate: 35000,
      status: 'actif',
      notes: 'Permis transport en commun (Sprinter 14 places).',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'drv_andry',
      fullName: 'Andry Randrianarivo',
      phone: '+261 32 77 410 88',
      licenseNumber: 'B-101-73915',
      licenseExpiry: addDaysISO(today, 190),
      dailyPrimeRate: 25000,
      status: 'actif',
      notes: 'Transferts Ivato VIP et missions corporate.',
      createdAt: now,
      updatedAt: now,
    },
  ];
}

function createEmptyStore(deviceId: string): LocalSnapshot {
  const baseAgency = createDefaultAgencySettings('local');
  return {
    agency: baseAgency,
    vehicles: [],
    clients: [],
    drivers: [],
    driverPayments: [],
    reservations: [],
    payments: [],
    maintenance: [],
    expenses: [],
    auditLogs: [
      {
        id: generateId('log'),
        action: 'BASE_VIERGE',
        entityType: 'systeme',
        entityId: 'local',
        message: 'Données d’exemple effacées : base vierge prête pour la saisie réelle.',
        deviceId,
        actorUid: 'local',
        createdAt: new Date().toISOString(),
      },
    ],
    pendingMutations: [],
    lastSyncedAt: null,
  };
}

function loadLocalSnapshot(): LocalSnapshot {
  const deviceId = getDeviceId();
  try {
    const raw =
      localStorage.getItem(STORAGE_KEY) || localStorage.getItem('madafleet_offline_store_v1');
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<LocalSnapshot>;
      if (parsed && parsed.agency && Array.isArray(parsed.vehicles)) {
        const mergedAgency: AgencySettings = {
          ...createDefaultAgencySettings('local'),
          ...parsed.agency,
          tvaEnabled: parsed.agency.tvaEnabled ?? false,
          tvaRate: typeof parsed.agency.tvaRate === 'number' ? parsed.agency.tvaRate : 20,
          alertLeadDays: typeof parsed.agency.alertLeadDays === 'number' ? parsed.agency.alertLeadDays : 30,
          notificationsEnabled: parsed.agency.notificationsEnabled ?? true,
          autoLocalBackupEnabled: parsed.agency.autoLocalBackupEnabled ?? true,
          maintenanceCategories:
            Array.isArray(parsed.agency.maintenanceCategories) && parsed.agency.maintenanceCategories.length > 0
              ? parsed.agency.maintenanceCategories
              : [...DEFAULT_MAINTENANCE_CATEGORIES],
          v3LicenseEnabled: parsed.agency.v3LicenseEnabled ?? true,
          v3LicensePlan: parsed.agency.v3LicensePlan || 'none',
          v3CloudSyncEnabled: parsed.agency.v3CloudSyncEnabled ?? false,
        };
        return {
          agency: mergedAgency,
          vehicles: parsed.vehicles || [],
          clients: parsed.clients || [],
          drivers: parsed.drivers || (parsed.vehicles.length > 0 ? createSampleDrivers() : []),
          driverPayments: parsed.driverPayments || [],
          reservations: parsed.reservations || [],
          payments: parsed.payments || [],
          maintenance: (parsed.maintenance || []).map((m) => ({ ...m, paid: m.paid ?? true })),
          expenses: (parsed.expenses || []).map((e) => ({ ...e, paid: e.paid ?? true })),
          auditLogs: parsed.auditLogs || [],
          pendingMutations: parsed.pendingMutations || [],
          lastSyncedAt: parsed.lastSyncedAt || null,
        };
      }
    }
  } catch {
    // ignore corrupt cache
  }
  const seed = createInitialSeedData('local', deviceId);
  return {
    agency: seed.agency,
    vehicles: seed.vehicles,
    clients: seed.clients,
    drivers: createSampleDrivers(),
    driverPayments: [],
    reservations: seed.reservations,
    payments: seed.payments,
    maintenance: seed.maintenance.map((m) => ({ ...m, paid: true })),
    expenses: seed.expenses.map((e) => ({ ...e, paid: true })),
    auditLogs: [
      {
        id: generateId('log'),
        action: 'INITIALISATION',
        entityType: 'systeme',
        entityId: 'local',
        message: 'Données de démonstration Madagascar prêtes en mode hors ligne.',
        deviceId,
        actorUid: 'local',
        createdAt: new Date().toISOString(),
      },
    ],
    pendingMutations: [],
    lastSyncedAt: null,
  };
}

function nextInvoiceSeq(): number {
  try {
    const next = Number(localStorage.getItem(INV_SEQ_KEY) || '0') + 1;
    localStorage.setItem(INV_SEQ_KEY, String(next));
    return next;
  } catch {
    return Math.floor(Date.now() % 9000) + 1;
  }
}

interface AppContextValue {
  authReady: boolean;
  workspaceMode: WorkspaceMode | null;
  isAdmin: boolean;
  isOnline: boolean;
  browserOnline: boolean;
  simulatedOffline: boolean;
  setSimulatedOffline: (v: boolean) => void;
  isSyncing: boolean;
  lastSyncedAt: string | null;
  deviceId: string;
  userDisplayName: string;
  staffList: UserProfile[];

  agency: AgencySettings;
  vehicles: Vehicle[];
  clients: Client[];
  drivers: Driver[];
  driverPayments: DriverPayment[];
  reservations: Reservation[];
  payments: Payment[];
  maintenance: MaintenanceRecord[];
  expenses: Expense[];
  auditLogs: AuditLog[];
  pendingMutations: PendingMutation[];
  conflicts: Array<{ a: Reservation; b: Reservation }>;
  provisionalInvoices: Reservation[];
  expiryAlerts: ExpiryAlert[];

  toasts: ToastItem[];
  pushToast: (message: string, type?: ToastItem['type']) => void;
  dismissToast: (id: string) => void;

  enterLocalMode: () => void;
  enterCloudMode: () => void;
  logout: () => void;
  seedSampleData: () => Promise<void>;
  clearDemoData: () => Promise<void>;
  syncNow: () => Promise<void>;

  saveVehicle: (
    v: Omit<Vehicle, 'createdBy' | 'updatedBy' | 'version' | 'createdAt' | 'updatedAt'> &
      Partial<Pick<Vehicle, 'createdBy' | 'createdAt' | 'version'>>
  ) => Promise<void>;
  deleteVehicle: (id: string) => Promise<void>;
  saveClient: (
    c: Omit<Client, 'createdBy' | 'updatedBy' | 'version' | 'createdAt' | 'updatedAt'> &
      Partial<Pick<Client, 'createdBy' | 'createdAt' | 'version'>>
  ) => Promise<void>;
  deleteClient: (id: string) => Promise<void>;
  saveDriver: (d: Omit<Driver, 'createdAt' | 'updatedAt'> & Partial<Pick<Driver, 'createdAt'>>) => Promise<void>;
  deleteDriver: (id: string) => Promise<void>;
  addDriverPayment: (p: Omit<DriverPayment, 'createdAt'>, recordAsExpense?: boolean) => Promise<void>;
  deleteDriverPayment: (id: string) => Promise<void>;
  saveReservation: (
    r: Omit<
      Reservation,
      'createdBy' | 'updatedBy' | 'version' | 'createdAt' | 'updatedAt' | 'deviceId' | 'clientMutationId'
    > &
      Partial<Pick<Reservation, 'createdBy' | 'createdAt' | 'version' | 'deviceId' | 'clientMutationId'>>
  ) => Promise<void>;
  deleteReservation: (id: string) => Promise<void>;
  addPayment: (p: Omit<Payment, 'createdBy' | 'createdAt' | 'clientMutationId'>) => Promise<void>;
  deletePayment: (id: string) => Promise<void>;
  saveMaintenance: (
    m: Omit<MaintenanceRecord, 'createdBy' | 'updatedBy' | 'createdAt' | 'updatedAt'> &
      Partial<Pick<MaintenanceRecord, 'createdBy' | 'createdAt'>>
  ) => Promise<void>;
  deleteMaintenance: (id: string) => Promise<void>;
  addExpense: (e: Omit<Expense, 'createdBy' | 'createdAt'>) => Promise<void>;
  deleteExpense: (id: string) => Promise<void>;
  saveAgencySettings: (s: AgencySettings) => Promise<void>;
  updateStaffRole: (uid: string, role: UserRole, active: boolean) => Promise<void>;

  issueInvoiceForReservation: (reservationId: string) => Promise<string>;
  upgradeProvisionalInvoices: () => Promise<number>;
  resolveReservationConflict: (keepId: string, cancelId: string, note?: string) => Promise<void>;
  markConflictResolved: (id: string, note: string) => Promise<void>;

  appforgeEntitlement: AppForgeEntitlement;
  appforgeBusy: boolean;
  verifyAppForgeStatus: () => Promise<{ ok: boolean; message: string }>;
  compareLocalWithCloud: () => Promise<{
    ok: boolean;
    message?: string;
    exists: boolean;
    revision: number;
    updatedAt?: string;
    localCounts: BackupCounts;
    cloudCounts: BackupCounts | null;
    cloudSnapshot: Partial<LocalSnapshot> | null;
    hasPotentialLoss: boolean;
  }>;
  pushAppForgeSnapshot: (opts?: { force?: boolean }) => Promise<{ ok: boolean; message: string }>;
  pullAppForgeSnapshot: (prefetchedSnapshot?: Partial<LocalSnapshot> | null) => Promise<{ ok: boolean; message: string }>;

  autoSyncPausedReason: string | null;
  clearAutoSyncPause: () => void;
  restorePoints: LocalRestorePoint[];
  backupFolderName: string | null;
  lastLocalBackupAt: string | null;
  createManualLocalBackup: (downloadToo?: boolean) => Promise<{ ok: boolean; message: string }>;
  restoreFromRestorePoint: (id: string) => Promise<void>;
  deleteRestorePoint: (id: string) => void;
  downloadRestorePoint: (id: string) => void;
  importJsonBackup: (payload: MadaFleetBackupPayload) => Promise<void>;
  chooseBackupFolder: () => Promise<{ ok: boolean; message: string }>;
  disconnectBackupFolder: () => Promise<void>;

  licenseInfo: {
    status: LicenseStatus;
    daysLeft: number | null;
    cloudUnlocked: boolean;
    writesAllowed: boolean;
    label: string;
  };
  activateTrial7Days: () => Promise<{ ok: boolean; message: string }>;
  activateLicenseKey: (key: string) => Promise<{ ok: boolean; message: string }>;
  deactivateLicense: () => Promise<void>;
  updateMaintenanceCategories: (categories: string[]) => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const deviceId = useMemo(() => getDeviceId(), []);
  const initialSnap = useMemo(() => loadLocalSnapshot(), []);

  const [workspaceMode, setWorkspaceMode] = useState<WorkspaceMode | null>(() => {
    try {
      const m = localStorage.getItem(MODE_KEY);
      if (m === 'local' || m === 'cloudflare') return m;
    } catch {
      // ignore
    }
    return null;
  });

  const [browserOnline, setBrowserOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [simulatedOffline, setSimulatedOffline] = useState(false);
  const isOnline = browserOnline && !simulatedOffline;

  const [isSyncing, setIsSyncing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(initialSnap.lastSyncedAt);
  const [appforgeEntitlement, setAppforgeEntitlement] = useState<AppForgeEntitlement>(() => loadEntitlement());
  const [appforgeBusy, setAppforgeBusy] = useState(false);

  const [agency, setAgency] = useState<AgencySettings>(initialSnap.agency);
  const [vehicles, setVehicles] = useState<Vehicle[]>(initialSnap.vehicles);
  const [clients, setClients] = useState<Client[]>(initialSnap.clients);
  const [drivers, setDrivers] = useState<Driver[]>(initialSnap.drivers);
  const [driverPayments, setDriverPayments] = useState<DriverPayment[]>(initialSnap.driverPayments);
  const [reservations, setReservations] = useState<Reservation[]>(initialSnap.reservations);
  const [payments, setPayments] = useState<Payment[]>(initialSnap.payments);
  const [maintenance, setMaintenance] = useState<MaintenanceRecord[]>(initialSnap.maintenance);
  const [expenses, setExpenses] = useState<Expense[]>(initialSnap.expenses);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>(initialSnap.auditLogs);
  const [pendingMutations, setPendingMutations] = useState<PendingMutation[]>(initialSnap.pendingMutations);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [autoSyncPausedReason, setAutoSyncPausedReason] = useState<string | null>(null);
  const [restorePoints, setRestorePoints] = useState<LocalRestorePoint[]>(() => loadRestorePoints());
  const [backupFolderName, setBackupFolderName] = useState<string | null>(null);
  const [lastLocalBackupAt, setLastLocalBackupAt] = useState<string | null>(() => {
    const pts = loadRestorePoints();
    return pts[0]?.createdAt || null;
  });
  const dirtyRef = useRef(false);
  const lastKnownCloudCountRef = useRef<number | null>(null);
  const dailyBackupRanRef = useRef(false);

  const pushToast = useCallback((message: string, type: ToastItem['type'] = 'info') => {
    const id = generateId('toast');
    setToasts((prev) => [...prev.slice(-3), { id, type, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Network listeners
  useEffect(() => {
    const onOnline = () => setBrowserOnline(true);
    const onOffline = () => setBrowserOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // Persist local snapshot immediately on every change (offline-first source of truth)
  useEffect(() => {
    try {
      const snap: LocalSnapshot = {
        agency,
        vehicles,
        clients,
        drivers,
        driverPayments,
        reservations,
        payments,
        maintenance,
        expenses,
        auditLogs: auditLogs.slice(0, 120),
        pendingMutations,
        lastSyncedAt,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(snap));
    } catch {
      // ignore quota warnings
    }
  }, [
    agency,
    vehicles,
    clients,
    drivers,
    driverPayments,
    reservations,
    payments,
    maintenance,
    expenses,
    auditLogs,
    pendingMutations,
    lastSyncedAt,
  ]);

  const licenseInfo = useMemo(
    () => evaluateAppForgeEntitlement(appforgeEntitlement, agency.v3LicenseEnabled),
    [appforgeEntitlement, agency.v3LicenseEnabled]
  );

  // Automatic online license check against Cloudflare Worker
  useEffect(() => {
    if (!isOnline || !agency.v3LicenseEnabled || !appforgeEntitlement.licenseToken) return;
    let cancelled = false;
    appforgeCheckStatus().then((res) => {
      if (cancelled) return;
      setAppforgeEntitlement(res.entitlement);
      if (res.state === 'expired' || res.state === 'revoked') {
        pushToast(res.message, 'warning');
      }
    });
    return () => {
      cancelled = true;
    };
  }, [isOnline, agency.v3LicenseEnabled]); // eslint-disable-line react-hooks/exhaustive-deps

  // Expiry alerts & automatic daily browser/PWA push notifications
  const expiryAlerts = useMemo(
    () => computeExpiryAlerts(vehicles, drivers, agency.alertLeadDays ?? 30),
    [vehicles, drivers, agency.alertLeadDays]
  );

  useEffect(() => {
    if (!agency.notificationsEnabled || expiryAlerts.length === 0) return;
    dispatchDailyExpiryNotifications(expiryAlerts, true);
  }, [agency.notificationsEnabled, expiryAlerts]);

  // Load saved Download/backup directory name from IndexedDB on mount
  useEffect(() => {
    getSavedBackupDirectoryName().then((name) => {
      if (name) setBackupFolderName(name);
    });
  }, []);

  const getCurrentBackupData = useCallback(
    () => ({
      agency,
      vehicles,
      clients,
      drivers,
      driverPayments,
      reservations,
      payments,
      maintenance,
      expenses,
      auditLogs,
    }),
    [agency, vehicles, clients, drivers, driverPayments, reservations, payments, maintenance, expenses, auditLogs]
  );

  const captureSafetyRestorePoint = useCallback(
    (reason: string, alsoAutoWriteFolder = false) => {
      const data = getCurrentBackupData();
      const nextPoints = appendRestorePoint(data, reason);
      setRestorePoints(nextPoints);
      setLastLocalBackupAt(nextPoints[0]?.createdAt || new Date().toISOString());
      if (alsoAutoWriteFolder) {
        const payload = buildCompactPayload(data, reason, true);
        tryAutoWriteToBackupFolder(payload).catch(() => {
          // silent fallback: internal restore point is already saved
        });
      }
    },
    [getCurrentBackupData]
  );

  // Automatic daily local backup (internal restore point + Download/backup if linked or Android APK)
  useEffect(() => {
    if (dailyBackupRanRef.current) return;
    if (!(agency.autoLocalBackupEnabled ?? true)) return;
    const today = todayISO();
    const counts = computeBackupCounts(getCurrentBackupData());
    if (counts.total === 0) return;
    dailyBackupRanRef.current = true;
    if (getLastDailyBackupDay() === today) return;

    const reason = `Sauvegarde auto quotidienne (${today})`;
    const data = getCurrentBackupData();
    const nextPoints = appendRestorePoint(data, reason);
    setRestorePoints(nextPoints);
    setLastLocalBackupAt(nextPoints[0]?.createdAt || new Date().toISOString());
    markDailyBackupDone(today);

    const payload = buildCompactPayload(data, reason, true);
    tryAutoWriteToBackupFolder(payload, formatBackupFilename('madafleet-auto')).then((res) => {
      if (res.written && res.locationLabel) {
        pushToast(`Sauvegarde auto enregistrée : ${res.locationLabel}`, 'info');
      }
    });
  }, [agency.autoLocalBackupEnabled, getCurrentBackupData, pushToast]);

  const appendLog = useCallback(
    async (action: string, entityType: string, entityId: string, message: string) => {
      const log: AuditLog = {
        id: generateId('log'),
        action,
        entityType,
        entityId,
        message,
        deviceId,
        actorUid: 'local',
        createdAt: new Date().toISOString(),
      };
      setAuditLogs((prev) => [log, ...prev.slice(0, 99)]);
    },
    [deviceId]
  );

  const conflicts = useMemo(() => {
    const active = reservations.filter((r) => !r.archived && r.status !== 'annulee' && r.status !== 'terminee');
    const pairs: Array<{ a: Reservation; b: Reservation }> = [];
    for (let i = 0; i < active.length; i++) {
      for (let j = i + 1; j < active.length; j++) {
        if (
          active[i].vehicleId === active[j].vehicleId &&
          datesOverlap(active[i].startDate, active[i].endDate, active[j].startDate, active[j].endDate)
        ) {
          pairs.push({ a: active[i], b: active[j] });
        }
      }
    }
    return pairs;
  }, [reservations]);

  const provisionalInvoices = useMemo(
    () => reservations.filter((r) => r.invoiceStatus === 'provisoire'),
    [reservations]
  );

  const markDirty = useCallback(() => {
    dirtyRef.current = true;
    setPendingMutations((prev) => {
      if (prev.length >= 1) return prev;
      return [
        {
          id: generateId('mut'),
          collection: 'agencies',
          docId: 'main',
          op: 'set',
          createdAt: new Date().toISOString(),
          attempts: 0,
        },
      ];
    });
  }, []);

  const compareLocalWithCloud = useCallback(async () => {
    const localCounts = computeBackupCounts({
      vehicles,
      clients,
      drivers,
      driverPayments,
      reservations,
      payments,
      maintenance,
      expenses,
    });
    if (!isOnline) {
      return {
        ok: false,
        message: 'Hors ligne : impossible de contacter le Cloud pour comparer.',
        exists: false,
        revision: 0,
        localCounts,
        cloudCounts: null,
        cloudSnapshot: null,
        hasPotentialLoss: false,
      };
    }
    if (!appforgeEntitlement.licenseToken) {
      return {
        ok: false,
        message: 'Activez votre essai 7 jours ou une clé de licence pour comparer avec le Cloud.',
        exists: false,
        revision: 0,
        localCounts,
        cloudCounts: null,
        cloudSnapshot: null,
        hasPotentialLoss: false,
      };
    }
    setAppforgeBusy(true);
    try {
      const res = await appforgePullSnapshot<Partial<LocalSnapshot>>('madafleet');
      setAppforgeEntitlement(res.entitlement);
      if (!res.snapshot) {
        lastKnownCloudCountRef.current = 0;
        return {
          ok: true,
          exists: false,
          revision: res.revision,
          updatedAt: res.updatedAt,
          localCounts,
          cloudCounts: null,
          cloudSnapshot: null,
          hasPotentialLoss: false,
        };
      }
      const cloudCounts = computeBackupCounts(res.snapshot);
      lastKnownCloudCountRef.current = cloudCounts.total;
      const hasPotentialLoss =
        localCounts.total < cloudCounts.total ||
        localCounts.vehicles < cloudCounts.vehicles ||
        localCounts.clients < cloudCounts.clients ||
        localCounts.reservations < cloudCounts.reservations ||
        localCounts.payments < cloudCounts.payments ||
        localCounts.expenses < cloudCounts.expenses;
      return {
        ok: true,
        exists: true,
        revision: res.revision,
        updatedAt: res.updatedAt || (res.snapshot as { exportedAt?: string }).exportedAt,
        localCounts,
        cloudCounts,
        cloudSnapshot: res.snapshot,
        hasPotentialLoss,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erreur lors de la comparaison avec le Cloud.';
      return {
        ok: false,
        message: msg,
        exists: false,
        revision: 0,
        localCounts,
        cloudCounts: null,
        cloudSnapshot: null,
        hasPotentialLoss: false,
      };
    } finally {
      setAppforgeBusy(false);
    }
  }, [
    isOnline,
    appforgeEntitlement.licenseToken,
    vehicles,
    clients,
    drivers,
    driverPayments,
    reservations,
    payments,
    maintenance,
    expenses,
  ]);

  const pushAppForgeSnapshot = useCallback(
    async (opts?: { force?: boolean }): Promise<{ ok: boolean; message: string }> => {
      if (!isOnline) {
        return { ok: false, message: 'Hors ligne : sauvegarde conservée localement sur cet appareil.' };
      }
      if (!appforgeEntitlement.licenseToken) {
        return {
          ok: false,
          message: 'Activez votre essai 7 jours ou une clé de licence pour activer la sauvegarde Cloud.',
        };
      }
      const localCounts = computeBackupCounts({
        vehicles,
        clients,
        drivers,
        driverPayments,
        reservations,
        payments,
        maintenance,
        expenses,
      });
      if (
        !opts?.force &&
        lastKnownCloudCountRef.current !== null &&
        localCounts.total < lastKnownCloudCountRef.current
      ) {
        const msg = `Envoi automatique bloqué : votre base locale contient moins d’éléments (${localCounts.total}) que le Cloud (${lastKnownCloudCountRef.current}). Vérifiez avant d’écraser le Cloud.`;
        setAutoSyncPausedReason(msg);
        pushToast(msg, 'warning');
        return { ok: false, message: msg };
      }

      setAppforgeBusy(true);
      setIsSyncing(true);
      try {
        const compactVehicles = vehicles.map((v) => ({
          ...v,
          photoUrl: v.photoUrl && v.photoUrl.startsWith('data:') ? '' : v.photoUrl,
        }));
        const snapshot = {
          exportedAt: new Date().toISOString(),
          agency,
          vehicles: compactVehicles,
          clients,
          drivers,
          driverPayments,
          reservations,
          payments,
          maintenance,
          expenses,
        };
        const res = await appforgePushSnapshot('madafleet', snapshot);
        setAppforgeEntitlement(res.entitlement);
        lastKnownCloudCountRef.current = localCounts.total;
        setAutoSyncPausedReason(null);
        const now = new Date().toISOString();
        setLastSyncedAt(now);
        setPendingMutations([]);
        dirtyRef.current = false;
        const msg = `Sauvegarde Cloud synchronisée (${Math.round(res.bytes / 1024)} Ko).`;
        await appendLog('CLOUD_SYNC_PUSH', 'agency', 'main', msg);
        pushToast(msg, 'success');
        return { ok: true, message: msg };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Échec de la synchronisation Cloud.';
        pushToast(msg, 'error');
        return { ok: false, message: msg };
      } finally {
        setAppforgeBusy(false);
        setIsSyncing(false);
      }
    },
    [
      isOnline,
      appforgeEntitlement.licenseToken,
      agency,
      vehicles,
      clients,
      drivers,
      driverPayments,
      reservations,
      payments,
      maintenance,
      expenses,
      appendLog,
      pushToast,
    ]
  );

  const applySnapshotPayload = useCallback((snap: Partial<LocalSnapshot>) => {
    if (snap.agency) setAgency((prev) => ({ ...prev, ...snap.agency }));
    if (Array.isArray(snap.vehicles)) setVehicles(snap.vehicles);
    if (Array.isArray(snap.clients)) setClients(snap.clients);
    if (Array.isArray(snap.drivers)) setDrivers(snap.drivers);
    if (Array.isArray(snap.driverPayments)) setDriverPayments(snap.driverPayments);
    if (Array.isArray(snap.reservations)) setReservations(snap.reservations);
    if (Array.isArray(snap.payments)) setPayments(snap.payments);
    if (Array.isArray(snap.maintenance)) setMaintenance(snap.maintenance);
    if (Array.isArray(snap.expenses)) setExpenses(snap.expenses);
  }, []);

  const pullAppForgeSnapshot = useCallback(
    async (prefetchedSnapshot?: Partial<LocalSnapshot> | null): Promise<{ ok: boolean; message: string }> => {
      if (!prefetchedSnapshot && !isOnline) {
        return { ok: false, message: 'Hors ligne : impossible de restaurer depuis le Cloud.' };
      }
      setAppforgeBusy(true);
      setIsSyncing(true);
      try {
        let snapToApply = prefetchedSnapshot ?? null;
        if (!snapToApply) {
          const res = await appforgePullSnapshot<Partial<LocalSnapshot>>('madafleet');
          setAppforgeEntitlement(res.entitlement);
          snapToApply = res.snapshot;
        }
        if (!snapToApply) {
          const msg = 'Aucune sauvegarde Cloud trouvée pour cette licence.';
          pushToast(msg, 'info');
          return { ok: true, message: msg };
        }
        // Safety restore point before overwriting local data with Cloud
        captureSafetyRestorePoint('Avant restauration depuis le Cloud', false);
        applySnapshotPayload(snapToApply);
        lastKnownCloudCountRef.current = computeBackupCounts(snapToApply).total;
        setAutoSyncPausedReason(null);
        setLastSyncedAt(new Date().toISOString());
        setPendingMutations([]);
        dirtyRef.current = false;
        const msg = 'Données restaurées depuis le Cloud (copie locale de sécurité conservée).';
        await appendLog('CLOUD_SYNC_PULL', 'agency', 'main', msg);
        pushToast(msg, 'success');
        return { ok: true, message: msg };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Échec de la restauration Cloud.';
        pushToast(msg, 'error');
        return { ok: false, message: msg };
      } finally {
        setAppforgeBusy(false);
        setIsSyncing(false);
      }
    },
    [isOnline, appendLog, pushToast, captureSafetyRestorePoint, applySnapshotPayload]
  );

  const syncNow = useCallback(async () => {
    await pushAppForgeSnapshot({ force: true });
  }, [pushAppForgeSnapshot]);

  // Subtle debounced auto-sync ONLY when explicitly enabled AND NOT paused after a deletion
  useEffect(() => {
    if (
      !dirtyRef.current ||
      !isOnline ||
      !agency.v3CloudSyncEnabled ||
      !licenseInfo.cloudUnlocked ||
      Boolean(autoSyncPausedReason)
    ) {
      return;
    }
    if (!appforgeEntitlement.licenseToken) return;
    const timer = setTimeout(() => {
      pushAppForgeSnapshot({ force: false });
    }, 3500);
    return () => clearTimeout(timer);
  }, [
    agency,
    vehicles,
    clients,
    drivers,
    driverPayments,
    reservations,
    payments,
    maintenance,
    expenses,
    isOnline,
    licenseInfo.cloudUnlocked,
    appforgeEntitlement.licenseToken,
    autoSyncPausedReason,
    pushAppForgeSnapshot,
  ]);

  const clearAutoSyncPause = useCallback(() => {
    setAutoSyncPausedReason(null);
  }, []);

  const createManualLocalBackup = useCallback(
    async (downloadToo = true): Promise<{ ok: boolean; message: string }> => {
      const data = getCurrentBackupData();
      const reason = 'Sauvegarde manuelle';
      const nextPoints = appendRestorePoint(data, reason);
      setRestorePoints(nextPoints);
      setLastLocalBackupAt(nextPoints[0]?.createdAt || new Date().toISOString());

      const filename = formatBackupFilename('madafleet-backup');
      const fullPayload = buildCompactPayload(data, reason, false);
      const compactPayload = buildCompactPayload(data, reason, true);

      const folderRes = await tryAutoWriteToBackupFolder(compactPayload, filename);
      if (downloadToo && !folderRes.written) {
        downloadJsonBackup(fullPayload, filename);
      } else if (downloadToo && folderRes.target === 'folder') {
        // Also confirm clearly without double download
      }

      const msg = folderRes.written
        ? `Sauvegarde enregistrée dans ${folderRes.locationLabel}`
        : `Sauvegarde téléchargée (${filename}) + point interne créé.`;
      await appendLog('BACKUP_LOCAL', 'systeme', 'local', msg);
      pushToast(msg, 'success');
      return { ok: true, message: msg };
    },
    [getCurrentBackupData, appendLog, pushToast]
  );

  const restoreFromRestorePoint = useCallback(
    async (id: string) => {
      const target = restorePoints.find((p) => p.id === id);
      if (!target) return;
      captureSafetyRestorePoint('Avant restauration point local', false);
      applySnapshotPayload(target.payload);
      setAutoSyncPausedReason(null);
      markDirty();
      const msg = `Point de restauration « ${target.reason} » appliqué.`;
      await appendLog('RESTAURATION_LOCALE', 'systeme', 'local', msg);
      pushToast(msg, 'success');
    },
    [restorePoints, captureSafetyRestorePoint, applySnapshotPayload, markDirty, appendLog, pushToast]
  );

  const deleteRestorePoint = useCallback((id: string) => {
    setRestorePoints(removeRestorePoint(id));
  }, []);

  const downloadRestorePoint = useCallback(
    async (id: string) => {
      const target = restorePoints.find((p) => p.id === id);
      if (!target) return;
      const res = await downloadJsonBackup(target.payload, formatBackupFilename('madafleet-point'));
      if (res.ok) {
        pushToast(
          res.locationLabel
            ? `Sauvegarde exportée : ${res.locationLabel}`
            : 'Point de restauration téléchargé.',
          'success'
        );
      }
    },
    [restorePoints, pushToast]
  );

  const importJsonBackup = useCallback(
    async (payload: MadaFleetBackupPayload) => {
      captureSafetyRestorePoint('Avant import fichier JSON', false);
      applySnapshotPayload(payload);
      setAutoSyncPausedReason(null);
      markDirty();
      const counts = computeBackupCounts(payload);
      const msg = `Sauvegarde importée (${counts.vehicles} véh., ${counts.clients} cli., ${counts.reservations} rés.).`;
      await appendLog('IMPORT_JSON', 'systeme', 'local', msg);
      pushToast(msg, 'success');
    },
    [captureSafetyRestorePoint, applySnapshotPayload, markDirty, appendLog, pushToast]
  );

  const chooseBackupFolder = useCallback(async (): Promise<{ ok: boolean; message: string }> => {
    try {
      const name = await pickBackupDirectory();
      if (!name) {
        return {
          ok: false,
          message: 'Votre navigateur ne supporte pas la sélection de dossier. Utilisez le bouton Télécharger .json.',
        };
      }
      setBackupFolderName(name);
      // Immediately write one backup into the newly selected folder to confirm it works
      const payload = buildCompactPayload(getCurrentBackupData(), 'Test dossier sauvegarde', true);
      const filename = formatBackupFilename('madafleet-auto');
      await tryAutoWriteToBackupFolder(payload, filename);
      const msg = `Dossier « ${name} » connecté pour les sauvegardes automatiques.`;
      pushToast(msg, 'success');
      return { ok: true, message: msg };
    } catch (err) {
      const msg =
        err instanceof Error && err.name === 'AbortError'
          ? 'Sélection du dossier annulée.'
          : 'Impossible d’accéder au dossier sélectionné.';
      return { ok: false, message: msg };
    }
  }, [getCurrentBackupData, pushToast]);

  const disconnectBackupFolder = useCallback(async () => {
    await forgetBackupDirectory();
    setBackupFolderName(null);
    pushToast('Dossier de sauvegarde automatique déconnecté.', 'info');
  }, [pushToast]);

  const enterLocalMode = useCallback(() => {
    setWorkspaceMode('local');
    try {
      localStorage.setItem(MODE_KEY, 'local');
    } catch {
      // ignore
    }
  }, []);

  const enterCloudMode = useCallback(() => {
    setWorkspaceMode('cloudflare');
    try {
      localStorage.setItem(MODE_KEY, 'cloudflare');
    } catch {
      // ignore
    }
  }, []);

  const logout = useCallback(() => {
    setWorkspaceMode(null);
    try {
      localStorage.removeItem(MODE_KEY);
    } catch {
      // ignore
    }
  }, []);

  const seedSampleData = useCallback(async () => {
    const seed = createInitialSeedData('local', deviceId);
    setAgency(seed.agency);
    setVehicles(seed.vehicles);
    setClients(seed.clients);
    setDrivers(createSampleDrivers());
    setDriverPayments([]);
    setReservations(seed.reservations);
    setPayments(seed.payments);
    setMaintenance(seed.maintenance.map((m) => ({ ...m, paid: true })));
    setExpenses(seed.expenses.map((e) => ({ ...e, paid: true })));
    await appendLog('RECHARGEMENT_DEMO', 'systeme', 'local', 'Données d’exemple Madagascar rechargées.');
    pushToast('Données d’exemple chargées.', 'success');
    markDirty();
  }, [deviceId, appendLog, pushToast, markDirty]);

  const clearDemoData = useCallback(async () => {
    captureSafetyRestorePoint('Avant effacement des données d’exemple', true);
    const empty = createEmptyStore(deviceId);
    // Preserve legal agency identity & license configuration
    setAgency((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
    }));
    setVehicles([]);
    setClients([]);
    setDrivers([]);
    setDriverPayments([]);
    setReservations([]);
    setPayments([]);
    setMaintenance([]);
    setExpenses([]);
    setAuditLogs(empty.auditLogs);
    setPendingMutations([]);
    setAutoSyncPausedReason(
      'Base locale effacée : la synchro Cloud automatique est en pause pour ne pas écraser votre sauvegarde Cloud.'
    );
    pushToast('Données d’exemple effacées. Copie de sécurité locale conservée.', 'success');
    markDirty();
  }, [deviceId, captureSafetyRestorePoint, pushToast, markDirty]);

  const saveAgencySettings = useCallback(
    async (s: AgencySettings) => {
      setAgency({ ...s, updatedBy: 'local', updatedAt: new Date().toISOString() });
      await appendLog('PARAMETRES_MAJ', 'agency', 'main', `Paramètres enregistrés (${s.name}).`);
      pushToast('Paramètres de l’agence enregistrés.', 'success');
      markDirty();
    },
    [appendLog, pushToast, markDirty]
  );

  const saveVehicle = useCallback(
    async (
      input: Omit<Vehicle, 'createdBy' | 'updatedBy' | 'version' | 'createdAt' | 'updatedAt'> &
        Partial<Pick<Vehicle, 'createdBy' | 'createdAt' | 'version'>>
    ) => {
      const now = new Date().toISOString();
      const exists = vehicles.some((x) => x.id === input.id);
      const next: Vehicle = {
        ...input,
        createdBy: input.createdBy || 'local',
        updatedBy: 'local',
        version: (input.version || 0) + 1,
        createdAt: input.createdAt || now,
        updatedAt: now,
      };
      setVehicles((prev) => (exists ? prev.map((x) => (x.id === next.id ? next : x)) : [next, ...prev]));
      await appendLog(exists ? 'VEHICULE_MAJ' : 'VEHICULE_AJOUT', 'vehicle', next.id, `${next.brand} ${next.model} (${next.plate})`);
      pushToast(exists ? 'Véhicule mis à jour.' : 'Véhicule ajouté.', 'success');
      markDirty();
    },
    [vehicles, appendLog, pushToast, markDirty]
  );

  const deleteVehicle = useCallback(
    async (id: string) => {
      captureSafetyRestorePoint('Avant suppression véhicule', false);
      setVehicles((prev) => prev.filter((x) => x.id !== id));
      setAutoSyncPausedReason('Véhicule supprimé : synchro Cloud mise en pause par sécurité.');
      await appendLog('VEHICULE_SUPP', 'vehicle', id, 'Véhicule supprimé (copie locale créée).');
      pushToast('Véhicule supprimé. Point de restauration local créé.', 'warning');
      markDirty();
    },
    [captureSafetyRestorePoint, appendLog, pushToast, markDirty]
  );

  const saveClient = useCallback(
    async (
      input: Omit<Client, 'createdBy' | 'updatedBy' | 'version' | 'createdAt' | 'updatedAt'> &
        Partial<Pick<Client, 'createdBy' | 'createdAt' | 'version'>>
    ) => {
      const now = new Date().toISOString();
      const exists = clients.some((x) => x.id === input.id);
      const next: Client = {
        ...input,
        createdBy: input.createdBy || 'local',
        updatedBy: 'local',
        version: (input.version || 0) + 1,
        createdAt: input.createdAt || now,
        updatedAt: now,
      };
      setClients((prev) => (exists ? prev.map((x) => (x.id === next.id ? next : x)) : [next, ...prev]));
      await appendLog(exists ? 'CLIENT_MAJ' : 'CLIENT_AJOUT', 'client', next.id, next.fullName);
      pushToast(exists ? 'Client mis à jour.' : 'Client ajouté.', 'success');
      markDirty();
    },
    [clients, appendLog, pushToast, markDirty]
  );

  const deleteClient = useCallback(
    async (id: string) => {
      captureSafetyRestorePoint('Avant suppression client', false);
      setClients((prev) => prev.filter((x) => x.id !== id));
      setAutoSyncPausedReason('Client supprimé : synchro Cloud mise en pause par sécurité.');
      await appendLog('CLIENT_SUPP', 'client', id, 'Client supprimé (copie locale créée).');
      pushToast('Client supprimé. Point de restauration local créé.', 'warning');
      markDirty();
    },
    [captureSafetyRestorePoint, appendLog, pushToast, markDirty]
  );

  const saveDriver = useCallback(
    async (input: Omit<Driver, 'createdAt' | 'updatedAt'> & Partial<Pick<Driver, 'createdAt'>>) => {
      const now = new Date().toISOString();
      const exists = drivers.some((x) => x.id === input.id);
      const next: Driver = {
        ...input,
        createdAt: input.createdAt || now,
        updatedAt: now,
      };
      setDrivers((prev) => (exists ? prev.map((x) => (x.id === next.id ? next : x)) : [next, ...prev]));
      await appendLog(exists ? 'CHAUFFEUR_MAJ' : 'CHAUFFEUR_AJOUT', 'driver', next.id, next.fullName);
      pushToast(exists ? 'Chauffeur mis à jour.' : 'Chauffeur ajouté.', 'success');
      markDirty();
    },
    [drivers, appendLog, pushToast, markDirty]
  );

  const deleteDriver = useCallback(
    async (id: string) => {
      captureSafetyRestorePoint('Avant suppression chauffeur', false);
      setDrivers((prev) => prev.filter((x) => x.id !== id));
      setAutoSyncPausedReason('Chauffeur supprimé : synchro Cloud mise en pause par sécurité.');
      await appendLog('CHAUFFEUR_SUPP', 'driver', id, 'Chauffeur supprimé (copie locale créée).');
      pushToast('Chauffeur supprimé. Point de restauration local créé.', 'warning');
      markDirty();
    },
    [captureSafetyRestorePoint, appendLog, pushToast, markDirty]
  );

  const addDriverPayment = useCallback(
    async (input: Omit<DriverPayment, 'createdAt'>, recordAsExpense = true) => {
      const now = new Date().toISOString();
      const next: DriverPayment = { ...input, createdAt: now };
      setDriverPayments((prev) => [next, ...prev]);
      const drv = drivers.find((d) => d.id === input.driverId);
      if (recordAsExpense) {
        const exp: Expense = {
          id: generateId('exp'),
          label: `Prime chauffeur — ${drv?.fullName || 'Chauffeur'} (${input.label})`,
          category: 'salaire_chauffeur',
          amount: input.amount,
          date: input.date,
          method: input.method,
          paid: true,
          notes: input.notes,
          createdBy: 'local',
          createdAt: now,
        };
        setExpenses((prev) => [exp, ...prev]);
      }
      await appendLog('PRIME_CHAUFFEUR', 'driver', input.driverId, `Versement prime ${input.amount} Ar (${drv?.fullName || ''})`);
      pushToast('Versement de prime enregistré.', 'success');
      markDirty();
    },
    [drivers, appendLog, pushToast, markDirty]
  );

  const deleteDriverPayment = useCallback(
    async (id: string) => {
      captureSafetyRestorePoint('Avant suppression prime chauffeur', false);
      setDriverPayments((prev) => prev.filter((x) => x.id !== id));
      setAutoSyncPausedReason('Prime chauffeur supprimée : synchro Cloud mise en pause par sécurité.');
      pushToast('Versement supprimé. Point de restauration local créé.', 'warning');
      markDirty();
    },
    [captureSafetyRestorePoint, pushToast, markDirty]
  );

  const saveReservation = useCallback(
    async (
      input: Omit<
        Reservation,
        'createdBy' | 'updatedBy' | 'version' | 'createdAt' | 'updatedAt' | 'deviceId' | 'clientMutationId'
      > &
        Partial<Pick<Reservation, 'createdBy' | 'createdAt' | 'version' | 'deviceId' | 'clientMutationId'>>
    ) => {
      const now = new Date().toISOString();
      const exists = reservations.some((x) => x.id === input.id);
      const next: Reservation = {
        ...input,
        deviceId: input.deviceId || deviceId,
        clientMutationId: input.clientMutationId || generateId('mut'),
        createdBy: input.createdBy || 'local',
        updatedBy: 'local',
        version: (input.version || 0) + 1,
        createdAt: input.createdAt || now,
        updatedAt: now,
      };
      setReservations((prev) =>
        prev.some((x) => x.id === next.id)
          ? prev.map((x) => (x.id === next.id ? next : x))
          : [next, ...prev]
      );

      // Synchronisation automatique du statut et du kilométrage du véhicule
      const hasOtherActiveRental = reservations.some(
        (r) => r.id !== next.id && !r.archived && r.vehicleId === next.vehicleId && r.status === 'en_cours'
      );
      const hasBlockingMaint = maintenance.some(
        (m) => m.vehicleId === next.vehicleId && m.blockVehicle && m.status !== 'terminee'
      );
      setVehicles((prev) =>
        prev.map((v) => {
          if (v.id !== next.vehicleId || v.status === 'archive') return v;
          const nextMileage = Math.max(v.mileage || 0, next.checkoutKm || 0, next.checkinKm || 0);
          let nextStatus = v.status;
          if (next.status === 'en_cours') {
            nextStatus = 'loue';
          } else if (next.status === 'terminee' || next.status === 'annulee') {
            if (hasBlockingMaint) {
              nextStatus = 'maintenance';
            } else if (hasOtherActiveRental) {
              nextStatus = 'loue';
            } else if (v.status === 'loue') {
              nextStatus = 'disponible';
            }
          }
          if (nextStatus === v.status && nextMileage === v.mileage) return v;
          return {
            ...v,
            status: nextStatus,
            mileage: nextMileage,
            updatedAt: now,
          };
        })
      );

      await appendLog(exists ? 'RESA_MAJ' : 'RESA_AJOUT', 'reservation', next.id, `Dossier ${next.code}`);
      pushToast(exists ? `Réservation ${next.code} mise à jour.` : `Réservation ${next.code} enregistrée.`, 'success');
      markDirty();
    },
    [reservations, maintenance, deviceId, appendLog, pushToast, markDirty]
  );

  const deleteReservation = useCallback(
    async (id: string) => {
      captureSafetyRestorePoint('Avant suppression réservation', false);
      setReservations((prev) => prev.filter((x) => x.id !== id));
      setAutoSyncPausedReason('Réservation supprimée : synchro Cloud mise en pause par sécurité.');
      await appendLog('RESA_SUPP', 'reservation', id, 'Réservation supprimée (copie locale créée).');
      pushToast('Réservation supprimée. Point de restauration local créé.', 'warning');
      markDirty();
    },
    [captureSafetyRestorePoint, appendLog, pushToast, markDirty]
  );

  const addPayment = useCallback(
    async (input: Omit<Payment, 'createdBy' | 'createdAt' | 'clientMutationId'>) => {
      const now = new Date().toISOString();
      const next: Payment = {
        ...input,
        clientMutationId: generateId('mut'),
        createdBy: 'local',
        createdAt: now,
      };
      setPayments((prev) => [next, ...prev]);
      await appendLog('PAIEMENT_AJOUT', 'payment', next.id, `${input.type} · ${input.amount} Ar`);
      pushToast('Paiement enregistré.', 'success');
      markDirty();
    },
    [appendLog, pushToast, markDirty]
  );

  const deletePayment = useCallback(
    async (id: string) => {
      captureSafetyRestorePoint('Avant suppression paiement', false);
      setPayments((prev) => prev.filter((x) => x.id !== id));
      setAutoSyncPausedReason('Paiement supprimé : synchro Cloud mise en pause par sécurité.');
      pushToast('Paiement supprimé. Point de restauration local créé.', 'warning');
      markDirty();
    },
    [captureSafetyRestorePoint, pushToast, markDirty]
  );

  const saveMaintenance = useCallback(
    async (
      input: Omit<MaintenanceRecord, 'createdBy' | 'updatedBy' | 'createdAt' | 'updatedAt'> &
        Partial<Pick<MaintenanceRecord, 'createdBy' | 'createdAt'>>
    ) => {
      const now = new Date().toISOString();
      const exists = maintenance.some((x) => x.id === input.id);
      const next: MaintenanceRecord = {
        ...input,
        paid: input.paid ?? true,
        createdBy: input.createdBy || 'local',
        updatedBy: 'local',
        createdAt: input.createdAt || now,
        updatedAt: now,
      };
      setMaintenance((prev) => (exists ? prev.map((x) => (x.id === next.id ? next : x)) : [next, ...prev]));
      if (next.blockVehicle && next.status !== 'terminee') {
        setVehicles((prev) =>
          prev.map((v) => (v.id === next.vehicleId ? { ...v, status: 'maintenance', updatedAt: now } : v))
        );
      } else if (next.status === 'terminee') {
        setVehicles((prev) =>
          prev.map((v) => (v.id === next.vehicleId && v.status === 'maintenance' ? { ...v, status: 'disponible', updatedAt: now } : v))
        );
      }
      await appendLog(exists ? 'MAINT_MAJ' : 'MAINT_AJOUT', 'maintenance', next.id, next.title);
      pushToast(exists ? 'Intervention mise à jour.' : 'Intervention ajoutée.', 'success');
      markDirty();
    },
    [maintenance, appendLog, pushToast, markDirty]
  );

  const deleteMaintenance = useCallback(
    async (id: string) => {
      captureSafetyRestorePoint('Avant suppression maintenance', false);
      setMaintenance((prev) => prev.filter((x) => x.id !== id));
      setAutoSyncPausedReason('Intervention supprimée : synchro Cloud mise en pause par sécurité.');
      pushToast('Intervention supprimée. Point de restauration local créé.', 'warning');
      markDirty();
    },
    [captureSafetyRestorePoint, pushToast, markDirty]
  );

  const addExpense = useCallback(
    async (input: Omit<Expense, 'createdBy' | 'createdAt'>) => {
      const now = new Date().toISOString();
      const next: Expense = {
        ...input,
        paid: input.paid ?? true,
        createdBy: 'local',
        createdAt: now,
      };
      setExpenses((prev) => [next, ...prev]);
      await appendLog('DEPENSE_AJOUT', 'expense', next.id, `${next.label} (${next.amount} Ar)`);
      pushToast('Dépense enregistrée.', 'success');
      markDirty();
    },
    [appendLog, pushToast, markDirty]
  );

  const deleteExpense = useCallback(
    async (id: string) => {
      captureSafetyRestorePoint('Avant suppression dépense', false);
      setExpenses((prev) => prev.filter((x) => x.id !== id));
      setAutoSyncPausedReason('Dépense supprimée : synchro Cloud mise en pause par sécurité.');
      pushToast('Dépense supprimée. Point de restauration local créé.', 'warning');
      markDirty();
    },
    [captureSafetyRestorePoint, pushToast, markDirty]
  );

  const updateStaffRole = useCallback(async (_uid: string, _role: UserRole, _active: boolean) => {
    pushToast('Mode mono-poste / licence Cloudflare actif.', 'info');
  }, [pushToast]);

  const issueInvoiceForReservation = useCallback(
    async (reservationId: string): Promise<string> => {
      const r = reservations.find((x) => x.id === reservationId);
      if (!r) return '';
      if (r.invoiceNumber && r.invoiceStatus === 'officielle') return r.invoiceNumber;
      const year = new Date().getFullYear();
      const seq = nextInvoiceSeq();
      const num = getOfficialInvoiceNumber(agency.invoicePrefix || 'FAC', year, seq);
      const issuedAt = todayISO();
      await saveReservation({
        ...r,
        invoiceNumber: num,
        invoiceStatus: 'officielle',
        invoiceIssuedAt: issuedAt,
      });
      await appendLog('FACTURE_EMISE', 'reservation', r.id, `Facture numérotée : ${num}`);
      pushToast(`Facture ${num} générée.`, 'success');
      return num;
    },
    [reservations, agency.invoicePrefix, saveReservation, appendLog, pushToast]
  );

  const upgradeProvisionalInvoices = useCallback(async () => {
    let count = 0;
    for (const r of provisionalInvoices) {
      await issueInvoiceForReservation(r.id);
      count += 1;
    }
    return count;
  }, [provisionalInvoices, issueInvoiceForReservation]);

  const resolveReservationConflict = useCallback(
    async (keepId: string, cancelId: string, note = 'Conflit résolu : priorité accordée.') => {
      const keep = reservations.find((r) => r.id === keepId);
      const cancel = reservations.find((r) => r.id === cancelId);
      if (keep) await saveReservation({ ...keep, conflictStatus: 'resolu', conflictNote: note });
      if (cancel) await saveReservation({ ...cancel, status: 'annulee', conflictStatus: 'resolu', conflictNote: note });
      pushToast('Conflit résolu.', 'success');
    },
    [reservations, saveReservation, pushToast]
  );

  const markConflictResolved = useCallback(
    async (id: string, note: string) => {
      const r = reservations.find((x) => x.id === id);
      if (!r) return;
      await saveReservation({ ...r, conflictStatus: 'resolu', conflictNote: note });
    },
    [reservations, saveReservation]
  );

  const verifyAppForgeStatus = useCallback(async (): Promise<{ ok: boolean; message: string }> => {
    if (!isOnline) {
      return { ok: false, message: 'Hors ligne : vérification reportée.' };
    }
    setAppforgeBusy(true);
    try {
      const res = await appforgeCheckStatus();
      setAppforgeEntitlement(res.entitlement);
      const ok = res.state === 'active' || res.state === 'trial';
      pushToast(res.message, ok ? 'success' : 'warning');
      return { ok, message: res.message };
    } finally {
      setAppforgeBusy(false);
    }
  }, [isOnline, pushToast]);

  const activateTrial7Days = useCallback(async (): Promise<{ ok: boolean; message: string }> => {
    if (!isOnline) {
      return { ok: false, message: 'Connexion Internet requise pour démarrer l’essai 7 jours.' };
    }
    setAppforgeBusy(true);
    try {
      const next = await appforgeStartTrial();
      setAppforgeEntitlement(next);
      const expLabel = next.expiresAt ? new Date(next.expiresAt).toLocaleDateString('fr-FR') : '7 jours';
      const msg = `Essai gratuit 7 jours activé jusqu’au ${expLabel}.`;
      setAgency((prev) => ({
        ...prev,
        v3LicenseEnabled: true,
        v3LicensePlan: 'trial_7d',
        v3TrialStartedAt: next.startedAt || todayISO(),
        v3LicenseExpiresAt: next.expiresAt || '',
        v3CloudSyncEnabled: prev.v3CloudSyncEnabled ?? false,
      }));
      setWorkspaceMode('cloudflare');
      try {
        localStorage.setItem(MODE_KEY, 'cloudflare');
      } catch {
        // ignore
      }
      await appendLog('LICENCE_ESSAI', 'agency', 'main', msg);
      pushToast(msg, 'success');
      return { ok: true, message: msg };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erreur lors de l’activation de l’essai.';
      pushToast(msg, 'error');
      return { ok: false, message: msg };
    } finally {
      setAppforgeBusy(false);
    }
  }, [isOnline, appendLog, pushToast]);

  const activateLicenseKey = useCallback(
    async (rawKey: string): Promise<{ ok: boolean; message: string }> => {
      if (!isOnline) {
        return { ok: false, message: 'Connexion Internet requise pour activer votre clé de licence.' };
      }
      setAppforgeBusy(true);
      try {
        const next = await appforgeActivateLicense(rawKey);
        setAppforgeEntitlement(next);
        const expLabel = next.expiresAt ? new Date(next.expiresAt).toLocaleDateString('fr-FR') : 'illimité';
        const msg = `Licence activée avec succès (${expLabel}).`;
        setAgency((prev) => ({
          ...prev,
          v3LicenseEnabled: true,
          v3LicensePlan: next.ownerMaster ? 'annual' : 'monthly',
          v3LicenseExpiresAt: next.expiresAt || '',
          v3CloudSyncEnabled: prev.v3CloudSyncEnabled ?? false,
        }));
        setWorkspaceMode('cloudflare');
        try {
          localStorage.setItem(MODE_KEY, 'cloudflare');
        } catch {
          // ignore
        }
        await appendLog('LICENCE_ACTIVEE', 'agency', 'main', msg);
        pushToast(msg, 'success');
        return { ok: true, message: msg };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Code de licence refusé.';
        pushToast(msg, 'error');
        return { ok: false, message: msg };
      } finally {
        setAppforgeBusy(false);
      }
    },
    [isOnline, appendLog, pushToast]
  );

  const deactivateLicense = useCallback(async () => {
    const next = resetEntitlement(true);
    setAppforgeEntitlement(next);
    setAgency((prev) => ({
      ...prev,
      v3LicensePlan: 'none',
      v3LicenseKey: '',
      v3TrialStartedAt: '',
      v3LicenseExpiresAt: '',
      v3CloudSyncEnabled: false,
    }));
    pushToast('Licence retirée de cet appareil (données locales conservées).', 'info');
  }, [pushToast]);

  const updateMaintenanceCategories = useCallback(
    async (categories: string[]) => {
      const clean = Array.from(new Set(categories.map((c) => c.trim()).filter(Boolean)));
      if (clean.length === 0) return;
      await saveAgencySettings({ ...agency, maintenanceCategories: clean });
    },
    [agency, saveAgencySettings]
  );

  const value: AppContextValue = {
    authReady: true,
    workspaceMode,
    isAdmin: true,
    isOnline,
    browserOnline,
    simulatedOffline,
    setSimulatedOffline,
    isSyncing,
    lastSyncedAt,
    deviceId,
    userDisplayName: agency.name || 'Gérant',
    staffList: [],
    agency,
    vehicles,
    clients,
    drivers,
    driverPayments,
    reservations,
    payments,
    maintenance,
    expenses,
    auditLogs,
    pendingMutations,
    conflicts,
    provisionalInvoices,
    expiryAlerts,
    toasts,
    pushToast,
    dismissToast,
    enterLocalMode,
    enterCloudMode,
    logout,
    seedSampleData,
    clearDemoData,
    syncNow,
    saveVehicle,
    deleteVehicle,
    saveClient,
    deleteClient,
    saveDriver,
    deleteDriver,
    addDriverPayment,
    deleteDriverPayment,
    saveReservation,
    deleteReservation,
    addPayment,
    deletePayment,
    saveMaintenance,
    deleteMaintenance,
    addExpense,
    deleteExpense,
    saveAgencySettings,
    updateStaffRole,
    issueInvoiceForReservation,
    upgradeProvisionalInvoices,
    resolveReservationConflict,
    markConflictResolved,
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
    updateMaintenanceCategories,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp doit être utilisé dans AppProvider');
  return ctx;
}
