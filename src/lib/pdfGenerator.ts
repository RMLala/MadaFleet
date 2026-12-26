import jsPDF from 'jspdf';
import type { AgencySettings, Client, Payment, Reservation, Vehicle } from '../types';
import {
  PAYMENT_METHOD_LABELS,
  PAYMENT_TYPE_LABELS,
  computePaymentTotals,
  daysBetweenInclusive,
  formatAr,
  formatDateFR,
} from './format';

function addHeader(doc: jsPDF, agency: AgencySettings, title: string, docNumber: string) {
  doc.setFillColor(13, 110, 94);
  doc.rect(0, 0, 210, 28, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.text(agency.name || 'MadaFleet Location', 14, 13);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(agency.tagline || 'Location de véhicules — Madagascar', 14, 19);
  const legal = `NIF : ${agency.nif || '—'}  |  STAT : ${agency.stat || '—'}${agency.rcs ? `  |  ${agency.rcs}` : ''}`;
  doc.text(legal, 14, 24);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text(title, 196, 13, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(docNumber, 196, 20, { align: 'right' });

  doc.setTextColor(15, 23, 42);
}

function addFooter(doc: jsPDF, agency: AgencySettings, note?: string) {
  const y = 284;
  doc.setDrawColor(226, 232, 240);
  doc.line(14, y - 6, 196, y - 6);
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  const line1 = `${agency.name} — ${agency.address || ''}, ${agency.city || ''} — Tél : ${agency.phone || ''} — ${agency.email || ''}`;
  doc.text(line1, 105, y - 1, { align: 'center' });
  if (note) {
    doc.text(note, 105, y + 3.5, { align: 'center' });
  }
}

export function generateInvoicePdf(params: {
  agency: AgencySettings;
  reservation: Reservation;
  vehicle: Vehicle;
  client: Client;
  payments: Payment[];
}) {
  const { agency, reservation, vehicle, client, payments } = params;
  const doc = new jsPDF({ orientation: 'p', unit: 'mm', format: 'a4' });
  const isOfficial = reservation.invoiceStatus === 'officielle' && !!reservation.invoiceNumber;
  const docNumber = isOfficial
    ? reservation.invoiceNumber!
    : reservation.provisionalInvoiceNumber || `BROUILLON-${reservation.code}`;

  addHeader(doc, agency, isOfficial ? 'FACTURE' : 'FACTURE PROVISOIRE', docNumber);

  // Meta info band
  let y = 38;
  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(100, 116, 139);
  doc.text('CLIENT', 14, y);
  doc.text('DÉTAILS LOCATION', 114, y);

  y += 5;
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text(client.fullName, 14, y);
  doc.text(`Réservation : ${reservation.code}`, 114, y);

  y += 5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(`${client.idType} : ${client.idNumber}`, 14, y);
  doc.text(`Date facture : ${formatDateFR(reservation.invoiceIssuedAt || new Date().toISOString())}`, 114, y);

  y += 4.5;
  doc.text(`Tél : ${client.phone}`, 14, y);
  doc.text(`Période : ${formatDateFR(reservation.startDate)} au ${formatDateFR(reservation.endDate)}`, 114, y);

  y += 4.5;
  doc.text(client.address || 'Antananarivo, Madagascar', 14, y);
  doc.text(
    `Véhicule : ${vehicle.brand} ${vehicle.model} (${vehicle.plate})`,
    114,
    y
  );

  // Provisional notice if offline
  y += 8;
  if (!isOfficial) {
    doc.setFillColor(254, 243, 199);
    doc.rect(14, y, 182, 9, 'F');
    doc.setFontSize(8.2);
    doc.setTextColor(146, 64, 14);
    doc.setFont('helvetica', 'bold');
    doc.text(
      'Numéro provisoire émis hors ligne — sera converti en numéro fiscal officiel FAC dès synchronisation cloud.',
      18,
      y + 5.8
    );
    y += 14;
    doc.setTextColor(15, 23, 42);
  }

  // Table header
  doc.setFillColor(241, 245, 249);
  doc.rect(14, y, 182, 8, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(51, 65, 85);
  doc.text('Désignation', 17, y + 5.3);
  doc.text('Qté', 124, y + 5.3, { align: 'right' });
  doc.text('P.U. (Ar)', 156, y + 5.3, { align: 'right' });
  doc.text('Total (Ar)', 193, y + 5.3, { align: 'right' });
  y += 12;

  const days = daysBetweenInclusive(reservation.startDate, reservation.endDate);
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

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(15, 23, 42);
  for (const row of rows) {
    doc.text(row[0], 17, y);
    doc.text(row[1], 124, y, { align: 'right' });
    doc.text(row[2], 156, y, { align: 'right' });
    doc.setFont('helvetica', 'bold');
    doc.text(row[3], 193, y, { align: 'right' });
    doc.setFont('helvetica', 'normal');
    doc.setDrawColor(241, 245, 249);
    doc.line(14, y + 3, 196, y + 3);
    y += 8.5;
  }

  // Totals
  const payTotals = computePaymentTotals(reservation.id, payments);
  const balanceDue = Math.max(0, reservation.totalAmount - payTotals.paidNet);

  y += 4;
  doc.setFillColor(248, 250, 252);
  doc.rect(112, y, 84, 28, 'F');
  doc.setDrawColor(226, 232, 240);
  doc.rect(112, y, 84, 28, 'S');

  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text('Total TTC (Ar)', 117, y + 7);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(formatAr(reservation.totalAmount), 192, y + 7, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(71, 85, 105);
  doc.text('Déjà payé', 117, y + 14.5);
  doc.text(formatAr(payTotals.paidNet), 192, y + 14.5, { align: 'right' });

  doc.setDrawColor(203, 213, 225);
  doc.line(117, y + 18, 192, y + 18);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(13, 110, 94);
  doc.text('Reste à payer', 117, y + 24);
  doc.text(formatAr(balanceDue), 192, y + 24, { align: 'right' });

  // Deposit info left box
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.setFont('helvetica', 'bold');
  doc.text('SITUATION CAUTION', 14, y + 6);
  doc.setFont('helvetica', 'normal');
  doc.text(`Caution prévue : ${formatAr(reservation.depositExpected)}`, 14, y + 12);
  doc.text(`Encaissée : ${formatAr(payTotals.depositHeld)}`, 14, y + 17.5);
  doc.text(`Restituée : ${formatAr(payTotals.depositRefunded)}`, 14, y + 23);

  // Payment history
  const relatedPayments = payments.filter((p) => p.reservationId === reservation.id);
  if (relatedPayments.length > 0) {
    y += 38;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(15, 23, 42);
    doc.text('Historique des règlements', 14, y);
    y += 5;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.3);
    for (const p of relatedPayments) {
      const refStr = p.reference ? ` · Réf: ${p.reference}` : '';
      doc.text(
        `${formatDateFR(p.date)} — ${PAYMENT_TYPE_LABELS[p.type]} (${PAYMENT_METHOD_LABELS[p.method]}${refStr})`,
        14,
        y
      );
      doc.text(formatAr(p.amount), 193, y, { align: 'right' });
      y += 5.5;
    }
  }

  addFooter(
    doc,
    agency,
    isOfficial
      ? 'Document fiscal officiel généré par MadaFleet · Merci pour votre confiance.'
      : 'Document provisoire généré hors ligne — valeur de reçu en attente de numérotation définitive.'
  );

  doc.save(`${docNumber.replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`);
}

export function generateContractPdf(params: {
  agency: AgencySettings;
  reservation: Reservation;
  vehicle: Vehicle;
  client: Client;
}) {
  const { agency, reservation, vehicle, client } = params;
  const doc = new jsPDF({ orientation: 'p', unit: 'mm', format: 'a4' });
  addHeader(doc, agency, 'CONTRAT DE LOCATION', reservation.code);

  let y = 36;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(13, 110, 94);
  doc.text('1. PARTIES CONTRACTANTES', 14, y);
  y += 5;

  doc.setDrawColor(226, 232, 240);
  doc.setFillColor(248, 250, 252);
  doc.rect(14, y, 88, 30, 'FD');
  doc.rect(108, y, 88, 30, 'FD');

  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text('LE LOUEUR', 18, y + 5.5);
  doc.text('LE LOCATAIRE', 112, y + 5.5);

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text(agency.name, 18, y + 11);
  doc.text(client.fullName, 112, y + 11);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.text(`NIF : ${agency.nif}  |  STAT : ${agency.stat}`, 18, y + 16.5);
  doc.text(`${client.idType} : ${client.idNumber}`, 112, y + 16.5);
  doc.text(`${agency.address || ''}`, 18, y + 21.5);
  doc.text(`Permis : ${client.licenseNumber || 'N/A'}`, 112, y + 21.5);
  doc.text(`Tél : ${agency.phone || ''}`, 18, y + 26.5);
  doc.text(`Tél : ${client.phone}`, 112, y + 26.5);

  y += 38;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(13, 110, 94);
  doc.text('2. VÉHICULE & CONDITIONS PARTICULIÈRES', 14, y);
  y += 5;

  const days = daysBetweenInclusive(reservation.startDate, reservation.endDate);
  doc.setFillColor(255, 255, 255);
  doc.rect(14, y, 182, 26, 'FD');
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(8.8);
  doc.setFont('helvetica', 'bold');
  doc.text(`${vehicle.brand} ${vehicle.model} (${vehicle.year})`, 18, y + 6.5);
  doc.text(`Immatriculation : ${vehicle.plate}`, 112, y + 6.5);

  doc.setFont('helvetica', 'normal');
  doc.text(`Départ : ${formatDateFR(reservation.startDate)}`, 18, y + 12.5);
  doc.text(`Retour prévu : ${formatDateFR(reservation.endDate)} (${days} jours)`, 112, y + 12.5);
  doc.text(
    `Formule : ${reservation.withDriver ? `Avec chauffeur (${reservation.driverName || 'à désigner'})` : 'Sans chauffeur'}`,
    18,
    y + 18
  );
  doc.text(`Km départ : ${reservation.checkoutKm ?? vehicle.mileage} km · Carburant : ${reservation.checkoutFuel || 'Plein'}`, 112, y + 18);
  doc.setFont('helvetica', 'bold');
  doc.text(`Total estimé : ${formatAr(reservation.totalAmount)}`, 18, y + 23.5);
  doc.text(`Caution exigée : ${formatAr(reservation.depositExpected)}`, 112, y + 23.5);

  // Terms
  y += 34;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(13, 110, 94);
  doc.text('3. CONDITIONS GÉNÉRALES DE LOCATION', 14, y);
  y += 5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.6);
  doc.setTextColor(51, 65, 85);
  const termsText = reservation.contractTermsSnapshot || agency.contractTerms;
  const wrapped = doc.splitTextToSize(termsText, 182);
  doc.text(wrapped.slice(0, 42), 14, y);
  y += Math.min(42, wrapped.length) * 3.35 + 8;

  if (y > 230) {
    doc.addPage();
    y = 24;
  }

  // Signatures
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(13, 110, 94);
  doc.text('4. SIGNATURES (PRÉCÉDÉES DE « LU ET APPROUVÉ »)', 14, y);
  y += 5;

  doc.setDrawColor(203, 213, 225);
  doc.rect(14, y, 86, 36, 'S');
  doc.rect(110, y, 86, 36, 'S');

  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text('Signature de l\'agence', 18, y + 5.5);
  doc.text('Signature du locataire', 114, y + 5.5);

  if (reservation.agentSignature && reservation.agentSignature.startsWith('data:image')) {
    try {
      doc.addImage(reservation.agentSignature, 'PNG', 18, y + 8, 76, 22);
    } catch {
      // ignore invalid signature image
    }
  }
  if (reservation.clientSignature && reservation.clientSignature.startsWith('data:image')) {
    try {
      doc.addImage(reservation.clientSignature, 'PNG', 114, y + 8, 76, 22);
    } catch {
      // ignore invalid signature image
    }
  }

  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);
  doc.text(`Date : ${formatDateFR(new Date().toISOString())}`, 18, y + 33.5);
  doc.text(
    reservation.contractSigned ? `Signé électroniquement` : 'En attente de signature',
    114,
    y + 33.5
  );

  addFooter(doc, agency, 'Contrat établi en deux exemplaires · Conservation numérique hors ligne MadaFleet.');
  doc.save(`CONTRAT_${reservation.code}.pdf`);
}
