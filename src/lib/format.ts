import { saveCsvFile } from './nativeFiles';
import type {
  AgencySettings,
  Client,
  LicenseStatus,
  Payment,
  PaymentMethod,
  PaymentType,
  Reservation,
  Vehicle,
} from '../types';

export function formatAr(amount: number | undefined | null): string {
  const n = Math.round(Number(amount || 0));
  return `${n.toLocaleString('fr-FR').replace(/\u202f|\u00a0/g, ' ')} Ar`;
}

export function formatNumber(n: number | undefined | null): string {
  return Math.round(Number(n || 0))
    .toLocaleString('fr-FR')
    .replace(/\u202f|\u00a0/g, ' ');
}

export function formatDateFR(dateStr?: string): string {
  if (!dateStr) return '—';
  const clean = dateStr.slice(0, 10);
  const parts = clean.split('-');
  if (parts.length !== 3) return dateStr;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function todayISO(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function addDaysISO(dateStr: string, days: number): string {
  const d = new Date(`${dateStr.slice(0, 10)}T12:00:00`);
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function daysUntil(dateStr?: string): number | null {
  if (!dateStr) return null;
  const target = new Date(`${dateStr.slice(0, 10)}T12:00:00`).getTime();
  const now = new Date(`${todayISO()}T12:00:00`).getTime();
  if (Number.isNaN(target)) return null;
  return Math.round((target - now) / (1000 * 60 * 60 * 24));
}

export function daysBetweenInclusive(startDate: string, endDate: string): number {
  const s = new Date(`${startDate.slice(0, 10)}T12:00:00`).getTime();
  const e = new Date(`${endDate.slice(0, 10)}T12:00:00`).getTime();
  if (Number.isNaN(s) || Number.isNaN(e) || e < s) return 1;
  return Math.max(1, Math.round((e - s) / (1000 * 60 * 60 * 24)) + 1);
}

export function datesOverlap(aStart: string, aEnd: string, bStart: string, bEnd: string): boolean {
  const s1 = aStart.slice(0, 10);
  const e1 = aEnd.slice(0, 10);
  const s2 = bStart.slice(0, 10);
  const e2 = bEnd.slice(0, 10);
  return s1 <= e2 && e1 >= s2;
}

export function generateId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 12)
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  return `${prefix}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

const DEVICE_ID_KEY = 'madafleet_device_id';

export function getDeviceId(): string {
  try {
    let id = localStorage.getItem(DEVICE_ID_KEY);
    if (!id) {
      const code = Math.random().toString(36).substring(2, 6).toUpperCase();
      id = `DEV-${code}`;
      localStorage.setItem(DEVICE_ID_KEY, id);
    }
    return id;
  } catch {
    return 'DEV-WEB1';
  }
}

export function getProvisionalInvoiceNumber(year: number, seq: number): string {
  const devShort = getDeviceId().replace('DEV-', '').slice(0, 4).toUpperCase();
  return `PROV-${devShort}-${year}-${String(seq).padStart(3, '0')}`;
}

export function getOfficialInvoiceNumber(prefix: string, year: number, seq: number): string {
  return `${prefix || 'FAC'}-${year}-${String(seq).padStart(4, '0')}`;
}

export function computeReservationPricing(r: {
  startDate: string;
  endDate: string;
  withDriver: boolean;
  dailyRate: number;
  driverRate: number;
  lateFee?: number;
  fuelFee?: number;
  damageFee?: number;
  discount?: number;
  taxRate?: number;
}) {
  const days = daysBetweenInclusive(r.startDate, r.endDate);
  const dailyTotal = r.dailyRate + (r.withDriver ? r.driverRate : 0);
  const subtotal = days * dailyTotal;
  const extras = (r.lateFee || 0) + (r.fuelFee || 0) + (r.damageFee || 0);
  const totalHT = Math.max(0, subtotal + extras - (r.discount || 0));
  const rate = r.taxRate && r.taxRate > 0 ? r.taxRate : 0;
  const taxAmount = Math.round((totalHT * rate) / 100);
  const totalAmount = totalHT + taxAmount;
  return { days, dailyTotal, subtotal, extras, totalHT, taxRate: rate, taxAmount, totalAmount };
}

export function computePaymentTotals(reservationId: string, payments: Payment[]) {
  const related = payments.filter((p) => p.reservationId === reservationId);
  const paidRental = related
    .filter((p) => p.type === 'acompte' || p.type === 'solde' || p.type === 'frais')
    .reduce((acc, p) => acc + p.amount, 0);
  const refundedRental = related
    .filter((p) => p.type === 'remboursement')
    .reduce((acc, p) => acc + p.amount, 0);
  const depositHeld = related
    .filter((p) => p.type === 'caution')
    .reduce((acc, p) => acc + p.amount, 0);
  const depositRefunded = related
    .filter((p) => p.type === 'remboursement_caution')
    .reduce((acc, p) => acc + p.amount, 0);
  return {
    paidNet: paidRental - refundedRental,
    depositHeld,
    depositRefunded,
    depositBalance: depositHeld - depositRefunded,
  };
}

export function findOverlappingReservations(
  reservations: Reservation[],
  vehicleId: string,
  startDate: string,
  endDate: string,
  excludeId?: string
): Reservation[] {
  return reservations.filter(
    (r) =>
      r.id !== excludeId &&
      !r.archived &&
      r.status !== 'annulee' &&
      r.status !== 'terminee' &&
      r.vehicleId === vehicleId &&
      datesOverlap(startDate, endDate, r.startDate, r.endDate)
  );
}

/**
 * Règles V3 Licence :
 * - Codes valides : commencent par RML-MF3- ou MF3-M- (mensuel) / MF3-A- (annuel)
 *   ex: RML-MF3-M2026-8841 ou RML-MF3-A2026-9902
 * - Essai 7 jours : valide 7 jours à partir de v3TrialStartedAt
 * - Lorsque la licence expire : la lecture locale/export PDF/CSV restent ouverts,
 *   tandis que Cloud Sync Cloudflare & nouvelles écritures sont restreints jusqu'au renouvellement.
 */
export function evaluateV3License(agency: AgencySettings): {
  status: LicenseStatus;
  daysLeft: number | null;
  cloudUnlocked: boolean;
  writesAllowed: boolean;
  label: string;
} {
  if (!agency.v3LicenseEnabled) {
    return {
      status: 'active',
      daysLeft: null,
      cloudUnlocked: true,
      writesAllowed: true,
      label: 'Licence libre (contrôle V3 désactivé)',
    };
  }

  const key = (agency.v3LicenseKey || '').trim().toUpperCase();
  if (key && isValidV3LicenseKey(key)) {
    const exp = agency.v3LicenseExpiresAt ? daysUntil(agency.v3LicenseExpiresAt) : null;
    if (exp !== null && exp < 0) {
      return {
        status: 'expired',
        daysLeft: exp,
        cloudUnlocked: false,
        writesAllowed: false,
        label: `Licence expirée depuis ${Math.abs(exp)} j`,
      };
    }
    return {
      status: 'active',
      daysLeft: exp,
      cloudUnlocked: true,
      writesAllowed: true,
      label: exp !== null ? `Licence active (${exp} j restants)` : 'Licence active',
    };
  }

  if (agency.v3LicensePlan === 'trial_7d' && agency.v3TrialStartedAt) {
    const expiresAt = agency.v3LicenseExpiresAt || addDaysISO(agency.v3TrialStartedAt, 7);
    const left = daysUntil(expiresAt) ?? 0;
    if (left < 0) {
      return {
        status: 'expired',
        daysLeft: left,
        cloudUnlocked: false,
        writesAllowed: false,
        label: `Essai 7 jours expiré depuis ${Math.abs(left)} j`,
      };
    }
    return {
      status: 'trial',
      daysLeft: left,
      cloudUnlocked: true,
      writesAllowed: true,
      label: `Essai 7 jours actif (${left} j restant${left > 1 ? 's' : ''})`,
    };
  }

  return {
    status: 'unlicensed',
    daysLeft: null,
    cloudUnlocked: false,
    writesAllowed: true, // local discovery allowed before activating V3 Cloud Sync
    label: 'Aucune licence V3 active',
  };
}

export function isValidV3LicenseKey(raw: string): boolean {
  const k = raw.trim().toUpperCase();
  return /^(RML-MF3-|MF3-)[A-Z0-9]{2,6}-[A-Z0-9]{4,8}$/.test(k);
}

export function inferLicenseDurationDays(raw: string): number {
  const k = raw.trim().toUpperCase();
  if (k.includes('-A')) return 365;
  if (k.includes('-T')) return 7;
  return 30;
}

export function buildShareMessage(params: {
  agency: AgencySettings;
  reservation: Reservation;
  vehicle: Vehicle;
  client: Client;
  allReservations: Reservation[];
  paidNet: number;
  kind: 'facture' | 'contrat' | 'recu';
}): { subject: string; body: string; whatsappUrl: string; gmailUrl: string; mailtoUrl: string } {
  const { agency, reservation, vehicle, client, allReservations, paidNet, kind } = params;
  const docRef =
    kind === 'facture'
      ? reservation.invoiceNumber || reservation.provisionalInvoiceNumber || reservation.code
      : reservation.code;
  const due = Math.max(0, reservation.totalAmount - paidNet);

  const clientHistory = allReservations.filter((r) => r.clientId === client.id && !r.archived);
  const previousCount = clientHistory.filter((r) => r.id !== reservation.id && r.status !== 'annulee').length;
  const totalHistoryAmount = clientHistory
    .filter((r) => r.status !== 'annulee')
    .reduce((acc, r) => acc + r.totalAmount, 0);

  const titleLabel =
    kind === 'facture' ? 'Facture' : kind === 'contrat' ? 'Contrat de location' : 'Reçu de paiement';

  const subject = `${titleLabel} ${docRef} — ${agency.name}`;
  const lines = [
    `Bonjour ${client.fullName},`,
    ``,
    `Veuillez trouver ci-dessous le récapitulatif de votre ${titleLabel.toLowerCase()} (${docRef}) auprès de ${agency.name} :`,
    `- Véhicule : ${vehicle.brand} ${vehicle.model} (${vehicle.plate})`,
    `- Période : du ${formatDateFR(reservation.startDate)} au ${formatDateFR(reservation.endDate)}`,
    `- Formule : ${reservation.withDriver ? `Avec chauffeur (${reservation.driverName || 'assigné'})` : 'Sans chauffeur'}`,
    `- Total TTC : ${formatAr(reservation.totalAmount)}${reservation.taxAmount ? ` (dont TVA ${reservation.taxRate ?? agency.tvaRate}% : ${formatAr(reservation.taxAmount)})` : ''}`,
    `- Montant déjà payé : ${formatAr(paidNet)}`,
    `- Reste à régler : ${formatAr(due)}`,
    ``,
    `Historique client (${client.fullName}) :`,
    `- Locations précédentes : ${previousCount}`,
    `- Total cumulé (incl. actuelle) : ${formatAr(totalHistoryAmount)}`,
    ``,
    `Règlement possible : Espèces, MVola, Orange Money, Airtel Money ou Virement.`,
    `${agency.name} — NIF : ${agency.nif} | STAT : ${agency.stat}`,
    `Tél : ${agency.phone || ''} | ${agency.email || ''}`,
  ];
  const body = lines.join('\n');

  const phoneClean = (client.phone || '').replace(/[^\d]/g, '');
  const whatsappUrl = `https://wa.me/${phoneClean}?text=${encodeURIComponent(body)}`;
  const gmailUrl = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(client.email || '')}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  const mailtoUrl = `mailto:${encodeURIComponent(client.email || '')}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

  return { subject, body, whatsappUrl, gmailUrl, mailtoUrl };
}

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  especes: 'Espèces',
  mvola: 'MVola',
  orange_money: 'Orange Money',
  airtel_money: 'Airtel Money',
  virement: 'Virement bancaire',
};

export const PAYMENT_TYPE_LABELS: Record<PaymentType, string> = {
  acompte: 'Acompte',
  solde: 'Solde location',
  caution: 'Caution encaissée',
  remboursement_caution: 'Restitution caution',
  remboursement: 'Remboursement client',
  frais: 'Frais supplémentaires',
};

export const RESERVATION_STATUS_LABELS: Record<Reservation['status'], string> = {
  confirmee: 'Confirmée',
  en_cours: 'En cours',
  terminee: 'Terminée',
  annulee: 'Annulée',
};

export const VEHICLE_STATUS_LABELS: Record<string, string> = {
  disponible: 'Disponible',
  loue: 'En location',
  maintenance: 'Maintenance',
  archive: 'Archivé',
};

export const FUEL_LEVELS = ['Vide', '1/4', '1/2', '3/4', 'Plein'] as const;

export function fuelLevelToIndex(level?: string): number {
  const idx = FUEL_LEVELS.indexOf((level || 'Plein') as (typeof FUEL_LEVELS)[number]);
  return idx >= 0 ? idx : 4;
}

export async function compressImageToDataUrl(file: File, maxWidth = 720, quality = 0.72): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxWidth / img.width);
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas non disponible'));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = () => reject(new Error("Impossible de charger l'image"));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error('Erreur de lecture du fichier'));
    reader.readAsDataURL(file);
  });
}

export function exportToCsv(
  filename: string,
  headers: string[],
  rows: (string | number)[][]
): Promise<{ ok: boolean; locationLabel?: string }> {
  const escape = (val: string | number) => {
    const str = String(val ?? '');
    if (str.includes(';') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csv = [headers.map(escape).join(';'), ...rows.map((r) => r.map(escape).join(';'))].join('\n');
  return saveCsvFile(filename, '\uFEFF' + csv);
}
