export const APPFORGE_API_BASE = 'https://appforge-license-api.lalainaadclick.workers.dev';
export const APPFORGE_DEFAULT_PRODUCT_ID = 'MADAFLEET';
export const APPFORGE_MAX_SNAPSHOT_BYTES = 440_000;

const INSTALL_ID_KEY = 'madafleet_appforge_install_id';
const ENTITLEMENT_KEY = 'madafleet_appforge_entitlement_v3';

export type AppForgeLicenseMode = 'individual' | 'collaborative' | 'owner_master';

export interface AppForgeEntitlement {
  version: 3;
  apiBase: string;
  productId: string;
  installationId: string;
  kind: 'none' | 'trial' | 'license';
  licenseToken: string;
  cloudToken: string;
  cloudExpiresAt: string | null;
  startedAt: string | null;
  expiresAt: string | null;
  licenseMode: AppForgeLicenseMode | null;
  ownerMaster: boolean;
  lastVerifiedAt: string | null;
  revokedAt: string | null;
  revokedReason: string | null;
  revisions: Record<string, number>;
  lastSnapshotAt: string | null;
}

export interface AppForgeApiError extends Error {
  status?: number;
  data?: Record<string, unknown>;
}

export interface AppForgeQuotaInfo {
  enabled: boolean;
  maxBytes: number;
  usedBytes: number;
  requestsDay: number;
  requestsUsedToday?: number;
}

function makeUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function getOrCreateInstallationId(): string {
  try {
    const existing = localStorage.getItem(INSTALL_ID_KEY);
    if (existing && existing.length >= 16 && existing.length <= 120) return existing;
    const id = `mf-${makeUuid()}`;
    localStorage.setItem(INSTALL_ID_KEY, id);
    return id;
  } catch {
    return `mf-session-${makeUuid()}`;
  }
}

export function createEmptyEntitlement(productId = APPFORGE_DEFAULT_PRODUCT_ID): AppForgeEntitlement {
  return {
    version: 3,
    apiBase: APPFORGE_API_BASE,
    productId: normalizeProductId(productId),
    installationId: getOrCreateInstallationId(),
    kind: 'none',
    licenseToken: '',
    cloudToken: '',
    cloudExpiresAt: null,
    startedAt: null,
    expiresAt: null,
    licenseMode: null,
    ownerMaster: false,
    lastVerifiedAt: null,
    revokedAt: null,
    revokedReason: null,
    revisions: {},
    lastSnapshotAt: null,
  };
}

export function normalizeProductId(raw: string): string {
  const cleaned = String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '');
  if (cleaned.length >= 3 && cleaned.length <= 40) return cleaned;
  return APPFORGE_DEFAULT_PRODUCT_ID;
}

export function isValidProductId(raw: string): boolean {
  return /^[A-Z0-9_-]{3,40}$/.test(String(raw || '').trim().toUpperCase());
}

export function loadEntitlement(): AppForgeEntitlement {
  try {
    const raw = localStorage.getItem(ENTITLEMENT_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AppForgeEntitlement>;
      return {
        ...createEmptyEntitlement(parsed.productId || APPFORGE_DEFAULT_PRODUCT_ID),
        ...parsed,
        version: 3,
        apiBase: APPFORGE_API_BASE,
        installationId: getOrCreateInstallationId(),
        revisions: parsed.revisions || {},
      };
    }
  } catch {
    // ignore corrupted storage
  }
  return createEmptyEntitlement();
}

export function saveEntitlement(record: AppForgeEntitlement): void {
  try {
    localStorage.setItem(ENTITLEMENT_KEY, JSON.stringify(record));
  } catch {
    // ignore quota errors
  }
}

export function resetEntitlement(keepProductId = true): AppForgeEntitlement {
  const prev = loadEntitlement();
  const next = createEmptyEntitlement(keepProductId ? prev.productId : APPFORGE_DEFAULT_PRODUCT_ID);
  saveEntitlement(next);
  return next;
}

async function workerRequest<T = Record<string, unknown>>(
  path: string,
  options: RequestInit = {},
  bearerToken = ''
): Promise<T> {
  const headers: Record<string, string> = {
    ...((options.headers as Record<string, string>) || {}),
  };
  if (options.body && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  if (bearerToken) {
    headers.Authorization = `Bearer ${bearerToken}`;
  }

  let response: Response;
  try {
    response = await fetch(`${APPFORGE_API_BASE}${path}`, {
      ...options,
      headers,
    });
  } catch {
    const err = new Error(
      'Worker Cloudflare AppForge injoignable (hors ligne ou réseau bloqué). Vos données locales restent intactes.'
    ) as AppForgeApiError;
    err.status = 0;
    throw err;
  }

  const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok) {
    const message =
      typeof data.error === 'string' && data.error.trim()
        ? data.error
        : `Le Worker AppForge a répondu HTTP ${response.status}.`;
    const err = new Error(message) as AppForgeApiError;
    err.status = response.status;
    err.data = data;
    throw err;
  }
  return data as T;
}

export async function appforgeHealthCheck(): Promise<{ ok: boolean; time?: string }> {
  return workerRequest<{ ok: boolean; time?: string }>('/health', { method: 'GET' });
}

export async function appforgeStartTrial(productIdInput?: string): Promise<AppForgeEntitlement> {
  const current = loadEntitlement();
  const productId = normalizeProductId(productIdInput || current.productId);
  const installationId = getOrCreateInstallationId();

  const data = await workerRequest<{
    ok: boolean;
    active: boolean;
    token: string;
    startedAt?: string;
    expiresAt?: string;
    cloudAccess?: { token?: string; expiresAt?: string };
  }>('/v1/trial', {
    method: 'POST',
    body: JSON.stringify({ productId, installationId }),
  });

  if (!data?.token) {
    throw new Error('Réponse incomplète du Worker AppForge (jeton manquant).');
  }

  const next: AppForgeEntitlement = {
    ...current,
    productId,
    installationId,
    kind: 'trial',
    licenseToken: data.token,
    cloudToken: data.cloudAccess?.token || '',
    cloudExpiresAt: data.cloudAccess?.expiresAt || null,
    startedAt: data.startedAt || new Date().toISOString(),
    expiresAt: data.expiresAt || null,
    licenseMode: 'individual',
    ownerMaster: false,
    lastVerifiedAt: new Date().toISOString(),
    revokedAt: null,
    revokedReason: null,
  };
  saveEntitlement(next);
  return next;
}

export async function appforgeActivateLicense(
  codeInput: string,
  productIdInput?: string
): Promise<AppForgeEntitlement> {
  const code = String(codeInput || '').trim().toUpperCase();
  if (code.length < 12 || code.length > 80) {
    throw new Error('Format de code invalide (12 à 80 caractères, ex. APF-XXXXX-XXXXX-XXXXX-XXXXX).');
  }

  const current = loadEntitlement();
  const productId = normalizeProductId(productIdInput || current.productId);
  const installationId = getOrCreateInstallationId();

  const data = await workerRequest<{
    ok: boolean;
    token: string;
    expiresAt?: string | null;
    licenseMode?: AppForgeLicenseMode;
    ownerMaster?: boolean;
    cloudAccess?: { token?: string; expiresAt?: string };
  }>('/v1/activate', {
    method: 'POST',
    body: JSON.stringify({ productId, code, installationId }),
  });

  if (!data?.token) {
    throw new Error('Activation refusée : aucun jeton signé retourné par le Worker.');
  }

  const next: AppForgeEntitlement = {
    ...current,
    productId,
    installationId,
    kind: 'license',
    licenseToken: data.token,
    cloudToken: data.cloudAccess?.token || '',
    cloudExpiresAt: data.cloudAccess?.expiresAt || null,
    startedAt: new Date().toISOString(),
    expiresAt: data.expiresAt || null,
    licenseMode: data.licenseMode || 'individual',
    ownerMaster: Boolean(data.ownerMaster),
    lastVerifiedAt: new Date().toISOString(),
    revokedAt: null,
    revokedReason: null,
  };
  saveEntitlement(next);
  return next;
}

export async function appforgeCheckStatus(): Promise<{
  entitlement: AppForgeEntitlement;
  state: 'active' | 'trial' | 'expired' | 'revoked' | 'unlicensed' | 'offline';
  message: string;
}> {
  const current = loadEntitlement();
  if (!current.licenseToken) {
    return {
      entitlement: current,
      state: 'unlicensed',
      message: 'Aucune licence ou essai AppForge V3 actif sur cet appareil.',
    };
  }

  try {
    const res = await workerRequest<{
      active?: boolean;
      expiresAt?: string | null;
      revoked?: boolean;
      expired?: boolean;
      invalid?: boolean;
      error?: string;
    }>('/v1/status', {
      method: 'POST',
      body: JSON.stringify({
        productId: current.productId,
        token: current.licenseToken,
        installationId: current.installationId,
      }),
    });

    if (!res.active) {
      const reason = res.error || 'Licence révoquée, désactivée ou expirée côté serveur.';
      const next: AppForgeEntitlement = {
        ...current,
        licenseToken: '',
        cloudToken: '',
        cloudExpiresAt: null,
        revokedAt: new Date().toISOString(),
        revokedReason: reason,
        expiresAt: res.expiresAt ?? current.expiresAt,
        lastVerifiedAt: new Date().toISOString(),
      };
      saveEntitlement(next);
      return {
        entitlement: next,
        state: res.expired ? 'expired' : 'revoked',
        message: reason,
      };
    }

    const next: AppForgeEntitlement = {
      ...current,
      expiresAt: res.expiresAt !== undefined ? res.expiresAt : current.expiresAt,
      lastVerifiedAt: new Date().toISOString(),
      revokedAt: null,
      revokedReason: null,
    };
    saveEntitlement(next);
    return {
      entitlement: next,
      state: next.kind === 'trial' ? 'trial' : 'active',
      message: 'Statut confirmé en ligne par Cloudflare AppForge V3.',
    };
  } catch (error) {
    const err = error as AppForgeApiError;
    if (err.status === 401 || err.status === 403 || err.data?.revoked || err.data?.expired || err.data?.invalid) {
      const next: AppForgeEntitlement = {
        ...current,
        licenseToken: '',
        cloudToken: '',
        cloudExpiresAt: null,
        revokedAt: new Date().toISOString(),
        revokedReason: err.message,
        lastVerifiedAt: new Date().toISOString(),
      };
      saveEntitlement(next);
      return {
        entitlement: next,
        state: err.data?.expired ? 'expired' : 'revoked',
        message: err.message,
      };
    }
    return {
      entitlement: current,
      state: 'offline',
      message: err.message || 'Vérification en ligne différée (hors ligne).',
    };
  }
}

async function ensureCloudToken(force = false): Promise<string> {
  let current = loadEntitlement();
  if (!current.licenseToken) {
    throw new Error('Activez d’abord un essai 7 jours ou une clé de licence AppForge V3.');
  }
  const expiresMs = current.cloudExpiresAt ? Date.parse(current.cloudExpiresAt) : NaN;
  if (!force && current.cloudToken && Number.isFinite(expiresMs) && expiresMs > Date.now() + 60_000) {
    return current.cloudToken;
  }
  const renewed = await workerRequest<{ ok: boolean; token?: string; expiresAt?: string }>(
    '/v1/cloud/token',
    {
      method: 'POST',
      body: JSON.stringify({
        productId: current.productId,
        installationId: current.installationId,
        licenseToken: current.licenseToken,
      }),
    }
  );
  if (!renewed.token) {
    throw new Error('Le Worker AppForge n’a pas retourné de jeton Cloud.');
  }
  current = {
    ...current,
    cloudToken: renewed.token,
    cloudExpiresAt: renewed.expiresAt || null,
    lastVerifiedAt: new Date().toISOString(),
  };
  saveEntitlement(current);
  return renewed.token;
}

export async function appforgeGetQuota(): Promise<AppForgeQuotaInfo> {
  const token = await ensureCloudToken();
  return workerRequest<AppForgeQuotaInfo>('/v1/cloud/quota', { method: 'GET' }, token);
}

export async function appforgePushSnapshot(
  resource: string,
  snapshot: unknown
): Promise<{ revision: number; bytes: number; entitlement: AppForgeEntitlement }> {
  const current = loadEntitlement();
  const safeResource = resource.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '') || 'default';
  const expectedRevision = current.revisions[safeResource] ?? 0;
  const payload = JSON.stringify({ expectedRevision, snapshot });
  const bytes = new TextEncoder().encode(payload).byteLength;

  if (bytes > APPFORGE_MAX_SNAPSHOT_BYTES) {
    throw new Error(
      `La sauvegarde dépasse 440 Ko (${Math.round(bytes / 1024)} Ko). Réduisez les données ou photos embarquées avant l’envoi vers Cloudflare D1.`
    );
  }

  let token = await ensureCloudToken();
  let result: { revision?: number };
  try {
    result = await workerRequest<{ revision?: number }>(
      `/v1/cloud/snapshot?resource=${encodeURIComponent(safeResource)}`,
      { method: 'PUT', body: payload },
      token
    );
  } catch (error) {
    const err = error as AppForgeApiError;
    if (err.status === 401) {
      token = await ensureCloudToken(true);
      result = await workerRequest<{ revision?: number }>(
        `/v1/cloud/snapshot?resource=${encodeURIComponent(safeResource)}`,
        { method: 'PUT', body: payload },
        token
      );
    } else if (err.status === 409) {
      throw new Error(
        'Conflit de révision sur Cloudflare D1 : un autre appareil a envoyé une sauvegarde plus récente. Restaurez ou vérifiez avant de renvoyer.'
      );
    } else {
      throw err;
    }
  }

  const nextRev = typeof result.revision === 'number' ? result.revision : expectedRevision + 1;
  const updated: AppForgeEntitlement = {
    ...loadEntitlement(),
    revisions: { ...loadEntitlement().revisions, [safeResource]: nextRev },
    lastSnapshotAt: new Date().toISOString(),
  };
  saveEntitlement(updated);
  return { revision: nextRev, bytes, entitlement: updated };
}

export async function appforgePullSnapshot<T = Record<string, unknown>>(
  resource: string
): Promise<{ revision: number; snapshot: T | null; updatedAt?: string; entitlement: AppForgeEntitlement }> {
  const safeResource = resource.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '') || 'default';
  const token = await ensureCloudToken();
  const data = await workerRequest<{ revision?: number; snapshot?: T | null; updatedAt?: string }>(
    `/v1/cloud/snapshot?resource=${encodeURIComponent(safeResource)}`,
    { method: 'GET' },
    token
  );

  const rev = typeof data.revision === 'number' ? data.revision : 0;
  const updated: AppForgeEntitlement = {
    ...loadEntitlement(),
    revisions: { ...loadEntitlement().revisions, [safeResource]: rev },
    lastSnapshotAt: new Date().toISOString(),
  };
  saveEntitlement(updated);
  return {
    revision: rev,
    snapshot: (data.snapshot ?? null) as T | null,
    updatedAt: data.updatedAt,
    entitlement: updated,
  };
}

export function evaluateAppForgeEntitlement(
  entitlement: AppForgeEntitlement,
  licenseEnabled: boolean
): {
  status: 'active' | 'trial' | 'expired' | 'unlicensed';
  daysLeft: number | null;
  cloudUnlocked: boolean;
  writesAllowed: boolean;
  label: string;
} {
  if (!licenseEnabled) {
    return {
      status: 'active',
      daysLeft: null,
      cloudUnlocked: true,
      writesAllowed: true,
      label: 'Contrôle AppForge V3 désactivé (mode libre)',
    };
  }

  if (entitlement.revokedAt && !entitlement.licenseToken) {
    const isExp =
      (entitlement.revokedReason || '').toLowerCase().includes('expir') ||
      (entitlement.revokedReason || '').toLowerCase().includes('termin');
    return {
      status: isExp ? 'expired' : 'unlicensed',
      daysLeft: isExp ? -1 : null,
      cloudUnlocked: false,
      writesAllowed: false,
      label: entitlement.revokedReason || (isExp ? 'Licence expirée' : 'Licence révoquée'),
    };
  }

  if (!entitlement.licenseToken || entitlement.kind === 'none') {
    return {
      status: 'unlicensed',
      daysLeft: null,
      cloudUnlocked: false,
      writesAllowed: true,
      label: 'Aucune licence / essai Cloudflare V3 actif',
    };
  }

  if (entitlement.expiresAt) {
    const msLeft = Date.parse(entitlement.expiresAt) - Date.now();
    const daysLeft = Math.ceil(msLeft / (1000 * 60 * 60 * 24));
    if (msLeft <= 0) {
      return {
        status: 'expired',
        daysLeft,
        cloudUnlocked: false,
        writesAllowed: false,
        label: entitlement.kind === 'trial' ? 'Essai 7 jours expiré' : 'Licence AppForge expirée',
      };
    }
    const modeLabel =
      entitlement.kind === 'trial'
        ? `Essai 7j (168 h) Cloudflare actif (${daysLeft} j restant${daysLeft > 1 ? 's' : ''})`
        : entitlement.ownerMaster
        ? 'Licence OWNER MASTER active'
        : `Licence ${entitlement.licenseMode || 'individual'} active (${daysLeft} j restant${daysLeft > 1 ? 's' : ''})`;
    return {
      status: entitlement.kind === 'trial' ? 'trial' : 'active',
      daysLeft,
      cloudUnlocked: true,
      writesAllowed: true,
      label: modeLabel,
    };
  }

  return {
    status: entitlement.kind === 'trial' ? 'trial' : 'active',
    daysLeft: null,
    cloudUnlocked: true,
    writesAllowed: true,
    label: entitlement.ownerMaster
      ? 'Licence OWNER MASTER à vie (Cloudflare V3)'
      : 'Licence AppForge V3 active (sans expiration)',
  };
}
