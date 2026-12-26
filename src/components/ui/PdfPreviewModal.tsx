import React, { useEffect, useMemo, useState } from 'react';
import { Copy, Download, Mail, MessageCircle, Printer, X } from 'lucide-react';
import type jsPDF from 'jspdf';

interface PdfPreviewModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  doc: jsPDF | null;
  filename: string;
  share?: {
    subject: string;
    body: string;
    whatsappUrl: string;
    gmailUrl: string;
  } | null;
  onCopied?: () => void;
}

export const PdfPreviewModal: React.FC<PdfPreviewModalProps> = ({
  open,
  onClose,
  title,
  doc,
  filename,
  share,
  onCopied,
}) => {
  const [blobUrl, setBlobUrl] = useState<string>('');
  const [customBody, setCustomBody] = useState('');

  useEffect(() => {
    if (!open || !doc) {
      setBlobUrl('');
      return;
    }
    const url = String(doc.output('bloburl'));
    setBlobUrl(url);
    return () => {
      try {
        URL.revokeObjectURL(url);
      } catch {
        // ignore
      }
    };
  }, [open, doc]);

  useEffect(() => {
    if (share?.body) setCustomBody(share.body);
  }, [share?.body]);

  const liveWhatsappUrl = useMemo(() => {
    if (!share) return '';
    try {
      const base = share.whatsappUrl.split('?text=')[0];
      return `${base}?text=${encodeURIComponent(customBody)}`;
    } catch {
      return share.whatsappUrl;
    }
  }, [share, customBody]);

  const liveGmailUrl = useMemo(() => {
    if (!share) return '';
    try {
      const base = share.gmailUrl.split('&body=')[0];
      return `${base}&body=${encodeURIComponent(customBody)}`;
    } catch {
      return share.gmailUrl;
    }
  }, [share, customBody]);

  if (!open || !doc) return null;

  const handlePrint = () => {
    if (!blobUrl) return;
    const iframe = document.getElementById('madafleet-pdf-frame') as HTMLIFrameElement | null;
    if (iframe?.contentWindow) {
      iframe.contentWindow.focus();
      iframe.contentWindow.print();
    } else {
      window.print();
    }
  };

  const handleDownload = () => {
    doc.save(filename);
  };

  const handleCopyText = async () => {
    try {
      await navigator.clipboard.writeText(customBody);
      onCopied?.();
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/60 backdrop-blur-[2px] p-0 sm:p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-5xl max-h-[94vh] flex flex-col bg-white rounded-t-2xl sm:rounded-2xl shadow-xl border border-slate-200 overflow-hidden">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-100">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-slate-900 truncate">{title}</h2>
            <p className="text-xs text-slate-500 font-mono truncate">{filename}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>Imprimer</span>
            </button>
            <button
              type="button"
              onClick={handleDownload}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-lg bg-[#0D6E5E] text-white text-xs font-medium hover:bg-[#095246] cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Télécharger PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              aria-label="Fermer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className={`flex-1 grid ${share ? 'lg:grid-cols-12' : 'grid-cols-1'} overflow-hidden min-h-[420px]`}>
          <div className={`${share ? 'lg:col-span-8' : ''} bg-slate-100 p-2 sm:p-3 overflow-auto flex flex-col`}>
            {blobUrl ? (
              <iframe
                id="madafleet-pdf-frame"
                src={blobUrl}
                title={title}
                className="w-full h-[55vh] lg:h-[68vh] rounded-lg bg-white border border-slate-200"
              />
            ) : (
              <div className="flex-1 flex items-center justify-center text-sm text-slate-500">
                Génération de l’aperçu…
              </div>
            )}
          </div>

          {share && (
            <div className="lg:col-span-4 border-t lg:border-t-0 lg:border-l border-slate-200 p-4 flex flex-col gap-3 overflow-y-auto bg-white">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Envoi WhatsApp / Gmail</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Message pré-rempli incluant le récapitulatif et l’historique client. Pensez à joindre le PDF téléchargé si besoin.
                </p>
              </div>
              <textarea
                rows={10}
                value={customBody}
                onChange={(e) => setCustomBody(e.target.value)}
                className="w-full flex-1 px-3 py-2 rounded-lg border border-slate-200 text-xs leading-relaxed font-sans"
              />
              <div className="grid grid-cols-2 gap-2">
                <a
                  href={liveWhatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-3 rounded-lg bg-[#0D6E5E] text-white text-xs font-medium hover:bg-[#095246]"
                >
                  <MessageCircle className="w-4 h-4 shrink-0" />
                  <span>WhatsApp</span>
                </a>
                <a
                  href={liveGmailUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-3 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800"
                >
                  <Mail className="w-4 h-4 shrink-0" />
                  <span>Gmail</span>
                </a>
              </div>
              <button
                type="button"
                onClick={handleCopyText}
                className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Copier le texte d’envoi</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
