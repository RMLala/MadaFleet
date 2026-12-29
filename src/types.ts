export type UserRole = 'gerant' | 'agent';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  active: boolean;
  deviceId: string;
  createdAt: string;
  updatedAt: string;
}

export type VehicleCategory = '4x4' | 'SUV' | 'Berline' | 'Minibus' | 'Citadine' | 'Pick-up';
export type VehicleStatus = 'disponible' | 'loue' | 'maintenance' | 'archive';
export type TransmissionType = 'Manuelle' | 'Automatique';
export type FuelType = 'Diesel' | 'Essence' | 'Hybride';

export interface Vehicle {
  id: string;
  brand: string;
  model: string;
  year: number;
  plate: string;
  category: VehicleCategory;
  transmission?: TransmissionType;
  fuelType?: FuelType;
  seats?: number;
  color?: string;
  dailyRate: number;
  driverRate: number;
  depositAmount: number;
  mileage: number;
  nextServiceMileage?: number;
  insuranceExpiry: string;
  inspectionExpiry: string;
  status: VehicleStatus;
  photoUrl?: string;
  notes?: string;
  archived: boolean;
  createdBy: string;
  updatedBy: string;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export type ClientIdType = 'CIN' | 'Passeport';
export type ClientStatus = 'actif' | 'surveille' | 'archive';

export interface Client {
  id: string;
  fullName: string;
  phone: string;
  email?: string;
  address?: string;
  idType: ClientIdType;
  idNumber: string;
  licenseNumber?: string;
  licenseExpiry?: string;
  status: ClientStatus;
  notes?: string;
  archived: boolean;
  createdBy: string;
  updatedBy: string;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export type ReservationStatus = 'confirmee' | 'en_cours' | 'terminee' | 'annulee';
export type InvoiceStatus = 'aucune' | 'provisoire' | 'officielle';
export type ConflictStatus = 'aucun' | 'detecte' | 'resolu';
export type FuelLevel = 'Vide' | '1/4' | '1/2' | '3/4' | 'Plein';

export interface Reservation {
  id: string;
  code: string;
  vehicleId: string;
  clientId: string;
  startDate: string;
  endDate: string;
  withDriver: boolean;
  driverId?: string;
  driverName?: string;
  dailyRate: number;
  driverRate: number;
  depositExpected: number;
  subtotal?: number;
  taxRate?: number;
  taxAmount?: number;
  extensionDays?: number;
  extensionFee?: number;
  lateHours?: number;
  lateFee?: number;
  fuelFee?: number;
  damageFee?: number;
  discount?: number;
  totalAmount: number;
  status: ReservationStatus;
  checkoutKm?: number;
  checkoutFuel?: string;
  checkoutNotes?: string;
  checkoutDate?: string;
  checkinKm?: number;
  checkinFuel?: string;
  checkinNotes?: string;
  checkinDate?: string;
  contractSigned: boolean;
  clientSignature?: string;
  agentSignature?: string;
  invoiceSigned?: boolean;
  invoiceClientSignature?: string;
  invoiceAgentSignature?: string;
  contractTermsSnapshot?: string;
  invoiceNumber?: string;
  provisionalInvoiceNumber?: string;
  invoiceStatus: InvoiceStatus;
  invoiceIssuedAt?: string;
  conflictStatus: ConflictStatus;
  conflictNote?: string;
  deviceId: string;
  clientMutationId: string;
  archived: boolean;
  createdBy: string;
  updatedBy: string;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export type PaymentType =
  | 'acompte'
  | 'solde'
  | 'caution'
  | 'remboursement_caution'
  | 'remboursement'
  | 'frais';

export type PaymentMethod =
  | 'especes'
  | 'mvola'
  | 'orange_money'
  | 'airtel_money'
  | 'virement';

export interface Payment {
  id: string;
  reservationId: string;
  clientId?: string;
  type: PaymentType;
  method: PaymentMethod;
  amount: number;
  date: string;
  reference?: string;
  notes?: string;
  clientMutationId: string;
  createdBy: string;
  createdAt: string;
}

export type MaintenanceCategory = string;
export type MaintenanceStatus = 'planifiee' | 'en_cours' | 'terminee';

export interface MaintenanceRecord {
  id: string;
  vehicleId: string;
  title: string;
  category: MaintenanceCategory;
  provider?: string;
  startDate: string;
  endDate: string;
  cost: number;
  paid?: boolean;
  mileageAtService?: number;
  blockVehicle: boolean;
  status: MaintenanceStatus;
  notes?: string;
  createdBy: string;
  updatedBy: string;
  createdAt: string;
  updatedAt: string;
}

export type ExpenseCategory =
  | 'carburant'
  | 'entretien'
  | 'assurance'
  | 'salaire_chauffeur'
  | 'loyer'
  | 'marketing'
  | 'taxe'
  | 'autre';

export interface Expense {
  id: string;
  label: string;
  category: ExpenseCategory;
  amount: number;
  date: string;
  method: PaymentMethod;
  vehicleId?: string;
  paid?: boolean;
  notes?: string;
  createdBy: string;
  createdAt: string;
}

export type DriverStatus = 'actif' | 'inactif' | 'conge';

export interface Driver {
  id: string;
  fullName: string;
  phone: string;
  licenseNumber?: string;
  licenseExpiry?: string;
  dailyPrimeRate: number;
  status: DriverStatus;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface DriverPayment {
  id: string;
  driverId: string;
  amount: number;
  date: string;
  method: PaymentMethod;
  label: string;
  notes?: string;
  createdAt: string;
}

export type LicensePlan = 'none' | 'trial_7d' | 'monthly' | 'annual';
export type LicenseStatus = 'unlicensed' | 'trial' | 'active' | 'expired';

export interface AgencySettings {
  name: string;
  tagline?: string;
  address?: string;
  city?: string;
  phone?: string;
  email?: string;
  nif: string;
  stat: string;
  rcs?: string;
  currency: 'MGA';
  tvaEnabled: boolean;
  tvaRate: number;
  lateFeePerHour: number;
  fuelMissingFee: number;
  invoicePrefix: string;
  contractTerms: string;
  maintenanceCategories: string[];
  alertLeadDays?: number;
  notificationsEnabled?: boolean;
  autoLocalBackupEnabled?: boolean;
  v3LicenseEnabled: boolean;
  v3LicenseKey?: string;
  v3LicensePlan: LicensePlan;
  v3TrialStartedAt?: string;
  v3LicenseExpiresAt?: string;
  v3CloudSyncEnabled: boolean;
  updatedBy: string;
  updatedAt: string;
}

export interface AuditLog {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  message: string;
  deviceId: string;
  actorUid: string;
  createdAt: string;
}

export interface PendingMutation {
  id: string;
  collection:
    | 'vehicles'
    | 'clients'
    | 'reservations'
    | 'payments'
    | 'maintenance'
    | 'expenses'
    | 'agencies'
    | 'auditLogs';
  docId: string;
  op: 'set' | 'delete';
  payload?: Record<string, unknown>;
  createdAt: string;
  attempts: number;
  lastError?: string;
}

export type AppRoute =
  | 'dashboard'
  | 'vehicles'
  | 'clients'
  | 'drivers'
  | 'reservations'
  | 'payments'
  | 'documents'
  | 'maintenance'
  | 'finance'
  | 'planning'
  | 'settings'
  | 'guide';

export type WorkspaceMode = 'cloudflare' | 'local';

export const ASSET_IMAGES = {
  hero: '/src/assets/images/hero_madagascar_fleet_1798294856804.jpg',
  landCruiser: '/src/assets/images/veh_land_cruiser_1798294857302.jpg',
  hilux: '/src/assets/images/veh_hilux_4x4_1798294859328.jpg',
  sedan: '/src/assets/images/veh_corolla_sedan_1798294857070.jpg',
  minibus: '/src/assets/images/veh_hiace_minibus_1798294859149.jpg',
  compact: '/src/assets/images/veh_compact_city_1798294858123.jpg',
} as const;

export const DEFAULT_MAINTENANCE_CATEGORIES = [
  'Vidange & filtres',
  'Pneus',
  'Freins',
  'Mécanique',
  'Carrosserie',
  'Visite technique',
  'Assurance',
  'Autre',
];

export const APP_IDENTIFIERS = {
  androidPackageId: 'mg.rmlala.madafleet',
  appName: 'MadaFleet',
  version: '1.1.1',
} as const;
