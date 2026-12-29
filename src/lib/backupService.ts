import type {
  AgencySettings,
  AuditLog,
  Client,
  Driver,
  DriverPayment,
  Expense,
  MaintenanceRecord,
  Payment,
  Reservation,
  Vehicle,
} from '../types';

export interface MadaFleetBackupPayload {
  format: 'madafleet-backup-v1';
  exportedAt: string;
  reason?: string;
  agency: AgencySettings;
  vehicles: Vehicle[];
  clients: Client[];
  drivers: Driver[];
  driverPayments: DriverPayment[];
  reservations: Reservation[];
  payments: Payment[];
  maintenance: MaintenanceRecord[];
  expenses: Expense[];
  auditLogs?: AuditLog[];
}

export interface BackupCounts {
  vehicles: number;
  clients: number;
  drivers: number;
  driverPayments: number;
  reservations: number;
  payments: number;
  maintenance: number;
  expenses: number;
  total: number;
}

export interface LocalRestorePoint {
  id: string;
  createdAt: string;
  reason: string;
  counts: BackupCounts;
  payload: MadaFleetBackupPayload;
}

const RESTORE_POINTS_KEY = 'madafleet_restore_points_v1';
const LAST_DAILY_BACKUP_KEY = 'madafleet_last_daily_backup_day_v1';
const MAX_RESTORE_POINTS = 8;

const IDB_NAME = 'madafleet_backup_fs_v1';
const IDB_STORE = 'handles';
const IDB_DIR_KEY = 'download_backup_dir';

// Minimal typing for File System Access API (Chrome/Edge Desktop & Android)
interface FsWritable {
  write: (data: string) => Promise<void>;
  close: () => Promise<void>;
}
interface FsFileHandle {
  createWritable: () => Promise<FsWritable>;
}
interface FsDirHandle {
  name: string;
  getFileHandle: (name: string, options?: { create?: boolean }) => Promise<FsFileHandle>;
  queryPermission?: (opts: { mode: 'readwrite' }) => Promise<'granted' | 'denied' | 'prompt'>;
  requestPermission?: (opts: { mode: 'readwrite' }) => Promise<'granted' | 'denied' | 'prompt'>;
}

declare global {
  interface Window {
    showDirectoryPicker?: (opts?: { mode?: 'read' | 'readwrite'; id?: string; startIn?: string }) => Promise<FsDirHandle>;
    Capacitor?: {
      isNativePlatform?: () => boolean;
      Plugins?: {
        Filesystem?: {
          writeFile: (opts: {
            path: string;
            data: string;
            directory: string;
            encoding: string;
            recursive?: boolean;
          }) => Promise<unknown>;
        };
      };
    };
  }
}

export function computeBackupCounts(data: {
  vehicles?: unknown[];
  clients?: unknown[];
  drivers?: unknown[];
  driverPayments?: unknown[];
  reservations?: unknown[];
  payments?: unknown[];
  maintenance?: unknown[];
  expenses?: unknown[];
}): BackupCounts {
  const vehicles = Array.isArray(data.vehicles) ? data.vehicles.length : 0;
  const clients = Array.isArray(data.clients) ? data.clients.length : 0;
  const drivers = Array.isArray(data.drivers) ? data.drivers.length : 0;
  const driverPayments = Array.isArray(data.driverPayments) ? data.driverPayments.length : 0;
  const reservations = Array.isArray(data.reservations) ? data.reservations.length : 0;
  const payments = Array.isArray(data.payments) ? data.payments.length : 0;
  const maintenance = Array.isArray(data.maintenance) ? data.maintenance.length : 0;
  const expenses = Array.isArray(data.expenses) ? data.expenses.length : 0;
  return {
    vehicles,
    clients,
    drivers,
    driverPayments,
    reservations,
    payments,
    maintenance,
    expenses,
    total: vehicles + clients + drivers + driverPayments + reservations + payments + maintenance + expenses,
  };
}

export function buildCompactPayload(
  data: {
    agency: AgencySettings;
    vehicles: Vehicle[];
    clients: Client[];
    drivers: Driver[];
    driverPayments: DriverPayment[];
    reservations: Reservation[];
    payments: Payment[];
    maintenance: MaintenanceRecord[];
    expenses: Expense[];
    auditLogs?: AuditLog[];
  },
  reason: string,
  stripDataUrls = false
): MadaFleetBackupPayload {
  const vehicles = stripDataUrls
    ? data.vehicles.map((v) => ({
        ...v,
        photoUrl: v.photoUrl && v.photoUrl.startsWith('data:') ? '' : v.photoUrl,
      }))
    : data.vehicles;

  return {
    format: 'madafleet-backup-v1',
    exportedAt: new Date().toISOString(),
    reason,
    agency: data.agency,
    vehicles,
    clients: data.clients,
    drivers: data.drivers,
    driverPayments: data.driverPayments,
    reservations: data.reservations,
    payments: data.payments,
    maintenance: data.maintenance,
    expenses: data.expenses,
    auditLogs: data.auditLogs ? data.auditLogs.slice(0, 60) : undefined,
  };
}

export function formatBackupFilename(prefix = 'madafleet-backup'): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const stamp = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}_${pad(d.getHours())}-${pad(d.getMinutes())}`;
  return `${prefix}-${stamp}.json`;
}

export async function downloadJsonBackup(
  payload: MadaFleetBackupPayload,
  filename = formatBackupFilename()
): Promise<{ ok: boolean; locationLabel?: string }> {
  if (isCapacitorNativeAndroid()) {
    const res = await tryWriteCapacitorDownloadBackup(payload, filename);
    if (res.ok) {
      return { ok: true, locationLabel: res.path || `Download/backup/${filename}` };
    }
  }
  const json = JSON.stringify(payload, null, 2);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return { ok: true, locationLabel: filename };
}

export async function parseBackupFile(file: File): Promise<MadaFleetBackupPayload> {
  const text = await file.text();
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('Fichier JSON invalide ou corrompu.');
  }
  const obj = parsed as Partial<MadaFleetBackupPayload>;
  if (!obj || typeof obj !== 'object' || !Array.isArray(obj.vehicles) || !Array.isArray(obj.clients)) {
    throw new Error('Ce fichier ne correspond pas à une sauvegarde MadaFleet valide.');
  }
  return {
    format: 'madafleet-backup-v1',
    exportedAt: typeof obj.exportedAt === 'string' ? obj.exportedAt : new Date().toISOString(),
    reason: typeof obj.reason === 'string' ? obj.reason : file.name,
    agency: obj.agency as AgencySettings,
    vehicles: obj.vehicles || [],
    clients: obj.clients || [],
    drivers: Array.isArray(obj.drivers) ? obj.drivers : [],
    driverPayments: Array.isArray(obj.driverPayments) ? obj.driverPayments : [],
    reservations: Array.isArray(obj.reservations) ? obj.reservations : [],
    payments: Array.isArray(obj.payments) ? obj.payments : [],
    maintenance: Array.isArray(obj.maintenance) ? obj.maintenance : [],
    expenses: Array.isArray(obj.expenses) ? obj.expenses : [],
    auditLogs: Array.isArray(obj.auditLogs) ? obj.auditLogs : undefined,
  };
}

// --- Internal rolling restore points (localStorage) ---

export function loadRestorePoints(): LocalRestorePoint[] {
  try {
    const raw = localStorage.getItem(RESTORE_POINTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as LocalRestorePoint[]) : [];
  } catch {
    return [];
  }
}

export function appendRestorePoint(
  data: {
    agency: AgencySettings;
    vehicles: Vehicle[];
    clients: Client[];
    drivers: Driver[];
    driverPayments: DriverPayment[];
    reservations: Reservation[];
    payments: Payment[];
    maintenance: MaintenanceRecord[];
    expenses: Expense[];
    auditLogs?: AuditLog[];
  },
  reason: string
): LocalRestorePoint[] {
  const compact = buildCompactPayload(data, reason, true);
  const point: LocalRestorePoint = {
    id: `rp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    createdAt: new Date().toISOString(),
    reason,
    counts: computeBackupCounts(compact),
    payload: compact,
  };
  const prev = loadRestorePoints();
  const next = [point, ...prev].slice(0, MAX_RESTORE_POINTS);

  // Gracefully trim oldest points if localStorage quota is tight
  let copy = [...next];
  while (copy.length > 0) {
    try {
      localStorage.setItem(RESTORE_POINTS_KEY, JSON.stringify(copy));
      return copy;
    } catch {
      copy = copy.slice(0, -1);
    }
  }
  return prev;
}

export function removeRestorePoint(id: string): LocalRestorePoint[] {
  const next = loadRestorePoints().filter((p) => p.id !== id);
  try {
    localStorage.setItem(RESTORE_POINTS_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

// --- Daily backup tracking ---

export function getLastDailyBackupDay(): string | null {
  try {
    return localStorage.getItem(LAST_DAILY_BACKUP_KEY);
  } catch {
    return null;
  }
}

export function markDailyBackupDone(dayISO: string): void {
  try {
    localStorage.setItem(LAST_DAILY_BACKUP_KEY, dayISO);
  } catch {
    // ignore
  }
}

// --- IndexedDB persistence for user-selected Download/backup directory handle ---

function openHandleDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(IDB_STORE)) {
        req.result.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function saveDirHandle(handle: FsDirHandle): Promise<void> {
  const db = await openHandleDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).put(handle, IDB_DIR_KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function loadDirHandle(): Promise<FsDirHandle | null> {
  try {
    const db = await openHandleDb();
    return await new Promise<FsDirHandle | null>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(IDB_DIR_KEY);
      req.onsuccess = () => resolve((req.result as FsDirHandle) || null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function forgetBackupDirectory(): Promise<void> {
  try {
    const db = await openHandleDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).delete(IDB_DIR_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore
  }
}

export function isDirectoryPickerSupported(): boolean {
  return typeof window !== 'undefined' && typeof window.showDirectoryPicker === 'function';
}

export async function getSavedBackupDirectoryName(): Promise<string | null> {
  const handle = await loadDirHandle();
  return handle ? handle.name : null;
}

export async function pickBackupDirectory(): Promise<string | null> {
  if (!window.showDirectoryPicker) return null;
  const handle = await window.showDirectoryPicker({
    mode: 'readwrite',
    id: 'madafleet-backup-folder',
    startIn: 'downloads',
  });
  await saveDirHandle(handle);
  return handle.name;
}

export async function writeBackupToPickedDirectory(
  payload: MadaFleetBackupPayload,
  filename: string
): Promise<{ ok: boolean; folder?: string }> {
  try {
    const handle = await loadDirHandle();
    if (!handle) return { ok: false };

    if (handle.queryPermission) {
      const perm = await handle.queryPermission({ mode: 'readwrite' });
      if (perm !== 'granted') {
        if (handle.requestPermission) {
          const req = await handle.requestPermission({ mode: 'readwrite' });
          if (req !== 'granted') return { ok: false };
        } else {
          return { ok: false };
        }
      }
    }

    const fileHandle = await handle.getFileHandle(filename, { create: true });
    const writable = await fileHandle.createWritable();
    await writable.write(JSON.stringify(payload, null, 2));
    await writable.close();
    return { ok: true, folder: handle.name };
  } catch {
    return { ok: false };
  }
}

// --- Native Capacitor Android writer (Download/backup/<filename>) ---

export function isCapacitorNativeAndroid(): boolean {
  return Boolean(
    typeof window !== 'undefined' &&
      window.Capacitor?.isNativePlatform?.() &&
      window.Capacitor?.Plugins?.Filesystem
  );
}

export async function tryWriteCapacitorDownloadBackup(
  payload: MadaFleetBackupPayload,
  filename: string
): Promise<{ ok: boolean; path?: string }> {
  const fs = window.Capacitor?.Plugins?.Filesystem;
  if (!fs || !window.Capacitor?.isNativePlatform?.()) return { ok: false };

  const json = JSON.stringify(payload, null, 2);
  // Try public Download/backup first (works seamlessly on API 29 with legacy storage), fallback to Documents/backup
  const targets = [
    { directory: 'EXTERNAL_STORAGE', path: `Download/backup/${filename}` },
    { directory: 'DOCUMENTS', path: `MadaFleet/backup/${filename}` },
  ];
  for (const t of targets) {
    try {
      await fs.writeFile({
        path: t.path,
        data: json,
        directory: t.directory,
        encoding: 'utf8',
        recursive: true,
      });
      return { ok: true, path: t.path };
    } catch {
      // try next target
    }
  }
  return { ok: false };
}

/**
 * Attempts to write a backup file silently to Download/backup (Capacitor Android or chosen directory handle).
 * Returns where the file was written so the UI can report accurately.
 */
export async function tryAutoWriteToBackupFolder(
  payload: MadaFleetBackupPayload,
  filename = formatBackupFilename()
): Promise<{ written: boolean; target: 'android' | 'folder' | 'none'; locationLabel?: string }> {
  const native = await tryWriteCapacitorDownloadBackup(payload, filename);
  if (native.ok) {
    return { written: true, target: 'android', locationLabel: native.path || `Download/backup/${filename}` };
  }
  const dir = await writeBackupToPickedDirectory(payload, filename);
  if (dir.ok) {
    return { written: true, target: 'folder', locationLabel: `${dir.folder}/${filename}` };
  }
  return { written: false, target: 'none' };
}
