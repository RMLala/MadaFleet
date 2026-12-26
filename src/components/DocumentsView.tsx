import React, { useEffect, useState } from 'react';
import { FileSignature, FileText, RefreshCw, CheckCircle2, AlertTriangle } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { formatAr, formatDateFR, todayISO } from '../lib/format';
import { generateContractPdf, generateInvoicePdf } from '../lib/pdfGenerator';
import { SignaturePad } from './ui/SignaturePad';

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
    workspaceMode,
    pushToast,
  } = useApp();

  const [selectedId, setSelectedId] = useState<string>(
    initialReservationId || reservations[0]?.id || ''
  );
  const [clientSig, setClientSig] = useState('');
  const [agentSig, setAgentSig] = useState('');
  const [termsDraft, setTermsDraft] = useState(agency.contractTerms);

  useEffect(() => {
    if (initialReservationId) setSelectedId(initialReservationId);
  }, [initialReservationId]);

  const selected = reservations.find((r) => r.id === selectedId) || reservations[0];
  const vehicle = vehicles.find((v) => v.id === selected?.vehicleId);
  const client = clients.find((c) => c.id === selected?.clientId);

  useEffect(() => {
    if (!selected) return;
    setClientSig(selected.clientSignature || '');
    setAgentSig(selected.agentSignature || '');
    setTermsDraft(selected.contractTermsSnapshot || agency.contractTerms);
  }, [selected, agency.contractTerms]);

  const handleSaveSignatures = async () => {
    if (!selected) return;
    const isSigned = Boolean(clientSig);
    await saveReservation({
      ...selected,
      clientSignature: clientSig,
      agentSignature: agentSig,
      contractSigned: isSigned,
      contractTermsSnapshot: termsDraft,
    });
    pushToast(isSigned ? 'Contrat signé et sauvegardé hors ligne.' : 'Signatures mises à jour.');
  };

  const handleEmitAndDownloadInvoice = async () => {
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
    generateInvoicePdf({ agency, reservation: updated, vehicle, client, payments });
  };

  const handleDownloadContract = () => {
    if (!selected || !vehicle || !client) return;
    generateContractPdf({
      agency,
      reservation: {
        ...selected,
        clientSignature: clientSig,
        agentSignature: agentSig,
        contractSigned: Boolean(clientSig),
        contractTermsSnapshot: termsDraft,
      },
      vehicle,
      client,
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Contrats & Factures PDF</h1>
          <p className="text-sm text-slate-500 mt-1">
            Signature tactile à l’écran et génération PDF hors ligne (NIF : {agency.nif} · STAT : {agency.stat}).
          </p>
        </div>
        {provisionalInvoices.length > 0 && workspaceMode === 'firebase' && (
          <button
            type="button"
            disabled={!isOnline}
            onClick={upgradeProvisionalInvoices}
            className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-lg bg-[#0D6E5E] text-white text-sm font-medium hover:bg-[#095246] disabled:opacity-50 cursor-pointer"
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
          <strong className="text-slate-900">Numérotation fiscale sans doublon :</strong> hors ligne, chaque appareil émet un numéro provisoire unique (<span className="font-mono">PROV-DEV-YYYY-SEQ</span>). Dès le retour de la connexion Cloud, une transaction atomique Firestore attribue le numéro officiel séquentiel (<span className="font-mono">{agency.invoicePrefix}-YYYY-0001</span>) sans jamais créer de doublon.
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
            <div className="px-4 py-3 border-b border-slate-100 text-xs font-semibold text-slate-700">
              Dossiers ({reservations.length})
            </div>
            <div className="divide-y divide-slate-100 max-h-[540px] overflow-y-auto">
              {reservations.map((r) => {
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
                      <span className={`text-[11px] font-medium ${r.contractSigned ? 'text-[#0D6E5E]' : 'text-slate-400'}`}>
                        {r.contractSigned ? 'Signé' : 'À signer'}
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

          {/* Detail & signatures */}
          <div className="lg:col-span-8 space-y-5">
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
                <div>
                  <div className="text-xs font-mono text-slate-500">
                    {selected.code} · {formatDateFR(selected.startDate)} → {formatDateFR(selected.endDate)}
                  </div>
                  <h2 className="text-lg font-bold text-slate-900 mt-0.5">
                    {client?.fullName} — {vehicle ? `${vehicle.brand} ${vehicle.model}` : 'Véhicule'}
                  </h2>
                  <div className="text-xs text-slate-600 mt-0.5">
                    Montant : <span className="font-mono font-semibold">{formatAr(selected.totalAmount)}</span>
                    {selected.invoiceStatus !== 'aucune' && (
                      <> · Facture : <span className="font-mono">{selected.invoiceNumber || selected.provisionalInvoiceNumber}</span></>
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleDownloadContract}
                    className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    <FileSignature className="w-4 h-4" />
                    <span>Contrat PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleEmitAndDownloadInvoice}
                    className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-lg bg-[#0D6E5E] text-white text-xs font-medium hover:bg-[#095246] cursor-pointer"
                  >
                    <FileText className="w-4 h-4" />
                    <span>{selected.invoiceStatus === 'aucune' ? 'Émettre & PDF' : 'Facture PDF'}</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <SignaturePad label="Signature du locataire" value={clientSig} onChange={setClientSig} />
                <SignaturePad label="Signature de l’agence" value={agentSig} onChange={setAgentSig} />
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

              <div className="flex items-center justify-between gap-3 pt-2">
                <div className="text-xs text-slate-500 flex items-center gap-1.5">
                  {selected.contractSigned && <CheckCircle2 className="w-4 h-4 text-[#0D6E5E]" />}
                  <span>
                    {selected.contractSigned
                      ? 'Signature enregistrée et intégrée au PDF'
                      : 'En attente de signature du locataire'}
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
    </div>
  );
};
