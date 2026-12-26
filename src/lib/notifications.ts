import type { Driver, Vehicle } from '../types';
import { daysUntil, formatDateFR, todayISO } from './format';

const NOTIF_DEDUPE_KEY = 'madafleet_sent_expiry_notifs_v1';

export interface ExpiryAlert {
  id: string;
  level: 'high' | 'medium';
  kind: 'assurance' | 'visite' | 'vidange' | 'permis_chauffeur';
  title: string;
  body: string;
}

export function computeExpiryAlerts(
  vehicles: Vehicle[],
  drivers: Driver[],
  leadDays = 30
): ExpiryAlert[] {
  const alerts: ExpiryAlert[] = [];

  for (const v of vehicles.filter((x) => !x.archived)) {
    const ins = daysUntil(v.insuranceExpiry);
    if (ins !== null && ins <= leadDays) {
      alerts.push({
        id: `ins_${v.id}_${ins <= 0 ? 'exp' : ins <= 7 ? '7d' : 'lead'}`,
        level: ins <= 7 ? 'high' : 'medium',
        kind: 'assurance',
        title: `Assurance · ${v.plate}`,
        body:
          ins < 0
            ? `${v.brand} ${v.model} : expirée depuis ${Math.abs(ins)} j (${formatDateFR(v.insuranceExpiry)}).`
            : `${v.brand} ${v.model} : expire dans ${ins} j (${formatDateFR(v.insuranceExpiry)}).`,
      });
    }

    const insp = daysUntil(v.inspectionExpiry);
    if (insp !== null && insp <= leadDays) {
      alerts.push({
        id: `insp_${v.id}_${insp <= 0 ? 'exp' : insp <= 7 ? '7d' : 'lead'}`,
        level: insp <= 7 ? 'high' : 'medium',
        kind: 'visite',
        title: `Visite technique · ${v.plate}`,
        body:
          insp < 0
            ? `${v.brand} ${v.model} : expirée depuis ${Math.abs(insp)} j (${formatDateFR(v.inspectionExpiry)}).`
            : `${v.brand} ${v.model} : expire dans ${insp} j (${formatDateFR(v.inspectionExpiry)}).`,
      });
    }

    if (v.nextServiceMileage && v.nextServiceMileage - v.mileage <= 2000) {
      alerts.push({
        id: `svc_${v.id}`,
        level: v.mileage >= v.nextServiceMileage ? 'high' : 'medium',
        kind: 'vidange',
        title: `Vidange proche · ${v.plate}`,
        body: `${v.mileage.toLocaleString('fr-FR')} km / seuil ${v.nextServiceMileage.toLocaleString('fr-FR')} km.`,
      });
    }
  }

  for (const d of drivers.filter((x) => x.status === 'actif')) {
    if (!d.licenseExpiry) continue;
    const lic = daysUntil(d.licenseExpiry);
    if (lic !== null && lic <= leadDays) {
      alerts.push({
        id: `drv_lic_${d.id}`,
        level: lic <= 7 ? 'high' : 'medium',
        kind: 'permis_chauffeur',
        title: `Permis chauffeur · ${d.fullName}`,
        body:
          lic < 0
            ? `Permis expiré depuis ${Math.abs(lic)} j (${formatDateFR(d.licenseExpiry)}).`
            : `Permis expire dans ${lic} j (${formatDateFR(d.licenseExpiry)}).`,
      });
    }
  }

  return alerts;
}

export function getNotificationPermission(): NotificationPermission | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  return Notification.permission;
}

export async function requestNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export async function dispatchBrowserNotification(title: string, body: string, tag: string): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission !== 'granted') return false;
  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, {
          body,
          tag,
          icon: '/pwa-192x192.png',
          badge: '/pwa-192x192.png',
          lang: 'fr',
        });
        return true;
      }
    }
    new Notification(title, { body, tag, icon: '/pwa-192x192.png', lang: 'fr' });
    return true;
  } catch {
    return false;
  }
}

export async function dispatchDailyExpiryNotifications(
  alerts: ExpiryAlert[],
  enabled: boolean
): Promise<number> {
  if (!enabled || alerts.length === 0) return 0;
  if (getNotificationPermission() !== 'granted') return 0;

  const today = todayISO();
  let sentMap: Record<string, string> = {};
  try {
    sentMap = JSON.parse(localStorage.getItem(NOTIF_DEDUPE_KEY) || '{}') as Record<string, string>;
  } catch {
    sentMap = {};
  }

  let sent = 0;
  for (const alert of alerts.slice(0, 4)) {
    if (sentMap[alert.id] === today) continue;
    const ok = await dispatchBrowserNotification(alert.title, alert.body, alert.id);
    if (ok) {
      sentMap[alert.id] = today;
      sent += 1;
    }
  }

  try {
    localStorage.setItem(NOTIF_DEDUPE_KEY, JSON.stringify(sentMap));
  } catch {
    // ignore storage errors
  }
  return sent;
}
