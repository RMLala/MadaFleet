import type { AgencySettings, Client, Payment, Reservation, Vehicle } from '../types';
import {
  PAYMENT_METHOD_LABELS,
  PAYMENT_TYPE_LABELS,
  computePaymentTotals,
  computeReservationPricing,
  daysBetweenInclusive,
  formatAr,
  formatDateFR,
} from './format';

function esc(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildHeaderHtml(agency: AgencySettings, title: string, docNumber: string): string {
  const legal = `NIF : ${esc(agency.nif || '—')}  |  STAT : ${esc(agency.stat || '—')}${
    agency.rcs ? `  |  ${esc(agency.rcs)}` : ''
  }`;
  return `
    <div style="background:#0D6E5E;color:#fff;padding:18px 22px;display:flex;flex-wrap:wrap;justify-content:space-between;align-items:flex-start;gap:12px;">
      <div>
        <div style="font-size:20px;font-weight:700;letter-spacing:-0.01em;">${esc(agency.name || 'MadaFleet Location')}</div>
        <div style="font-size:12px;opacity:0.92;margin-top:2px;">${esc(agency.tagline || 'Location de véhicules — Madagascar')}</div>
        <div style="font-size:11px;opacity:0.85;margin-top:4px;font-family:monospace;">${legal}</div>
      </div>
      <div style="text-align:right;margin-left:auto;">
        <div style="font-size:15px;font-weight:700;letter-spacing:0.03em;">${esc(title)}</div>
        <div style="font-size:13px;font-family:monospace;margin-top:3px;opacity:0.95;">${esc(docNumber)}</div>
      </div>
    </div>
  `;
}

function buildFooterHtml(agency: AgencySettings, note: string): string {
  return `
    <div style="border-top:1px solid #E2E8F0;padding:12px 22px 16px;text-align:center;font-size:10.5px;color:#64748B;line-height:1.5;">
      <div>${esc(agency.name)} — ${esc(agency.address || '')}${agency.city ? `, ${esc(agency.city)}` : ''} — Tél : ${esc(agency.phone || '')}${agency.email ? ` — ${esc(agency.email)}` : ''}</div>
      <div style="margin-top:2px;">${esc(note)}</div>
    </div>
  `;
}

export function buildInvoiceHtml(params: {
  agency: AgencySettings;
  reservation: Reservation;
  vehicle: Vehicle;
  client: Client;
  payments: Payment[];
}): string {
  const { agency, reservation, vehicle, client, payments } = params;
  const isOfficial = reservation.invoiceStatus === 'officielle' && !!reservation.invoiceNumber;
  const docNumber = isOfficial
    ? reservation.invoiceNumber!
    : reservation.provisionalInvoiceNumber || `BROUILLON-${reservation.code}`;

  const days = daysBetweenInclusive(reservation.startDate, reservation.endDate);
  const taxRate =
    reservation.taxRate !== undefined ? reservation.taxRate : agency.tvaEnabled ? agency.tvaRate : 0;
  const pricing = computeReservationPricing({
    startDate: reservation.startDate,
    endDate: reservation.endDate,
    withDriver: reservation.withDriver,
    dailyRate: reservation.dailyRate,
    driverRate: reservation.driverRate,
    lateFee: reservation.lateFee,
    fuelFee: reservation.fuelFee,
    damageFee: reservation.damageFee,
    discount: reservation.discount,
    taxRate,
  });

  const rows: [string, string, string, string][] = [
    [
      `Location ${vehicle.brand} ${vehicle.model} (${vehicle.plate})`,
      `${days} j`,
      formatAr(reservation.dailyRate),
      formatAr(days * reservation.dailyRate),
    ],
  ];
  if (reservation.withDriver) {
    rows.push([
      `Prestation chauffeur${reservation.driverName ? ` (${reservation.driverName})` : ''}`,
      `${days} j`,
      formatAr(reservation.driverRate),
      formatAr(days * reservation.driverRate),
    ]);
  }
  if ((reservation.lateFee || 0) > 0) {
    rows.push([
      `Frais de retard (${reservation.lateHours || 1} h)`,
      `${reservation.lateHours || 1} h`,
      formatAr(agency.lateFeePerHour),
      formatAr(reservation.lateFee),
    ]);
  }
  if ((reservation.fuelFee || 0) > 0) {
    rows.push(['Complément carburant manquant', '1', formatAr(reservation.fuelFee), formatAr(reservation.fuelFee)]);
  }
  if ((reservation.damageFee || 0) > 0) {
    rows.push(['Frais de remise en état / dégâts', '1', formatAr(reservation.damageFee), formatAr(reservation.damageFee)]);
  }
  if ((reservation.discount || 0) > 0) {
    rows.push(['Remise commerciale', '1', `-${formatAr(reservation.discount)}`, `-${formatAr(reservation.discount)}`]);
  }

  const payTotals = computePaymentTotals(reservation.id, payments);
  const totalTTC = reservation.totalAmount || pricing.totalAmount;
  const taxAmt = reservation.taxAmount !== undefined ? reservation.taxAmount : pricing.taxAmount;
  const totalHT = Math.max(0, totalTTC - taxAmt);
  const balanceDue = Math.max(0, totalTTC - payTotals.paidNet);

  const relatedPayments = payments.filter((p) => p.reservationId === reservation.id);
  const invAgentSig = reservation.invoiceAgentSignature || reservation.agentSignature;
  const invClientSig = reservation.invoiceClientSignature || reservation.clientSignature;

  return `
    <div style="background:#fff;color:#0F172A;font-family:'DM Sans',system-ui,sans-serif;max-width:794px;margin:0 auto;border:1px solid #E2E8F0;border-radius:10px;overflow:hidden;box-shadow:0 2px 10px rgba(15,23,42,0.06);">
      ${buildHeaderHtml(agency, isOfficial ? 'FACTURE' : 'FACTURE PROVISOIRE', docNumber)}
      <div style="padding:20px 22px;display:flex;flex-direction:column;gap:16px;">
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:16px;">
          <div>
            <div style="font-size:10.5px;font-weight:700;color:#64748B;text-transform:uppercase;letter-spacing:0.05em;">Client</div>
            <div style="font-size:14px;font-weight:700;margin-top:4px;">${esc(client.fullName)}</div>
            <div style="font-size:12px;color:#334155;margin-top:3px;">${esc(client.idType)} : ${esc(client.idNumber)}</div>
            <div style="font-size:12px;color:#334155;">Tél : ${esc(client.phone)}</div>
            <div style="font-size:12px;color:#475569;">${esc(client.address || 'Antananarivo, Madagascar')}</div>
          </div>
          <div>
            <div style="font-size:10.5px;font-weight:700;color:#64748B;text-transform:uppercase;letter-spacing:0.05em;">Détails location</div>
            <div style="font-size:13px;font-weight:700;margin-top:4px;">Réservation : ${esc(reservation.code)}</div>
            <div style="font-size:12px;color:#334155;margin-top:3px;">Date facture : ${esc(formatDateFR(reservation.invoiceIssuedAt || new Date().toISOString()))}</div>
            <div style="font-size:12px;color:#334155;">Période : ${esc(formatDateFR(reservation.startDate))} au ${esc(formatDateFR(reservation.endDate))}</div>
            <div style="font-size:12px;color:#334155;">Véhicule : ${esc(vehicle.brand)} ${esc(vehicle.model)} (${esc(vehicle.plate)})</div>
          </div>
        </div>

        ${
          !isOfficial
            ? `<div style="background:#FEF3C7;border:1px solid #FCD34D;color:#92400E;font-size:11.5px;font-weight:600;padding:9px 12px;border-radius:6px;">
                 Numéro provisoire émis hors ligne — converti en numéro officiel FAC dès synchronisation cloud.
               </div>`
            : ''
        }

        <div style="overflow-x:auto;">
          <table style="width:100%;border-collapse:collapse;font-size:12.5px;">
            <thead>
              <tr style="background:#F1F5F9;color:#334155;text-align:left;">
                <th style="padding:8px 10px;font-weight:700;">Désignation</th>
                <th style="padding:8px 10px;text-align:right;font-weight:700;">Qté</th>
                <th style="padding:8px 10px;text-align:right;font-weight:700;">P.U. HT</th>
                <th style="padding:8px 10px;text-align:right;font-weight:700;">Total HT</th>
              </tr>
            </thead>
            <tbody>
              ${rows
                .map(
                  (r) => `
                  <tr style="border-bottom:1px solid #F1F5F9;">
                    <td style="padding:8px 10px;">${esc(r[0])}</td>
                    <td style="padding:8px 10px;text-align:right;white-space:nowrap;">${esc(r[1])}</td>
                    <td style="padding:8px 10px;text-align:right;font-family:monospace;white-space:nowrap;">${esc(r[2])}</td>
                    <td style="padding:8px 10px;text-align:right;font-family:monospace;font-weight:700;white-space:nowrap;">${esc(r[3])}</td>
                  </tr>
                `
                )
                .join('')}
            </tbody>
          </table>
        </div>

        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:16px;align-items:start;">
          <div style="padding:12px 14px;border:1px solid #E2E8F0;border-radius:8px;font-size:12px;color:#475569;line-height:1.6;">
            <div style="font-weight:700;color:#334155;margin-bottom:4px;">SITUATION CAUTION</div>
            <div>Caution prévue : <strong style="color:#0F172A;">${esc(formatAr(reservation.depositExpected))}</strong></div>
            <div>Encaissée : <strong style="color:#0F172A;">${esc(formatAr(payTotals.depositHeld))}</strong></div>
            <div>Restituée : <strong style="color:#0F172A;">${esc(formatAr(payTotals.depositRefunded))}</strong></div>
            ${taxRate === 0 ? `<div style="font-size:11px;color:#64748B;margin-top:4px;">TVA non applicable / exonérée.</div>` : ''}
          </div>

          <div style="background:#F8FAFC;border:1px solid #E2E8F0;border-radius:8px;padding:12px 14px;font-size:12.5px;display:flex;flex-direction:column;gap:6px;">
            <div style="display:flex;justify-content:space-between;color:#475569;">
              <span>Total HT</span>
              <span style="font-family:monospace;color:#0F172A;">${esc(formatAr(totalHT))}</span>
            </div>
            ${
              taxRate > 0
                ? `<div style="display:flex;justify-content:space-between;color:#475569;">
                     <span>TVA (${esc(taxRate)} %)</span>
                     <span style="font-family:monospace;color:#0F172A;">${esc(formatAr(taxAmt))}</span>
                   </div>`
                : ''
            }
            <div style="display:flex;justify-content:space-between;font-weight:700;">
              <span>Total TTC (Ar)</span>
              <span style="font-family:monospace;">${esc(formatAr(totalTTC))}</span>
            </div>
            <div style="display:flex;justify-content:space-between;color:#475569;">
              <span>Déjà encaissé</span>
              <span style="font-family:monospace;color:#0F172A;">${esc(formatAr(payTotals.paidNet))}</span>
            </div>
            <div style="border-top:1px solid #CBD5E1;padding-top:6px;display:flex;justify-content:space-between;font-weight:700;font-size:14px;color:#0D6E5E;">
              <span>Reste à payer</span>
              <span style="font-family:monospace;">${esc(formatAr(balanceDue))}</span>
            </div>
          </div>
        </div>

        ${
          relatedPayments.length > 0
            ? `<div>
                 <div style="font-size:12px;font-weight:700;margin-bottom:6px;">Historique des règlements</div>
                 <div style="border:1px solid #E2E8F0;border-radius:8px;overflow:hidden;">
                   ${relatedPayments
                     .slice(0, 6)
                     .map(
                       (p) => `
                       <div style="display:flex;justify-content:space-between;gap:8px;padding:7px 12px;border-bottom:1px solid #F1F5F9;font-size:11.5px;">
                         <span>${esc(formatDateFR(p.date))} — ${esc(PAYMENT_TYPE_LABELS[p.type])} (${esc(PAYMENT_METHOD_LABELS[p.method])}${p.reference ? ` · Réf: ${esc(p.reference)}` : ''})</span>
                         <strong style="font-family:monospace;white-space:nowrap;">${esc(formatAr(p.amount))}</strong>
                       </div>
                     `
                     )
                     .join('')}
                 </div>
               </div>`
            : ''
        }

        <div>
          <div style="font-size:11.5px;font-weight:700;color:#0D6E5E;margin-bottom:6px;">VISA &amp; SIGNATURES FACTURE</div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px;">
            <div style="border:1px solid #CBD5E1;border-radius:8px;padding:10px 12px;min-height:92px;display:flex;flex-direction:column;justify-content:space-between;">
              <div style="font-size:10.5px;color:#64748B;">Cachet / Signature agence</div>
              ${invAgentSig && invAgentSig.startsWith('data:image') ? `<img src="${invAgentSig}" alt="Signature agence" style="max-height:54px;object-fit:contain;margin:4px 0;" />` : '<div style="height:40px;"></div>'}
              <div style="font-size:10px;color:#64748B;">Date : ${esc(formatDateFR(new Date().toISOString()))}</div>
            </div>
            <div style="border:1px solid #CBD5E1;border-radius:8px;padding:10px 12px;min-height:92px;display:flex;flex-direction:column;justify-content:space-between;">
              <div style="font-size:10.5px;color:#64748B;">Signature client (pour accord)</div>
              ${invClientSig && invClientSig.startsWith('data:image') ? `<img src="${invClientSig}" alt="Signature client" style="max-height:54px;object-fit:contain;margin:4px 0;" />` : '<div style="height:40px;"></div>'}
              <div style="font-size:10px;color:#64748B;">${reservation.invoiceSigned ? 'Facture signée électroniquement' : 'Emplacement pour signature manuelle'}</div>
            </div>
          </div>
        </div>
      </div>
      ${buildFooterHtml(
        agency,
        isOfficial
          ? 'Document fiscal officiel généré par MadaFleet · Merci pour votre confiance.'
          : 'Document provisoire généré hors ligne — valeur de reçu en attente de numérotation définitive.'
      )}
    </div>
  `;
}

export function buildContractHtml(params: {
  agency: AgencySettings;
  reservation: Reservation;
  vehicle: Vehicle;
  client: Client;
}): string {
  const { agency, reservation, vehicle, client } = params;
  const days = daysBetweenInclusive(reservation.startDate, reservation.endDate);
  const termsText = reservation.contractTermsSnapshot || agency.contractTerms || '';
  const hasReturnInfo = reservation.checkinKm !== undefined || Boolean(reservation.checkinFuel);

  return `
    <div style="background:#fff;color:#0F172A;font-family:'DM Sans',system-ui,sans-serif;max-width:794px;margin:0 auto;border:1px solid #E2E8F0;border-radius:10px;overflow:hidden;box-shadow:0 2px 10px rgba(15,23,42,0.06);">
      ${buildHeaderHtml(agency, 'CONTRAT DE LOCATION', reservation.code)}
      <div style="padding:20px 22px;display:flex;flex-direction:column;gap:16px;">
        <div>
          <div style="font-size:12px;font-weight:700;color:#0D6E5E;margin-bottom:8px;">1. PARTIES CONTRACTANTES</div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:12px;">
            <div style="background:#F8FAFC;border:1px solid #E2E8F0;border-radius:8px;padding:12px;">
              <div style="font-size:10px;font-weight:700;color:#64748B;">LE LOUEUR</div>
              <div style="font-size:13.5px;font-weight:700;margin-top:4px;">${esc(agency.name)}</div>
              <div style="font-size:11.5px;color:#334155;margin-top:4px;">NIF : ${esc(agency.nif)} | STAT : ${esc(agency.stat)}</div>
              <div style="font-size:11.5px;color:#334155;">${esc(agency.address || '')}</div>
              <div style="font-size:11.5px;color:#334155;">Tél : ${esc(agency.phone || '')}</div>
            </div>
            <div style="background:#F8FAFC;border:1px solid #E2E8F0;border-radius:8px;padding:12px;">
              <div style="font-size:10px;font-weight:700;color:#64748B;">LE LOCATAIRE</div>
              <div style="font-size:13.5px;font-weight:700;margin-top:4px;">${esc(client.fullName)}</div>
              <div style="font-size:11.5px;color:#334155;margin-top:4px;">${esc(client.idType)} : ${esc(client.idNumber)}</div>
              <div style="font-size:11.5px;color:#334155;">Permis : ${esc(client.licenseNumber || 'N/A')}</div>
              <div style="font-size:11.5px;color:#334155;">Tél : ${esc(client.phone)}</div>
            </div>
          </div>
        </div>

        <div>
          <div style="font-size:12px;font-weight:700;color:#0D6E5E;margin-bottom:8px;">2. VÉHICULE &amp; CONDITIONS PARTICULIÈRES</div>
          <div style="border:1px solid #E2E8F0;border-radius:8px;padding:12px 14px;display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:8px 16px;font-size:12px;">
            <div><strong>${esc(vehicle.brand)} ${esc(vehicle.model)} (${esc(vehicle.year)})</strong></div>
            <div>Immatriculation : <strong>${esc(vehicle.plate)}</strong></div>
            <div>Départ : ${esc(formatDateFR(reservation.startDate))}</div>
            <div>Retour prévu : ${esc(formatDateFR(reservation.endDate))} (${days} jours)</div>
            <div>Formule : ${esc(reservation.withDriver ? `Avec chauffeur (${reservation.driverName || 'à désigner'})` : 'Sans chauffeur')}</div>
            <div>Départ : ${esc(reservation.checkoutKm ?? vehicle.mileage)} km · Carburant : ${esc(reservation.checkoutFuel || 'Plein')}</div>
            ${
              hasReturnInfo
                ? `<div>Retour : ${esc(reservation.checkinKm ?? '—')} km · Carburant : ${esc(reservation.checkinFuel || '—')}</div>`
                : ''
            }
            ${
              reservation.checkoutNotes
                ? `<div style="grid-column:1 / -1;color:#475569;">État départ : ${esc(reservation.checkoutNotes)}</div>`
                : ''
            }
            ${
              reservation.checkinNotes
                ? `<div style="grid-column:1 / -1;color:#475569;">Observations retour : ${esc(reservation.checkinNotes)}</div>`
                : ''
            }
            <div><strong>Total TTC : ${esc(formatAr(reservation.totalAmount))}${reservation.taxRate ? ` (TVA ${reservation.taxRate}%)` : ''}</strong></div>
            <div><strong>Caution exigée : ${esc(formatAr(reservation.depositExpected))}</strong></div>
          </div>
        </div>

        <div>
          <div style="font-size:12px;font-weight:700;color:#0D6E5E;margin-bottom:8px;">3. CONDITIONS GÉNÉRALES DE LOCATION</div>
          <div style="border:1px solid #E2E8F0;border-radius:8px;padding:12px 14px;font-size:11px;color:#334155;line-height:1.55;white-space:pre-line;">${esc(termsText)}</div>
        </div>

        <div>
          <div style="font-size:12px;font-weight:700;color:#0D6E5E;margin-bottom:8px;">4. SIGNATURES (PRÉCÉDÉES DE « LU ET APPROUVÉ »)</div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px;">
            <div style="border:1px solid #CBD5E1;border-radius:8px;padding:10px 12px;min-height:102px;display:flex;flex-direction:column;justify-content:space-between;">
              <div style="font-size:10.5px;color:#64748B;">Signature de l’agence</div>
              ${reservation.agentSignature && reservation.agentSignature.startsWith('data:image') ? `<img src="${reservation.agentSignature}" alt="Signature agence" style="max-height:58px;object-fit:contain;margin:4px 0;" />` : '<div style="height:44px;"></div>'}
              <div style="font-size:10px;color:#475569;">Date : ${esc(formatDateFR(new Date().toISOString()))}</div>
            </div>
            <div style="border:1px solid #CBD5E1;border-radius:8px;padding:10px 12px;min-height:102px;display:flex;flex-direction:column;justify-content:space-between;">
              <div style="font-size:10.5px;color:#64748B;">Signature du locataire</div>
              ${reservation.clientSignature && reservation.clientSignature.startsWith('data:image') ? `<img src="${reservation.clientSignature}" alt="Signature client" style="max-height:58px;object-fit:contain;margin:4px 0;" />` : '<div style="height:44px;"></div>'}
              <div style="font-size:10px;color:#475569;">${reservation.contractSigned ? 'Signé électroniquement' : 'Emplacement signature manuelle'}</div>
            </div>
          </div>
        </div>
      </div>
      ${buildFooterHtml(agency, 'Contrat établi en deux exemplaires · Conservation numérique hors ligne MadaFleet.')}
    </div>
  `;
}

export function buildReceiptHtml(params: {
  agency: AgencySettings;
  payment: Payment;
  reservation?: Reservation;
  client?: Client;
}): string {
  const { agency, payment, reservation, client } = params;
  return `
    <div style="background:#fff;color:#0F172A;font-family:'DM Sans',system-ui,sans-serif;max-width:560px;margin:0 auto;border:1px solid #E2E8F0;border-radius:10px;overflow:hidden;box-shadow:0 2px 10px rgba(15,23,42,0.06);">
      ${buildHeaderHtml(agency, 'REÇU DE PAIEMENT', payment.reference || payment.id.slice(-8).toUpperCase())}
      <div style="padding:20px 22px;display:flex;flex-direction:column;gap:12px;font-size:13px;">
        <div style="display:flex;justify-content:space-between;color:#475569;">
          <span>Date : <strong style="color:#0F172A;">${esc(formatDateFR(payment.date))}</strong></span>
          <span>Dossier : <strong style="font-family:monospace;color:#0F172A;">${esc(reservation?.code || payment.reservationId)}</strong></span>
        </div>
        <div style="border-top:1px solid #F1F5F9;padding-top:10px;display:flex;flex-direction:column;gap:6px;">
          <div>Client : <strong>${esc(client?.fullName || 'Client')}</strong></div>
          <div>Nature : ${esc(PAYMENT_TYPE_LABELS[payment.type])}</div>
          <div>Mode de règlement : ${esc(PAYMENT_METHOD_LABELS[payment.method])}</div>
        </div>
        <div style="background:#F1F5F9;border-radius:8px;padding:14px 16px;display:flex;justify-content:space-between;align-items:center;margin-top:4px;">
          <span style="font-weight:700;color:#0D6E5E;">Montant reçu</span>
          <span style="font-size:18px;font-weight:700;font-family:monospace;color:#0D6E5E;">${esc(formatAr(payment.amount))}</span>
        </div>
        ${
          payment.notes
            ? `<div style="font-size:12px;color:#475569;">Notes : ${esc(payment.notes)}</div>`
            : ''
        }
      </div>
      ${buildFooterHtml(agency, 'Reçu généré hors ligne par MadaFleet.')}
    </div>
  `;
}
