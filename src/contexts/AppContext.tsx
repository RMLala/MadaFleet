import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  BOOTSTRAP_ADMIN_EMAIL,
  OperationType,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  testConnection,
} from '../lib/firebase';
import {
  addDaysISO,
  datesOverlap,
  evaluateV3License,
  generateId,
  getDeviceId,
  getOfficialInvoiceNumber,
  getProvisionalInvoiceNumber,
  inferLicenseDurationDays,
  isValidV3LicenseKey,
  todayISO,
} from '../lib/format';
import { createInitialSeedData } from '../lib/seedData';
import {
  DEFAULT_MAINTENANCE_CATEGORIES,
  type AgencySettings,
  type AuditLog,
  type Client,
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

const STORAGE_KEY = 'madafleet_offline_store_v1';
const MODE_KEY = 'madafleet_workspace_mode';
const PROV_SEQ_KEY = 'madafleet_provisional_invoice_seq';

interface LocalSnapshot {
  agency: AgencySettings;
  vehicles: Vehicle[];
  clients: Client[];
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

interface AppContextValue {
  authReady: boolean;
  user: User | null;
  profile: UserProfile | null;
  workspaceMode: WorkspaceMode | null;
  isAdmin: boolean;
  isOnline: boolean;
  browserOnline: boolean;
  simulatedOffline: boolean;
  setSimulatedOffline: (v: boolean) => void;
  isSyncing: boolean;
  hasFirestorePendingWrites: boolean;
  lastSyncedAt: string | null;
  deviceId: string;
  authError: string | null;

  agency: AgencySettings;
  vehicles: Vehicle[];
  clients: Client[];
  reservations: Reservation[];
  payments: Payment[];
  maintenance: MaintenanceRecord[];
  expenses: Expense[];
  auditLogs: AuditLog[];
  staffList: UserProfile[];
  pendingMutations: PendingMutation[];
  conflicts: Array<{ a: Reservation; b: Reservation }>;
  provisionalInvoices: Reservation[];

  toasts: ToastItem[];
  pushToast: (message: string, type?: ToastItem['type']) => void;
  dismissToast: (id: string) => void;

  signInWithGoogle: () => Promise<void>;
  enterLocalMode: () => void;
  logout: () => Promise<void>;
  seedSampleData: () => Promise<void>;
  syncNow: () => Promise<void>;
  migrateLocalToFirebase: () => Promise<void>;

  saveVehicle: (v: Omit<Vehicle, 'createdBy' | 'updatedBy' | 'version' | 'createdAt' | 'updatedAt'> & Partial<Pick<Vehicle, 'createdBy' | 'createdAt' | 'version'>>) => Promise<void>;
  deleteVehicle: (id: string) => Promise<void>;
  saveClient: (c: Omit<Client, 'createdBy' | 'updatedBy' | 'version' | 'createdAt' | 'updatedAt'> & Partial<Pick<Client, 'createdBy' | 'createdAt' | 'version'>>) => Promise<void>;
  deleteClient: (id: string) => Promise<void>;
  saveReservation: (r: Omit<Reservation, 'createdBy' | 'updatedBy' | 'version' | 'createdAt' | 'updatedAt' | 'deviceId' | 'clientMutationId'> & Partial<Pick<Reservation, 'createdBy' | 'createdAt' | 'version' | 'deviceId' | 'clientMutationId'>>) => Promise<void>;
  deleteReservation: (id: string) => Promise<void>;
  addPayment: (p: Omit<Payment, 'createdBy' | 'createdAt' | 'clientMutationId'>) => Promise<void>;
  deletePayment: (id: string) => Promise<void>;
  saveMaintenance: (m: Omit<MaintenanceRecord, 'createdBy' | 'updatedBy' | 'createdAt' | 'updatedAt'> & Partial<Pick<MaintenanceRecord, 'createdBy' | 'createdAt'>>) => Promise<void>;
  deleteMaintenance: (id: string) => Promise<void>;
  addExpense: (e: Omit<Expense, 'createdBy' | 'createdAt'>) => Promise<void>;
  deleteExpense: (id: string) => Promise<void>;
  saveAgencySettings: (s: AgencySettings) => Promise<void>;
  updateStaffRole: (uid: string, role: UserRole, active: boolean) => Promise<void>;

  issueInvoiceForReservation: (reservationId: string) => Promise<string>;
  upgradeProvisionalInvoices: () => Promise<number>;
  resolveReservationConflict: (keepId: string, cancelId: string, note?: string) => Promise<void>;
  markConflictResolved: (id: string, note: string) => Promise<void>;

  licenseInfo: {
    status: LicenseStatus;
    daysLeft: number | null;
    cloudUnlocked: boolean;
    writesAllowed: boolean;
    label: string;
  };
  activateTrial7Days: () => Promise<void>;
  activateLicenseKey: (key: string) => Promise<{ ok: boolean; message: string }>;
  deactivateLicense: () => Promise<void>;
  updateMaintenanceCategories: (categories: string[]) => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

function tsToIso(val: unknown): string {
  if (!val) return new Date().toISOString();
  if (typeof val === 'string') return val;
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === 'object' && val !== null && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  return new Date().toISOString();
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) out[k] = v;
  }
  return out;
}

function loadLocalSnapshot(): LocalSnapshot {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<LocalSnapshot>;
      if (parsed && parsed.agency && Array.isArray(parsed.vehicles)) {
        const mergedAgency: AgencySettings = {
          ...parsed.agency,
          tvaEnabled: parsed.agency.tvaEnabled ?? true,
          tvaRate: typeof parsed.agency.tvaRate === 'number' ? parsed.agency.tvaRate : 20,
          maintenanceCategories:
            Array.isArray(parsed.agency.maintenanceCategories) && parsed.agency.maintenanceCategories.length > 0
              ? parsed.agency.maintenanceCategories
              : DEFAULT_MAINTENANCE_CATEGORIES,
          v3LicenseEnabled: parsed.agency.v3LicenseEnabled ?? true,
          v3LicensePlan: parsed.agency.v3LicensePlan || 'none',
          v3CloudSyncEnabled: parsed.agency.v3CloudSyncEnabled ?? true,
        };
        return {
          agency: mergedAgency,
          vehicles: parsed.vehicles || [],
          clients: parsed.clients || [],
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
  const seed = createInitialSeedData('local', getDeviceId());
  return {
    agency: seed.agency,
    vehicles: seed.vehicles,
    clients: seed.clients,
    reservations: seed.reservations,
    payments: seed.payments,
    maintenance: seed.maintenance,
    expenses: seed.expenses,
    auditLogs: [
      {
        id: generateId('log'),
        action: 'INITIALISATION',
        entityType: 'systeme',
        entityId: 'local',
        message: 'Données de démonstration Madagascar prêtes en mode hors ligne.',
        deviceId: getDeviceId(),
        actorUid: 'local',
        createdAt: new Date().toISOString(),
      },
    ],
    pendingMutations: [],
    lastSyncedAt: null,
  };
}

function nextProvisionalSeq(): number {
  try {
    const current = Number(localStorage.getItem(PROV_SEQ_KEY) || '0') + 1;
    localStorage.setItem(PROV_SEQ_KEY, String(current));
    return current;
  } catch {
    return Math.floor(Date.now() % 900) + 100;
  }
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const deviceId = useMemo(() => getDeviceId(), []);
  const initialSnap = useMemo(() => loadLocalSnapshot(), []);

  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [workspaceMode, setWorkspaceMode] = useState<WorkspaceMode | null>(() => {
    try {
      const m = localStorage.getItem(MODE_KEY);
      if (m === 'local' || m === 'firebase') return m;
    } catch {
      // ignore
    }
    return null;
  });
  const [authError, setAuthError] = useState<string | null>(null);

  const [browserOnline, setBrowserOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [simulatedOffline, setSimulatedOffline] = useState(false);
  const isOnline = browserOnline && !simulatedOffline;

  const [isSyncing, setIsSyncing] = useState(false);
  const [hasFirestorePendingWrites, setHasFirestorePendingWrites] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(initialSnap.lastSyncedAt);

  const [agency, setAgency] = useState<AgencySettings>(initialSnap.agency);
  const [vehicles, setVehicles] = useState<Vehicle[]>(initialSnap.vehicles);
  const [clients, setClients] = useState<Client[]>(initialSnap.clients);
  const [reservations, setReservations] = useState<Reservation[]>(initialSnap.reservations);
  const [payments, setPayments] = useState<Payment[]>(initialSnap.payments);
  const [maintenance, setMaintenance] = useState<MaintenanceRecord[]>(initialSnap.maintenance);
  const [expenses, setExpenses] = useState<Expense[]>(initialSnap.expenses);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>(initialSnap.auditLogs);
  const [staffList, setStaffList] = useState<UserProfile[]>([]);
  const [pendingMutations, setPendingMutations] = useState<PendingMutation[]>(initialSnap.pendingMutations);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const pushToast = useCallback((message: string, type: ToastItem['type'] = 'success') => {
    const id = generateId('toast');
    setToasts((prev) => [...prev.slice(-3), { id, type, message }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3800);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Persist local snapshot automatically
  useEffect(() => {
    try {
      const snap: LocalSnapshot = {
        agency,
        vehicles,
        clients,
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
      // ignore storage quota overflow
    }
  }, [agency, vehicles, clients, reservations, payments, maintenance, expenses, auditLogs, pendingMutations, lastSyncedAt]);

  // Network listeners
  useEffect(() => {
    const onUp = () => setBrowserOnline(true);
    const onDown = () => setBrowserOnline(false);
    window.addEventListener('online', onUp);
    window.addEventListener('offline', onDown);
    return () => {
      window.removeEventListener('online', onUp);
      window.removeEventListener('offline', onDown);
    };
  }, []);

  // Startup connection test (per Firebase guidelines)
  useEffect(() => {
    testConnection().catch(() => {});
  }, []);

  // Ensure staff profile exists after Google sign-in
  const ensureUserProfile = useCallback(async (firebaseUser: User) => {
    const ref = doc(db, 'users', firebaseUser.uid);
    const isBootstrap =
      firebaseUser.emailVerified && firebaseUser.email === BOOTSTRAP_ADMIN_EMAIL;
    try {
      const snap = await getDoc(ref);
      if (snap.exists()) {
        const d = snap.data();
        const existingProfile: UserProfile = {
          uid: String(d.uid),
          email: String(d.email),
          displayName: String(d.displayName || firebaseUser.displayName || firebaseUser.email || 'Utilisateur'),
          role: isBootstrap ? 'gerant' : (d.role as UserRole) || 'agent',
          active: isBootstrap ? true : Boolean(d.active),
          deviceId: String(d.deviceId || deviceId),
          createdAt: tsToIso(d.createdAt),
          updatedAt: tsToIso(d.updatedAt),
        };
        setProfile(existingProfile);
        return existingProfile;
      }

      const newProfile = {
        uid: firebaseUser.uid,
        email: firebaseUser.email || '',
        displayName: firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'Utilisateur',
        role: (isBootstrap ? 'gerant' : 'agent') as UserRole,
        active: isBootstrap,
        deviceId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(ref, newProfile);
      const created: UserProfile = {
        uid: newProfile.uid,
        email: newProfile.email,
        displayName: newProfile.displayName,
        role: newProfile.role,
        active: newProfile.active,
        deviceId,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      setProfile(created);
      return created;
    } catch (error) {
      console.warn('Profil Firestore indisponible hors ligne :', error);
      // Offline fallback profile for bootstrap admin
      if (isBootstrap) {
        const fallback: UserProfile = {
          uid: firebaseUser.uid,
          email: firebaseUser.email || '',
          displayName: firebaseUser.displayName || 'Gérant',
          role: 'gerant',
          active: true,
          deviceId,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
        setProfile(fallback);
        return fallback;
      }
      setAuthError('Impossible de vérifier votre profil hors ligne. Réessayez avec une connexion.');
      return null;
    }
  }, [deviceId]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      if (u) {
        setWorkspaceMode('firebase');
        try {
          localStorage.setItem(MODE_KEY, 'firebase');
        } catch {
          // ignore
        }
        await ensureUserProfile(u);
      } else {
        setProfile(null);
      }
      setAuthReady(true);
    });
    return unsub;
  }, [ensureUserProfile]);

  const isAdmin = useMemo(() => {
    if (workspaceMode === 'local') return true;
    if (!user) return false;
    return (
      (user.emailVerified && user.email === BOOTSTRAP_ADMIN_EMAIL) ||
      (profile?.role === 'gerant' && profile?.active === true)
    );
  }, [workspaceMode, user, profile]);

  const licenseInfo = useMemo(() => evaluateV3License(agency), [agency]);

  const cloudActive =
    workspaceMode === 'firebase' &&
    Boolean(authReady && user && profile?.active && agency.v3CloudSyncEnabled && licenseInfo.cloudUnlocked);

  const actorUid = user?.uid || 'local';

  // Firestore real-time listeners (strictly gated on authReady && active staff)
  useEffect(() => {
    if (!cloudActive || !user) return;
    const unsubs: Array<() => void> = [];
    const pendingFlags = new Map<string, boolean>();
    const updatePending = (key: string, val: boolean) => {
      pendingFlags.set(key, val);
      setHasFirestorePendingWrites(Array.from(pendingFlags.values()).some(Boolean));
    };

    // Agency settings
    unsubs.push(
      onSnapshot(
        doc(db, 'agencies', 'main'),
        { includeMetadataChanges: true },
        (snap) => {
          updatePending('agencies', snap.metadata.hasPendingWrites);
          if (snap.exists()) {
            const d = snap.data();
            setAgency({
              ...(d as AgencySettings),
              tvaEnabled: d.tvaEnabled ?? true,
              tvaRate: typeof d.tvaRate === 'number' ? d.tvaRate : 20,
              maintenanceCategories:
                Array.isArray(d.maintenanceCategories) && d.maintenanceCategories.length > 0
                  ? (d.maintenanceCategories as string[])
                  : DEFAULT_MAINTENANCE_CATEGORIES,
              v3LicenseEnabled: d.v3LicenseEnabled ?? true,
              v3LicensePlan: (d.v3LicensePlan as AgencySettings['v3LicensePlan']) || 'none',
              updatedAt: tsToIso(d.updatedAt),
            });
          }
          if (!snap.metadata.fromCache) setLastSyncedAt(new Date().toISOString());
        },
        (err) => {
          console.warn('Lecture agency:', err.message);
        }
      )
    );

    const bindCollection = <T extends { id: string }>(
      colName: string,
      maxDocs: number,
      setter: React.Dispatch<React.SetStateAction<T[]>>,
      mapFn: (id: string, d: Record<string, unknown>) => T
    ) => {
      const q = query(collection(db, colName), limit(maxDocs));
      unsubs.push(
        onSnapshot(
          q,
          { includeMetadataChanges: true },
          (snap) => {
            updatePending(colName, snap.metadata.hasPendingWrites);
            const items = snap.docs.map((docSnap) => mapFn(docSnap.id, docSnap.data() as Record<string, unknown>));
            setter(items);
            if (!snap.metadata.fromCache) setLastSyncedAt(new Date().toISOString());
          },
          (err) => {
            handleFirestoreError(err, OperationType.LIST, colName);
          }
        )
      );
    };

    bindCollection<Vehicle>('vehicles', 120, setVehicles, (id, d) => ({
      ...(d as unknown as Vehicle),
      id,
      createdAt: tsToIso(d.createdAt),
      updatedAt: tsToIso(d.updatedAt),
    }));
    bindCollection<Client>('clients', 250, setClients, (id, d) => ({
      ...(d as unknown as Client),
      id,
      createdAt: tsToIso(d.createdAt),
      updatedAt: tsToIso(d.updatedAt),
    }));
    bindCollection<Reservation>('reservations', 300, setReservations, (id, d) => ({
      ...(d as unknown as Reservation),
      id,
      createdAt: tsToIso(d.createdAt),
      updatedAt: tsToIso(d.updatedAt),
    }));
    bindCollection<Payment>('payments', 400, setPayments, (id, d) => ({
      ...(d as unknown as Payment),
      id,
      createdAt: tsToIso(d.createdAt),
    }));
    bindCollection<MaintenanceRecord>('maintenance', 200, setMaintenance, (id, d) => ({
      ...(d as unknown as MaintenanceRecord),
      id,
      createdAt: tsToIso(d.createdAt),
      updatedAt: tsToIso(d.updatedAt),
    }));
    bindCollection<Expense>('expenses', 250, setExpenses, (id, d) => ({
      ...(d as unknown as Expense),
      id,
      createdAt: tsToIso(d.createdAt),
    }));
    bindCollection<AuditLog>('auditLogs', 100, setAuditLogs, (id, d) => ({
      ...(d as unknown as AuditLog),
      id,
      createdAt: tsToIso(d.createdAt),
    }));

    if (isAdmin) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'users'), limit(50)),
          (snap) => {
            setStaffList(
              snap.docs.map((docSnap) => {
                const d = docSnap.data();
                return {
                  uid: String(d.uid),
                  email: String(d.email),
                  displayName: String(d.displayName),
                  role: (d.role as UserRole) || 'agent',
                  active: Boolean(d.active),
                  deviceId: String(d.deviceId || ''),
                  createdAt: tsToIso(d.createdAt),
                  updatedAt: tsToIso(d.updatedAt),
                };
              })
            );
          },
          (err) => console.warn('Lecture users:', err.message)
        )
      );
    }

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [cloudActive, user, isAdmin]);

  // Append local audit log helper
  const appendLog = useCallback(
    async (action: string, entityType: string, entityId: string, message: string) => {
      const log: AuditLog = {
        id: generateId('log'),
        action,
        entityType,
        entityId,
        message: message.slice(0, 500),
        deviceId,
        actorUid,
        createdAt: new Date().toISOString(),
      };
      setAuditLogs((prev) => [log, ...prev].slice(0, 120));
      if (cloudActive && user) {
        try {
          await setDoc(doc(db, 'auditLogs', log.id), {
            ...log,
            createdAt: serverTimestamp(),
          });
        } catch {
          // non-blocking audit log write
        }
      }
    },
    [deviceId, actorUid, cloudActive, user]
  );

  // Queue mutation for offline retry transparency
  const queueMutation = useCallback((m: Omit<PendingMutation, 'id' | 'attempts' | 'createdAt'>) => {
    setPendingMutations((prev) => {
      const filtered = prev.filter((item) => !(item.collection === m.collection && item.docId === m.docId));
      return [
        ...filtered,
        {
          ...m,
          id: generateId('q'),
          attempts: 0,
          createdAt: new Date().toISOString(),
        },
      ];
    });
  }, []);

  // Flush pending mutations when online
  const syncNow = useCallback(async () => {
    if (!cloudActive || !user || !isOnline) {
      pushToast('Synchronisation en attente : reconnectez-vous pour synchroniser.', 'warning');
      return;
    }
    setIsSyncing(true);
    try {
      const queue = [...pendingMutations];
      const remaining: PendingMutation[] = [];
      for (const item of queue) {
        try {
          const ref = doc(db, item.collection, item.docId);
          if (item.op === 'delete') {
            await deleteDoc(ref);
          } else if (item.payload) {
            const existingSnap = await getDoc(ref);
            const clean = stripUndefined(item.payload);
            if (existingSnap.exists()) {
              const { createdAt: _c, createdBy: _cb, ...rest } = clean;
              if (item.collection === 'payments' || item.collection === 'expenses') {
                await updateDoc(ref, rest);
              } else {
                await updateDoc(ref, { ...rest, updatedAt: serverTimestamp() });
              }
            } else {
              await setDoc(ref, {
                ...clean,
                createdAt: serverTimestamp(),
                ...(item.collection !== 'payments' && item.collection !== 'expenses' && item.collection !== 'auditLogs'
                  ? { updatedAt: serverTimestamp() }
                  : {}),
              });
            }
          }
        } catch (err) {
          remaining.push({
            ...item,
            attempts: item.attempts + 1,
            lastError: err instanceof Error ? err.message : String(err),
          });
        }
      }
      setPendingMutations(remaining);
      setLastSyncedAt(new Date().toISOString());
      if (queue.length > 0 && remaining.length === 0) {
        pushToast(`${queue.length} opération(s) hors ligne synchronisée(s).`, 'success');
      } else if (remaining.length > 0) {
        pushToast(`${remaining.length} opération(s) encore en attente de droits ou de réseau.`, 'warning');
      } else {
        pushToast('Toutes les données sont synchronisées.', 'success');
      }
    } finally {
      setIsSyncing(false);
    }
  }, [cloudActive, user, isOnline, pendingMutations, pushToast]);

  // Auto-flush queue when coming back online
  const prevOnlineRef = useRef(isOnline);
  useEffect(() => {
    if (!prevOnlineRef.current && isOnline && cloudActive && pendingMutations.length > 0) {
      syncNow();
    }
    prevOnlineRef.current = isOnline;
  }, [isOnline, cloudActive, pendingMutations.length, syncNow]);

  // Conflict detection (double booking on same vehicle across overlapping dates)
  const conflicts = useMemo(() => {
    const active = reservations.filter(
      (r) => !r.archived && r.status !== 'annulee' && r.status !== 'terminee' && r.conflictStatus !== 'resolu'
    );
    const pairs: Array<{ a: Reservation; b: Reservation }> = [];
    for (let i = 0; i < active.length; i++) {
      for (let j = i + 1; j < active.length; j++) {
        const a = active[i];
        const b = active[j];
        if (a.vehicleId === b.vehicleId && datesOverlap(a.startDate, a.endDate, b.startDate, b.endDate)) {
          pairs.push({ a, b });
        }
      }
    }
    return pairs;
  }, [reservations]);

  const provisionalInvoices = useMemo(
    () => reservations.filter((r) => r.invoiceStatus === 'provisoire' && !r.archived),
    [reservations]
  );

  // Auth actions
  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
      pushToast('Connexion réussie. Synchronisation cloud activée.', 'success');
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Erreur de connexion Google';
      setAuthError(msg);
      pushToast('Connexion annulée ou impossible.', 'error');
    }
  }, [pushToast]);

  const enterLocalMode = useCallback(() => {
    setWorkspaceMode('local');
    try {
      localStorage.setItem(MODE_KEY, 'local');
    } catch {
      // ignore
    }
    pushToast('Mode local hors ligne activé sur cet appareil.', 'info');
  }, [pushToast]);

  const logout = useCallback(async () => {
    try {
      if (user) await signOut(auth);
    } catch {
      // ignore
    }
    setWorkspaceMode(null);
    setProfile(null);
    try {
      localStorage.removeItem(MODE_KEY);
    } catch {
      // ignore
    }
  }, [user]);

  // Seed realistic Madagascar dataset (explicit action only!)
  const seedSampleData = useCallback(async () => {
    const seed = createInitialSeedData(actorUid, deviceId);
    setAgency(seed.agency);
    setVehicles(seed.vehicles);
    setClients(seed.clients);
    setReservations(seed.reservations);
    setPayments(seed.payments);
    setMaintenance(seed.maintenance);
    setExpenses(seed.expenses);

    if (cloudActive && user && isAdmin) {
      setIsSyncing(true);
      try {
        const batch = writeBatch(db);
        batch.set(doc(db, 'agencies', 'main'), stripUndefined({ ...seed.agency, updatedBy: user.uid, updatedAt: serverTimestamp() }));
        for (const v of seed.vehicles) {
          batch.set(doc(db, 'vehicles', v.id), stripUndefined({ ...v, createdBy: user.uid, updatedBy: user.uid, createdAt: serverTimestamp(), updatedAt: serverTimestamp() }));
        }
        for (const c of seed.clients) {
          batch.set(doc(db, 'clients', c.id), stripUndefined({ ...c, createdBy: user.uid, updatedBy: user.uid, createdAt: serverTimestamp(), updatedAt: serverTimestamp() }));
        }
        for (const r of seed.reservations) {
          batch.set(doc(db, 'reservations', r.id), stripUndefined({ ...r, createdBy: user.uid, updatedBy: user.uid, createdAt: serverTimestamp(), updatedAt: serverTimestamp() }));
        }
        for (const p of seed.payments) {
          batch.set(doc(db, 'payments', p.id), stripUndefined({ ...p, createdBy: user.uid, createdAt: serverTimestamp() }));
        }
        for (const m of seed.maintenance) {
          batch.set(doc(db, 'maintenance', m.id), stripUndefined({ ...m, createdBy: user.uid, updatedBy: user.uid, createdAt: serverTimestamp(), updatedAt: serverTimestamp() }));
        }
        for (const e of seed.expenses) {
          batch.set(doc(db, 'expenses', e.id), stripUndefined({ ...e, createdBy: user.uid, createdAt: serverTimestamp() }));
        }
        await batch.commit();
        pushToast('Flotte et données de démonstration enregistrées dans Firestore.', 'success');
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, 'seed');
      } finally {
        setIsSyncing(false);
      }
    } else {
      pushToast('Données de démonstration chargées localement.', 'success');
    }
  }, [actorUid, deviceId, cloudActive, user, isAdmin, pushToast]);

  // Migrate local snapshot into Firestore (idempotent)
  const migrateLocalToFirebase = useCallback(async () => {
    if (!cloudActive || !user || !isOnline) {
      pushToast('Connectez-vous à Internet avec un compte Google actif pour migrer.', 'warning');
      return;
    }
    setIsSyncing(true);
    try {
      const batch = writeBatch(db);
      if (isAdmin) {
        batch.set(doc(db, 'agencies', 'main'), stripUndefined({ ...agency, updatedBy: user.uid, updatedAt: serverTimestamp() }));
      }
      vehicles.slice(0, 50).forEach((v) =>
        batch.set(doc(db, 'vehicles', v.id), stripUndefined({ ...v, createdBy: user.uid, updatedBy: user.uid, createdAt: serverTimestamp(), updatedAt: serverTimestamp() }))
      );
      clients.slice(0, 50).forEach((c) =>
        batch.set(doc(db, 'clients', c.id), stripUndefined({ ...c, createdBy: user.uid, updatedBy: user.uid, createdAt: serverTimestamp(), updatedAt: serverTimestamp() }))
      );
      reservations.slice(0, 50).forEach((r) =>
        batch.set(doc(db, 'reservations', r.id), stripUndefined({ ...r, createdBy: user.uid, updatedBy: user.uid, createdAt: serverTimestamp(), updatedAt: serverTimestamp() }))
      );
      payments.slice(0, 50).forEach((p) =>
        batch.set(doc(db, 'payments', p.id), stripUndefined({ ...p, createdBy: user.uid, createdAt: serverTimestamp() }))
      );
      maintenance.slice(0, 40).forEach((m) =>
        batch.set(doc(db, 'maintenance', m.id), stripUndefined({ ...m, createdBy: user.uid, updatedBy: user.uid, createdAt: serverTimestamp(), updatedAt: serverTimestamp() }))
      );
      expenses.slice(0, 40).forEach((e) =>
        batch.set(doc(db, 'expenses', e.id), stripUndefined({ ...e, createdBy: user.uid, createdAt: serverTimestamp() }))
      );
      await batch.commit();
      setLastSyncedAt(new Date().toISOString());
      setPendingMutations([]);
      pushToast('Synchronisation initiale vers Firestore terminée.', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'migrate');
    } finally {
      setIsSyncing(false);
    }
  }, [cloudActive, user, isOnline, isAdmin, agency, vehicles, clients, reservations, payments, maintenance, expenses, pushToast]);

  // Generic save/delete helper with optimistic local update + Firestore offline persistence
  const persistEntity = useCallback(
    async <T extends { id: string }>(
      colName: PendingMutation['collection'],
      docObj: T,
      isNew: boolean
    ) => {
      if (!cloudActive || !user) {
        return;
      }
      if (!isOnline) {
        queueMutation({ collection: colName, docId: docObj.id, op: 'set', payload: docObj as unknown as Record<string, unknown> });
        return;
      }
      const ref = doc(db, colName, docObj.id);
      try {
        const clean = stripUndefined(docObj as unknown as Record<string, unknown>);
        if (isNew) {
          await setDoc(ref, {
            ...clean,
            createdAt: serverTimestamp(),
            ...(colName !== 'payments' && colName !== 'expenses' && colName !== 'auditLogs'
              ? { updatedAt: serverTimestamp() }
              : {}),
          });
        } else {
          const { createdAt: _c, createdBy: _cb, ...rest } = clean;
          await updateDoc(ref, {
            ...rest,
            ...(colName !== 'payments' && colName !== 'expenses' ? { updatedAt: serverTimestamp() } : {}),
          });
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        if (msg.toLowerCase().includes('offline') || msg.toLowerCase().includes('unavailable')) {
          queueMutation({ collection: colName, docId: docObj.id, op: 'set', payload: docObj as unknown as Record<string, unknown> });
        } else {
          handleFirestoreError(err, isNew ? OperationType.CREATE : OperationType.UPDATE, `${colName}/${docObj.id}`);
        }
      }
    },
    [cloudActive, user, isOnline, queueMutation]
  );

  // CRUD: Vehicles
  const saveVehicle = useCallback(
    async (input: Omit<Vehicle, 'createdBy' | 'updatedBy' | 'version' | 'createdAt' | 'updatedAt'> & Partial<Pick<Vehicle, 'createdBy' | 'createdAt' | 'version'>>) => {
      const existing = vehicles.find((v) => v.id === input.id);
      const now = new Date().toISOString();
      const full: Vehicle = {
        ...input,
        createdBy: existing?.createdBy || actorUid,
        updatedBy: actorUid,
        version: (existing?.version || 0) + 1,
        createdAt: existing?.createdAt || now,
        updatedAt: now,
      };
      setVehicles((prev) => (existing ? prev.map((v) => (v.id === full.id ? full : v)) : [full, ...prev]));
      await persistEntity('vehicles', full, !existing);
      await appendLog(existing ? 'MAJ_VEHICULE' : 'AJOUT_VEHICULE', 'vehicle', full.id, `${full.brand} ${full.model} (${full.plate})`);
      pushToast(existing ? 'Véhicule mis à jour.' : 'Véhicule ajouté à la flotte.');
    },
    [vehicles, actorUid, persistEntity, appendLog, pushToast]
  );

  const deleteVehicle = useCallback(
    async (id: string) => {
      setVehicles((prev) => prev.filter((v) => v.id !== id));
      if (cloudActive && user) {
        if (!isOnline) queueMutation({ collection: 'vehicles', docId: id, op: 'delete' });
        else {
          try {
            await deleteDoc(doc(db, 'vehicles', id));
          } catch (err) {
            handleFirestoreError(err, OperationType.DELETE, `vehicles/${id}`);
          }
        }
      }
      pushToast('Véhicule supprimé.', 'info');
    },
    [cloudActive, user, isOnline, queueMutation, pushToast]
  );

  // CRUD: Clients
  const saveClient = useCallback(
    async (input: Omit<Client, 'createdBy' | 'updatedBy' | 'version' | 'createdAt' | 'updatedAt'> & Partial<Pick<Client, 'createdBy' | 'createdAt' | 'version'>>) => {
      const existing = clients.find((c) => c.id === input.id);
      const now = new Date().toISOString();
      const full: Client = {
        ...input,
        createdBy: existing?.createdBy || actorUid,
        updatedBy: actorUid,
        version: (existing?.version || 0) + 1,
        createdAt: existing?.createdAt || now,
        updatedAt: now,
      };
      setClients((prev) => (existing ? prev.map((c) => (c.id === full.id ? full : c)) : [full, ...prev]));
      await persistEntity('clients', full, !existing);
      await appendLog(existing ? 'MAJ_CLIENT' : 'AJOUT_CLIENT', 'client', full.id, full.fullName);
      pushToast(existing ? 'Fiche client mise à jour.' : 'Client enregistré.');
    },
    [clients, actorUid, persistEntity, appendLog, pushToast]
  );

  const deleteClient = useCallback(
    async (id: string) => {
      setClients((prev) => prev.filter((c) => c.id !== id));
      if (cloudActive && user) {
        if (!isOnline) queueMutation({ collection: 'clients', docId: id, op: 'delete' });
        else {
          try {
            await deleteDoc(doc(db, 'clients', id));
          } catch (err) {
            handleFirestoreError(err, OperationType.DELETE, `clients/${id}`);
          }
        }
      }
      pushToast('Client supprimé.', 'info');
    },
    [cloudActive, user, isOnline, queueMutation, pushToast]
  );

  // CRUD: Reservations
  const saveReservation = useCallback(
    async (input: Omit<Reservation, 'createdBy' | 'updatedBy' | 'version' | 'createdAt' | 'updatedAt' | 'deviceId' | 'clientMutationId'> & Partial<Pick<Reservation, 'createdBy' | 'createdAt' | 'version' | 'deviceId' | 'clientMutationId'>>) => {
      const existing = reservations.find((r) => r.id === input.id);
      const now = new Date().toISOString();
      const full: Reservation = {
        ...input,
        deviceId: existing?.deviceId || input.deviceId || deviceId,
        clientMutationId: existing?.clientMutationId || input.clientMutationId || generateId('mut'),
        createdBy: existing?.createdBy || actorUid,
        updatedBy: actorUid,
        version: (existing?.version || 0) + 1,
        createdAt: existing?.createdAt || now,
        updatedAt: now,
      };
      setReservations((prev) => (existing ? prev.map((r) => (r.id === full.id ? full : r)) : [full, ...prev]));
      await persistEntity('reservations', full, !existing);
      await appendLog(existing ? 'MAJ_RESERVATION' : 'NOUVELLE_RESERVATION', 'reservation', full.id, `${full.code} (${full.status})`);

      // Sync vehicle status automatically when departing / returning
      const veh = vehicles.find((v) => v.id === full.vehicleId);
      if (veh) {
        let nextStatus = veh.status;
        let nextMileage = veh.mileage;
        if (full.status === 'en_cours') {
          nextStatus = 'loue';
          if (full.checkoutKm && full.checkoutKm > nextMileage) nextMileage = full.checkoutKm;
        } else if ((full.status === 'terminee' || full.status === 'annulee') && veh.status === 'loue') {
          const hasOtherActive = reservations.some(
            (r) => r.id !== full.id && !r.archived && r.vehicleId === veh.id && r.status === 'en_cours'
          );
          const hasBlockingMnt = maintenance.some(
            (m) => m.vehicleId === veh.id && m.blockVehicle && m.status !== 'terminee'
          );
          nextStatus = hasBlockingMnt ? 'maintenance' : hasOtherActive ? 'loue' : 'disponible';
          if (full.checkinKm && full.checkinKm > nextMileage) nextMileage = full.checkinKm;
        }
        if (nextStatus !== veh.status || nextMileage !== veh.mileage) {
          await saveVehicle({ ...veh, status: nextStatus, mileage: nextMileage });
        }
      }
    },
    [reservations, vehicles, maintenance, deviceId, actorUid, persistEntity, appendLog, saveVehicle]
  );

  const deleteReservation = useCallback(
    async (id: string) => {
      setReservations((prev) => prev.filter((r) => r.id !== id));
      if (cloudActive && user) {
        if (!isOnline) queueMutation({ collection: 'reservations', docId: id, op: 'delete' });
        else {
          try {
            await deleteDoc(doc(db, 'reservations', id));
          } catch (err) {
            handleFirestoreError(err, OperationType.DELETE, `reservations/${id}`);
          }
        }
      }
      pushToast('Réservation supprimée.', 'info');
    },
    [cloudActive, user, isOnline, queueMutation, pushToast]
  );

  // CRUD: Payments
  const addPayment = useCallback(
    async (input: Omit<Payment, 'createdBy' | 'createdAt' | 'clientMutationId'>) => {
      const now = new Date().toISOString();
      const full: Payment = {
        ...input,
        clientMutationId: generateId('pmut'),
        createdBy: actorUid,
        createdAt: now,
      };
      setPayments((prev) => [full, ...prev]);
      await persistEntity('payments', full, true);
      await appendLog('PAIEMENT', 'payment', full.id, `${full.type} · ${full.method} · ${full.amount} Ar`);
      pushToast('Paiement enregistré.');
    },
    [actorUid, persistEntity, appendLog, pushToast]
  );

  const deletePayment = useCallback(
    async (id: string) => {
      setPayments((prev) => prev.filter((p) => p.id !== id));
      if (cloudActive && user) {
        if (!isOnline) queueMutation({ collection: 'payments', docId: id, op: 'delete' });
        else {
          try {
            await deleteDoc(doc(db, 'payments', id));
          } catch (err) {
            handleFirestoreError(err, OperationType.DELETE, `payments/${id}`);
          }
        }
      }
      pushToast('Paiement supprimé.', 'info');
    },
    [cloudActive, user, isOnline, queueMutation, pushToast]
  );

  // CRUD: Maintenance (auto-blocks vehicle!)
  const saveMaintenance = useCallback(
    async (input: Omit<MaintenanceRecord, 'createdBy' | 'updatedBy' | 'createdAt' | 'updatedAt'> & Partial<Pick<MaintenanceRecord, 'createdBy' | 'createdAt'>>) => {
      const existing = maintenance.find((m) => m.id === input.id);
      const now = new Date().toISOString();
      const full: MaintenanceRecord = {
        ...input,
        createdBy: existing?.createdBy || actorUid,
        updatedBy: actorUid,
        createdAt: existing?.createdAt || now,
        updatedAt: now,
      };
      setMaintenance((prev) => (existing ? prev.map((m) => (m.id === full.id ? full : m)) : [full, ...prev]));
      await persistEntity('maintenance', full, !existing);
      await appendLog('MAINTENANCE', 'maintenance', full.id, `${full.title} (${full.status})`);

      const veh = vehicles.find((v) => v.id === full.vehicleId);
      if (veh) {
        let nextStatus = veh.status;
        if (full.blockVehicle && full.status !== 'terminee') {
          nextStatus = 'maintenance';
        } else if (full.status === 'terminee' && veh.status === 'maintenance') {
          const otherBlocking = maintenance.some(
            (m) => m.id !== full.id && m.vehicleId === veh.id && m.blockVehicle && m.status !== 'terminee'
          );
          const hasRental = reservations.some(
            (r) => !r.archived && r.vehicleId === veh.id && r.status === 'en_cours'
          );
          nextStatus = otherBlocking ? 'maintenance' : hasRental ? 'loue' : 'disponible';
        }
        const nextMileage =
          full.mileageAtService && full.mileageAtService > veh.mileage ? full.mileageAtService : veh.mileage;
        if (nextStatus !== veh.status || nextMileage !== veh.mileage) {
          await saveVehicle({ ...veh, status: nextStatus, mileage: nextMileage });
        }
      }
      pushToast(existing ? 'Intervention mise à jour.' : 'Maintenance enregistrée.');
    },
    [maintenance, vehicles, reservations, actorUid, persistEntity, appendLog, saveVehicle, pushToast]
  );

  const deleteMaintenance = useCallback(
    async (id: string) => {
      setMaintenance((prev) => prev.filter((m) => m.id !== id));
      if (cloudActive && user) {
        if (!isOnline) queueMutation({ collection: 'maintenance', docId: id, op: 'delete' });
        else {
          try {
            await deleteDoc(doc(db, 'maintenance', id));
          } catch (err) {
            handleFirestoreError(err, OperationType.DELETE, `maintenance/${id}`);
          }
        }
      }
      pushToast('Intervention supprimée.', 'info');
    },
    [cloudActive, user, isOnline, queueMutation, pushToast]
  );

  // CRUD: Expenses
  const addExpense = useCallback(
    async (input: Omit<Expense, 'createdBy' | 'createdAt'>) => {
      const full: Expense = {
        ...input,
        createdBy: actorUid,
        createdAt: new Date().toISOString(),
      };
      setExpenses((prev) => [full, ...prev]);
      await persistEntity('expenses', full, true);
      await appendLog('DEPENSE', 'expense', full.id, `${full.label} · ${full.amount} Ar`);
      pushToast('Dépense enregistrée.');
    },
    [actorUid, persistEntity, appendLog, pushToast]
  );

  const deleteExpense = useCallback(
    async (id: string) => {
      setExpenses((prev) => prev.filter((e) => e.id !== id));
      if (cloudActive && user) {
        if (!isOnline) queueMutation({ collection: 'expenses', docId: id, op: 'delete' });
        else {
          try {
            await deleteDoc(doc(db, 'expenses', id));
          } catch (err) {
            handleFirestoreError(err, OperationType.DELETE, `expenses/${id}`);
          }
        }
      }
      pushToast('Dépense supprimée.', 'info');
    },
    [cloudActive, user, isOnline, queueMutation, pushToast]
  );

  // Agency settings
  const saveAgencySettings = useCallback(
    async (next: AgencySettings) => {
      const updated: AgencySettings = {
        ...next,
        currency: 'MGA',
        updatedBy: actorUid,
        updatedAt: new Date().toISOString(),
      };
      setAgency(updated);
      if (cloudActive && user && isAdmin) {
        if (!isOnline) {
          queueMutation({ collection: 'agencies', docId: 'main', op: 'set', payload: updated as unknown as Record<string, unknown> });
        } else {
          try {
            await setDoc(doc(db, 'agencies', 'main'), stripUndefined({ ...updated, updatedBy: user.uid, updatedAt: serverTimestamp() }));
          } catch (err) {
            handleFirestoreError(err, OperationType.WRITE, 'agencies/main');
          }
        }
      }
      pushToast('Paramètres de l’agence enregistrés.');
    },
    [actorUid, cloudActive, user, isAdmin, isOnline, queueMutation, pushToast]
  );

  const updateStaffRole = useCallback(
    async (uid: string, role: UserRole, active: boolean) => {
      if (!cloudActive || !user || !isAdmin) return;
      try {
        await updateDoc(doc(db, 'users', uid), {
          role,
          active,
          updatedAt: serverTimestamp(),
        });
        pushToast('Rôle mis à jour.');
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
      }
    },
    [cloudActive, user, isAdmin, pushToast]
  );

  // Atomic invoice numbering (Firestore transaction online, provisional PROV-DEV-YYYY-SEQ offline)
  const issueInvoiceForReservation = useCallback(
    async (reservationId: string): Promise<string> => {
      const r = reservations.find((item) => item.id === reservationId);
      if (!r) throw new Error('Réservation introuvable');
      if (r.invoiceStatus === 'officielle' && r.invoiceNumber) {
        return r.invoiceNumber;
      }

      const year = new Date().getFullYear();
      const issuedAt = todayISO();

      if (cloudActive && user && isOnline) {
        const counterRef = doc(db, 'counters', `invoice_${year}`);
        try {
          const officialNum = await runTransaction(db, async (tx) => {
            const snap = await tx.get(counterRef);
            const nextSeq = snap.exists() ? Number(snap.data().seq || 0) + 1 : 1;
            if (snap.exists()) {
              tx.update(counterRef, {
                seq: nextSeq,
                updatedBy: user.uid,
                updatedAt: serverTimestamp(),
              });
            } else {
              tx.set(counterRef, {
                year,
                seq: 1,
                updatedBy: user.uid,
                updatedAt: serverTimestamp(),
              });
            }
            return getOfficialInvoiceNumber(agency.invoicePrefix, year, nextSeq);
          });
          await saveReservation({
            ...r,
            invoiceNumber: officialNum,
            invoiceStatus: 'officielle',
            invoiceIssuedAt: issuedAt,
          });
          await appendLog('FACTURE_OFFICIELLE', 'reservation', r.id, `Numéro fiscal attribué : ${officialNum}`);
          pushToast(`Facture officielle ${officialNum} émise.`, 'success');
          return officialNum;
        } catch (err) {
          console.warn('Transaction compteur échouée, émission provisoire hors ligne:', err);
        }
      }

      // Offline / local fallback: collision-free provisional number
      const provNum = r.provisionalInvoiceNumber || getProvisionalInvoiceNumber(year, nextProvisionalSeq());
      await saveReservation({
        ...r,
        provisionalInvoiceNumber: provNum,
        invoiceStatus: 'provisoire',
        invoiceIssuedAt: issuedAt,
      });
      await appendLog('FACTURE_PROVISOIRE', 'reservation', r.id, `Numéro provisoire hors ligne : ${provNum}`);
      pushToast(`Facture provisoire ${provNum} émise (hors ligne).`, 'warning');
      return provNum;
    },
    [reservations, cloudActive, user, isOnline, agency.invoicePrefix, saveReservation, appendLog, pushToast]
  );

  const upgradeProvisionalInvoices = useCallback(async () => {
    if (!cloudActive || !user || !isOnline) {
      pushToast('Connexion cloud requise pour attribuer les numéros officiels FAC.', 'warning');
      return 0;
    }
    let count = 0;
    for (const r of provisionalInvoices) {
      await issueInvoiceForReservation(r.id);
      count++;
    }
    if (count > 0) pushToast(`${count} facture(s) provisoire(s) convertie(s) en numéros officiels.`);
    return count;
  }, [cloudActive, user, isOnline, provisionalInvoices, issueInvoiceForReservation, pushToast]);

  const resolveReservationConflict = useCallback(
    async (keepId: string, cancelId: string, note = 'Conflit hors ligne résolu : priorité accordée.') => {
      const keep = reservations.find((r) => r.id === keepId);
      const cancel = reservations.find((r) => r.id === cancelId);
      if (keep) {
        await saveReservation({ ...keep, conflictStatus: 'resolu', conflictNote: note });
      }
      if (cancel) {
        await saveReservation({ ...cancel, status: 'annulee', conflictStatus: 'resolu', conflictNote: note });
      }
      await appendLog('RESOLUTION_CONFLIT', 'reservation', keepId, `Conflit résolu : ${keep?.code} conservée, ${cancel?.code} annulée.`);
      pushToast('Conflit résolu : la réservation concurrente a été annulée.', 'success');
    },
    [reservations, saveReservation, appendLog, pushToast]
  );

  const markConflictResolved = useCallback(
    async (id: string, note: string) => {
      const r = reservations.find((x) => x.id === id);
      if (!r) return;
      await saveReservation({ ...r, conflictStatus: 'resolu', conflictNote: note });
      pushToast('Conflit marqué comme résolu.');
    },
    [reservations, saveReservation, pushToast]
  );

  const activateTrial7Days = useCallback(async () => {
    const start = todayISO();
    const expires = addDaysISO(start, 7);
    const updated: AgencySettings = {
      ...agency,
      v3LicenseEnabled: true,
      v3LicensePlan: 'trial_7d',
      v3LicenseKey: '',
      v3TrialStartedAt: start,
      v3LicenseExpiresAt: expires,
      v3CloudSyncEnabled: true,
    };
    await saveAgencySettings(updated);
    await appendLog('LICENCE_ESSAI', 'agency', 'main', `Essai 7 jours activé jusqu'au ${expires}.`);
    pushToast(`Essai gratuit 7 jours activé jusqu'au ${expires}. La synchro Google est débloquée.`, 'success');
  }, [agency, saveAgencySettings, appendLog, pushToast]);

  const activateLicenseKey = useCallback(
    async (rawKey: string): Promise<{ ok: boolean; message: string }> => {
      const key = rawKey.trim().toUpperCase();
      if (!isValidV3LicenseKey(key)) {
        return {
          ok: false,
          message: 'Format invalide. Exemple attendu : RML-MF3-M2026-8841 (mensuel) ou RML-MF3-A2026-9902 (annuel).',
        };
      }
      const durationDays = inferLicenseDurationDays(key);
      const start = todayISO();
      const expires = addDaysISO(start, durationDays);
      const plan: AgencySettings['v3LicensePlan'] =
        durationDays >= 365 ? 'annual' : durationDays <= 7 ? 'trial_7d' : 'monthly';
      const updated: AgencySettings = {
        ...agency,
        v3LicenseEnabled: true,
        v3LicenseKey: key,
        v3LicensePlan: plan,
        v3LicenseExpiresAt: expires,
        v3CloudSyncEnabled: true,
      };
      await saveAgencySettings(updated);
      await appendLog('LICENCE_ACTIVEE', 'agency', 'main', `Licence ${plan} activée (${key}) jusqu'au ${expires}.`);
      const msg = `Licence activée jusqu'au ${expires} (${durationDays} jours). Synchronisation Cloud débloquée.`;
      pushToast(msg, 'success');
      return { ok: true, message: msg };
    },
    [agency, saveAgencySettings, appendLog, pushToast]
  );

  const deactivateLicense = useCallback(async () => {
    const updated: AgencySettings = {
      ...agency,
      v3LicensePlan: 'none',
      v3LicenseKey: '',
      v3TrialStartedAt: '',
      v3LicenseExpiresAt: '',
      v3CloudSyncEnabled: false,
    };
    await saveAgencySettings(updated);
    pushToast('Licence réinitialisée. Synchronisation Google masquée.', 'info');
  }, [agency, saveAgencySettings, pushToast]);

  const updateMaintenanceCategories = useCallback(
    async (categories: string[]) => {
      const clean = Array.from(new Set(categories.map((c) => c.trim()).filter(Boolean)));
      if (clean.length === 0) return;
      await saveAgencySettings({ ...agency, maintenanceCategories: clean });
      pushToast('Catégories de maintenance mises à jour.', 'success');
    },
    [agency, saveAgencySettings, pushToast]
  );

  const value: AppContextValue = {
    authReady,
    user,
    profile,
    workspaceMode,
    isAdmin,
    isOnline,
    browserOnline,
    simulatedOffline,
    setSimulatedOffline,
    isSyncing,
    hasFirestorePendingWrites,
    lastSyncedAt,
    deviceId,
    authError,
    agency,
    vehicles,
    clients,
    reservations,
    payments,
    maintenance,
    expenses,
    auditLogs,
    staffList,
    pendingMutations,
    conflicts,
    provisionalInvoices,
    toasts,
    pushToast,
    dismissToast,
    signInWithGoogle,
    enterLocalMode,
    logout,
    seedSampleData,
    syncNow,
    migrateLocalToFirebase,
    saveVehicle,
    deleteVehicle,
    saveClient,
    deleteClient,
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
