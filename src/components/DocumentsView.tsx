import React, { useEffect, useState } from 'react';
import type jsPDF from 'jspdf';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  FileSignature,
  FileText,
  Mail,
  MessageCircle,
  RefreshCw,
  Search,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import {
  buildShareMessage,
  computePaymentTotals,
  formatAr,
  formatDateFR,
  todayISO,
} from '../lib/format';
import { buildContractHtml, buildInvoiceHtml } from '../lib/documentHtml';
import { buildContractPdfDoc, buildInvoicePdfDoc } from '../lib/pdfGenerator';
import { SignaturePad } from './ui/SignaturePad';
import { PdfPreviewModal } from './ui/PdfPreviewModal';

interface Props {
  initialReservationId?: string | null;
}

export const DocumentsView: React.FC<Props> = ({ initialReservationId }) => {
  const {
    agency,
    reservations,
    vehicles,
    clients,
    payments,
    provisionalInvoices,
    saveReservation,
    issueInvoiceForReservation,
    upgradeProvisionalInvoices,
    isOnline,
    pushToast,
  } = useApp();

  const [selectedId, setSelectedId] = useState<string>(
    initialReservationId || reservations[0]?.id || ''
  );
  const [search, setSearch] = useState('');
  const [signTab, setSignTab] = useState<'contrat' | 'facture'>('contrat');

  // Contract signatures
  const [clientSig, setClientSig] = useState('');
  const [agentSig, setAgentSig] = useState('');
  const [termsDraft, setTermsDraft] = useState(agency.contractTerms);

  // Invoice signatures
  const [invClientSig, setInvClientSig] = useState('');
  const [invAgentSig, setInvAgentSig] = useState('');

  // PDF preview modal
  const [previewDoc, setPreviewDoc] = useState<{
    title: string;
    filename: string;
    doc: jsPDF;
    previewHtml: string;
    share?: {
      subject: string;
      body: string;
      whatsappUrl: string;
      gmailUrl: string;
      mailtoUrl?: string;
    } | null;
  } | null>(null);

  useEffect(() => {
    if (initialReservationId) setSelectedId(initialReservationId);
  }, [initialReservationId]);

  const filteredList = reservations.filter((r) => {
    const q = search.toLowerCase().trim();
    if (!q) return true;
    const c = clients.find((x) => x.id === r.clientId);
    const v = vehicles.find((x) => x.id === r.vehicleId);
    return `${r.code} ${r.invoiceNumber || ''} ${r.provisionalInvoiceNumber || ''} ${c?.fullName || ''} ${v?.plate || ''}`
      .toLowerCase()
      .includes(q);
  });

  const selected = reservations.find((r) => r.id === selectedId) || filteredList[0] || reservations[0];
  const vehicle = vehicles.find((v) => v.id === selected?.vehicleId);
  const client = clients.find((c) => c.id === selected?.clientId);

  useEffect(() => {
    if (!selected) return;
    setClientSig(selected.clientSignature || '');
    setAgentSig(selected.agentSignature || '');
    setInvClientSig(selected.invoiceClientSignature || '');
    setInvAgentSig(selected.invoiceAgentSignature || '');
    setTermsDraft(selected.contractTermsSnapshot || agency.contractTerms);
  }, [selected, agency.contractTerms]);

  const handleSaveSignatures = async () => {
    if (!selected) return;
    const contractSigned = Boolean(clientSig);
    const invoiceSigned = Boolean(invClientSig);
    await saveReservation({
      ...selected,
      clientSignature: clientSig,
      agentSignature: agentSig,
      contractSigned,
      invoiceClientSignature: invClientSig,
      invoiceAgentSignature: invAgentSig,
      invoiceSigned,
      contractTermsSnapshot: termsDraft,
    });
    pushToast(
      signTab === 'contrat'
        ? contractSigned
          ? 'Contrat signé et sauvegardé hors ligne.'
          : 'Signatures du contrat mises à jour.'
        : invoiceSigned
        ? 'Facture signée et sauvegardée hors ligne.'
        : 'Signatures de la facture mises à jour.'
    );
  };

  const getShare = (kind: 'facture' | 'contrat', resObj = selected) => {
    if (!resObj || !vehicle || !client) return undefined;
    const paidNet = computePaymentTotals(resObj.id, payments).paidNet;
    return buildShareMessage({
      agency,
      reservation: resObj,
      vehicle,
      client,
      allReservations: reservations,
      paidNet,
      kind,
    });
  };

  const handlePreviewInvoice = async () => {
    if (!selected || !vehicle || !client) return;
    let updated = selected;
    if (selected.invoiceStatus === 'aucune') {
      const issued = await issueInvoiceForReservation(selected.id);
      updated = {
        ...selected,
        invoiceNumber: issued.startsWith('PROV-') ? selected.invoiceNumber : issued,
        provisionalInvoiceNumber: issued.startsWith('PROV-') ? issued : selected.provisionalInvoiceNumber,
        invoiceStatus: issued.startsWith('PROV-') ? 'provisoire' : 'officielle',
        invoiceIssuedAt: todayISO(),
      };
    }
    const sigChanged =
      invClientSig !== (selected.invoiceClientSignature || '') ||
      invAgentSig !== (selected.invoiceAgentSignature || '');
    updated = {
      ...updated,
      invoiceClientSignature: invClientSig,
      invoiceAgentSignature: invAgentSig,
      invoiceSigned: Boolean(invClientSig),
    };
    if (sigChanged) {
      await saveReservation(updated);
    }
    const { doc, filename } = buildInvoicePdfDoc({ agency, reservation: updated, vehicle, client, payments });
    const previewHtml = buildInvoiceHtml({ agency, reservation: updated, vehicle, client, payments });
    const share = getShare('facture', updated);
    const ref = updated.invoiceNumber || updated.provisionalInvoiceNumber || updated.code;
    setPreviewDoc({
      title: `Facture ${ref}`,
      filename,
      doc,
      previewHtml,
      share: share || null,
    });
  };

  const handlePreviewContract = async () => {
    if (!selected || !vehicle || !client) return;
    const sigOrTermsChanged =
      clientSig !== (selected.clientSignature || '') ||
      agentSig !== (selected.agentSignature || '') ||
      termsDraft !== (selected.contractTermsSnapshot || agency.contractTerms);
    const updated = {
      ...selected,
      clientSignature: clientSig,
      agentSignature: agentSig,
      contractSigned: Boolean(clientSig),
      contractTermsSnapshot: termsDraft,
    };
    if (sigOrTermsChanged) {
      await saveReservation(updated);
    }
    const { doc, filename } = buildContractPdfDoc({ agency, reservation: updated, vehicle, client });
    const previewHtml = buildContractHtml({ agency, reservation: updated, vehicle, client });
    const share = getShare('contrat', updated);
    setPreviewDoc({
      title: `Contrat ${selected.code}`,
      filename,
      doc,
      previewHtml,
      share: share || null,
    });
  };

  const currentShare = selected ? getShare(signTab) : undefined;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Contrats & Factures PDF</h1>
          <p className="text-sm text-slate-500 mt-1">
            Signature tactile contrat & facture, aperçu PDF, impression et transfert WhatsApp/Gmail avec historique client.
          </p>
        </div>
        {provisionalInvoices.length > 0 && (
          <button
            type="button"
            onClick={upgradeProvisionalInvoices}
            className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-lg bg-[#0D6E5E] text-white text-sm font-medium hover:bg-[#095246] cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
            <span>Convertir {provisionalInvoices.length} fact. provisoire(s)</span>
          </button>
        )}
      </div>

      {/* Offline numbering info */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex items-start gap-3 text-xs text-slate-600">
        <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          <strong className="text-slate-900">Numérotation fiscale sans doublon :</strong> hors ligne, chaque appareil émet un numéro provisoire unique (<span className="font-mono">PROV-DEV-YYYY-SEQ</span>). Dès le retour du Cloud, une transaction atomique attribue le numéro officiel séquentiel (<span className="font-mono">{agency.invoicePrefix}-YYYY-0001</span>).
        </p>
      </div>

      {!selected ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center text-sm text-slate-500">
          Créez d’abord une réservation pour générer son contrat signé ou sa facture PDF.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Selector list */}
          <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl overflow-hidden self-start">
            <div className="p-3 border-b border-slate-100 space-y-2">
              <div className="text-xs font-semibold text-slate-700">Dossiers ({filteredList.length})</div>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Rechercher dossier, client..."
                  className="w-full min-h-[38px] pl-8 pr-2.5 rounded-lg border border-slate-200 text-xs"
                />
              </div>
            </div>
            <div className="divide-y divide-slate-100 max-h-[500px] overflow-y-auto">
              {filteredList.map((r) => {
                const c = clients.find((x) => x.id === r.clientId);
                const active = r.id === selected.id;
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setSelectedId(r.id)}
                    className={`w-full text-left px-4 py-3 transition-colors cursor-pointer ${
                      active ? 'bg-[#0D6E5E]/8' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-slate-900">{r.code}</span>
                      <span className={`text-[11px] font-medium ${r.contractSigned || r.invoiceSigned ? 'text-[#0D6E5E]' : 'text-slate-400'}`}>
                        {r.contractSigned && r.invoiceSigned
                          ? 'Contrat & Fact. signés'
                          : r.contractSigned
                          ? 'Contrat signé'
                          : r.invoiceSigned
                          ? 'Facture signée'
                          : 'À signer'}
                      </span>
                    </div>
                    <div className="text-sm font-medium text-slate-800 truncate mt-0.5">{c?.fullName || 'Client'}</div>
                    <div className="text-xs text-slate-500 font-mono mt-0.5">
                      {r.invoiceStatus === 'officielle'
                        ? r.invoiceNumber
                        : r.invoiceStatus === 'provisoire'
                        ? `${r.provisionalInvoiceNumber} (prov.)`
                        : 'Facture non émise'}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Detail & dual signatures */}
          <div className="lg:col-span-8 space-y-5">
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-4 border-b border-slate-100">
                <div>
                  <div className="text-xs font-mono text-slate-500">
                    {selected.code} · {formatDateFR(selected.startDate)} → {formatDateFR(selected.endDate)}
                  </div>
                  <h2 className="text-lg font-bold text-slate-900 mt-0.5">
                    {client?.fullName} — {vehicle ? `${vehicle.brand} ${vehicle.model}` : 'Véhicule'}
                  </h2>
                  <div className="text-xs text-slate-600 mt-0.5">
                    Total TTC : <span className="font-mono font-semibold">{formatAr(selected.totalAmount)}</span>
                    {selected.taxAmount ? ` (dont TVA ${selected.taxRate ?? agency.tvaRate}% : ${formatAr(selected.taxAmount)})` : ''}
                    {selected.invoiceStatus !== 'aucune' && (
                      <> · Facture : <span className="font-mono">{selected.invoiceNumber || selected.provisionalInvoiceNumber}</span></>
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handlePreviewContract}
                    className="inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    <Eye className="w-4 h-4" />
                    <span>Aperçu contrat</span>
                  </button>
                  <button
                    type="button"
                    onClick={handlePreviewInvoice}
                    className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-lg bg-[#0D6E5E] text-white text-xs font-medium hover:bg-[#095246] cursor-pointer"
                  >
                    <FileText className="w-4 h-4" />
                    <span>{selected.invoiceStatus === 'aucune' ? 'Émettre & Aperçu' : 'Aperçu facture'}</span>
                  </button>
                </div>
              </div>

              {/* Quick WhatsApp / Email / Gmail transfer buttons */}
              {currentShare && (
                <div className="flex flex-wrap items-center gap-2 bg-slate-50 border border-slate-100 rounded-xl p-3">
                  <span className="text-xs text-slate-600 mr-auto">
                    Transférer le récapitulatif ({signTab === 'facture' ? 'Facture' : 'Contrat'}) avec l’historique client :
                  </span>
                  <a
                    href={currentShare.whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-lg bg-emerald-600 text-white text-xs font-medium hover:bg-emerald-700"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>WhatsApp</span>
                  </a>
                  <a
                    href={currentShare.mailtoUrl}
                    className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800"
                  >
                    <Mail className="w-3.5 h-3.5" />
                    <span>Email / Gmail</span>
                  </a>
                  <a
                    href={currentShare.gmailUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-medium hover:bg-slate-100"
                  >
                    <Mail className="w-3.5 h-3.5" />
                    <span>Gmail Web</span>
                  </a>
                </div>
              )}

              {/* Dual signature tabs */}
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
                <button
                  type="button"
                  onClick={() => setSignTab('contrat')}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md cursor-pointer ${
                    signTab === 'contrat' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  <FileSignature className="w-3.5 h-3.5" />
                  <span>Signature Contrat</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSignTab('facture')}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md cursor-pointer ${
                    signTab === 'facture' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Signature Facture</span>
                </button>
              </div>

              {signTab === 'contrat' ? (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <SignaturePad label="Signature du locataire (Contrat)" value={clientSig} onChange={setClientSig} />
                    <SignaturePad label="Signature de l’agence (Contrat)" value={agentSig} onChange={setAgentSig} />
                  </div>
                  <label className="block space-y-1.5 text-xs font-medium text-slate-700">
                    <span>Conditions particulières / générales appliquées à ce contrat</span>
                    <textarea
                      rows={5}
                      value={termsDraft}
                      onChange={(e) => setTermsDraft(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-lg border border-slate-200 text-xs leading-relaxed"
                    />
                  </label>
                </>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <SignaturePad label="Visa / Signature du client (Facture)" value={invClientSig} onChange={setInvClientSig} />
                  <SignaturePad label="Signature / Cachet agence (Facture)" value={invAgentSig} onChange={setInvAgentSig} />
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <div className="text-xs text-slate-500 flex items-center gap-1.5">
                  {(signTab === 'contrat' ? selected.contractSigned : selected.invoiceSigned) && (
                    <CheckCircle2 className="w-4 h-4 text-[#0D6E5E]" />
                  )}
                  <span>
                    {signTab === 'contrat'
                      ? selected.contractSigned
                        ? 'Contrat signé et intégré au PDF'
                        : 'En attente de signature du contrat'
                      : selected.invoiceSigned
                      ? 'Facture signée et intégrée au PDF'
                      : 'En attente de signature de la facture'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleSaveSignatures}
                  className="min-h-[42px] px-5 rounded-lg bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 cursor-pointer"
                >
                  Enregistrer les signatures
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <PdfPreviewModal
        open={!!previewDoc}
        onClose={() => setPreviewDoc(null)}
        title={previewDoc?.title || ''}
        doc={previewDoc?.doc || null}
        previewHtml={previewDoc?.previewHtml || ''}
        filename={previewDoc?.filename || 'document.pdf'}
        share={previewDoc?.share || null}
        onCopied={() => pushToast('Texte d’envoi copié.', 'success')}
        onNotify={(msg, type) => pushToast(msg, type)}
      />
    </div>
  );
};
