import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Copy, Download, Mail, MessageCircle, Printer, Share2, X } from 'lucide-react';
import type jsPDF from 'jspdf';
import { savePdfFile, sharePdfFile } from '../../lib/nativeFiles';

interface PdfPreviewModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  doc: jsPDF | null;
  previewHtml?: string;
  filename: string;
  share?: {
    subject: string;
    body: string;
    whatsappUrl: string;
    gmailUrl: string;
    mailtoUrl?: string;
  } | null;
  onCopied?: () => void;
  onNotify?: (message: string, type?: 'success' | 'warning' | 'error' | 'info') => void;
}

export const PdfPreviewModal: React.FC<PdfPreviewModalProps> = ({
  open,
  onClose,
  title,
  doc,
  previewHtml,
  filename,
  share,
  onCopied,
  onNotify,
}) => {
  const [customBody, setCustomBody] = useState('');
  const [busyAction, setBusyAction] = useState<'download' | 'share' | null>(null);
  const [isPrinting, setIsPrinting] = useState(false);

  useEffect(() => {
    if (share?.body) setCustomBody(share.body);
  }, [share?.body]);

  useEffect(() => {
    if (!isPrinting) {
      document.body.classList.remove('madafleet-printing');
      return;
    }
    document.body.classList.add('madafleet-printing');
    const cleanup = () => {
      document.body.classList.remove('madafleet-printing');
      setIsPrinting(false);
    };
    window.addEventListener('afterprint', cleanup);
    const timer = window.setTimeout(() => {
      try {
        window.print();
      } catch {
        onNotify?.('Impression non disponible sur cet appareil. Utilisez Télécharger PDF.', 'warning');
        cleanup();
      }
    }, 80);
    const safetyTimer = window.setTimeout(cleanup, 12000);
    return () => {
      window.clearTimeout(timer);
      window.clearTimeout(safetyTimer);
      window.removeEventListener('afterprint', cleanup);
      document.body.classList.remove('madafleet-printing');
    };
  }, [isPrinting, onNotify]);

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

  const liveMailtoUrl = useMemo(() => {
    if (!share) return '';
    if (share.mailtoUrl) {
      const base = share.mailtoUrl.split('&body=')[0];
      return `${base}&body=${encodeURIComponent(customBody)}`;
    }
    return `mailto:?subject=${encodeURIComponent(share.subject)}&body=${encodeURIComponent(customBody)}`;
  }, [share, customBody]);

  if (!open || !doc) return null;

  const handlePrint = () => {
    setIsPrinting(true);
  };

  const handleDownload = async () => {
    setBusyAction('download');
    const res = await savePdfFile(doc, filename);
    setBusyAction(null);
    if (res.ok) {
      onNotify?.(
        res.locationLabel && res.locationLabel !== filename
          ? `PDF enregistré : ${res.locationLabel}`
          : `PDF téléchargé : ${filename}`,
        'success'
      );
    } else {
      onNotify?.(res.error || 'Impossible d’enregistrer le PDF.', 'error');
    }
  };

  const handleSharePdf = async () => {
    setBusyAction('share');
    const res = await sharePdfFile(doc, filename, title, customBody || title);
    setBusyAction(null);
    if (res.ok) {
      onNotify?.(
        res.method === 'file' ? 'PDF prêt pour envoi.' : 'Résumé partagé.',
        'success'
      );
    } else if (res.method === 'unsupported') {
      await handleDownload();
    } else if (res.error && res.error !== 'Partage annulé.') {
      onNotify?.(res.error, 'warning');
    }
  };

  const handleCopyText = async () => {
    try {
      await navigator.clipboard.writeText(customBody);
      onCopied?.();
    } catch {
      onNotify?.('Copie automatique bloquée — sélectionnez le texte manuellement.', 'warning');
    }
  };

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/60 backdrop-blur-[2px] p-0 pt-[env(safe-area-inset-top)] sm:p-4 no-print"
        onMouseDown={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <div className="w-full max-w-5xl max-h-[94dvh] flex flex-col bg-white rounded-t-2xl sm:rounded-2xl shadow-xl border border-slate-200 overflow-hidden pb-safe">
          {/* Header */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 px-4 sm:px-5 py-3.5 border-b border-slate-100">
            <div className="min-w-0 flex-1">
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
                disabled={busyAction !== null}
                onClick={handleSharePdf}
                className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
              >
                <Share2 className="w-4 h-4" />
                <span>{busyAction === 'share' ? 'Envoi…' : 'Partager PDF'}</span>
              </button>
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={handleDownload}
                className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-lg bg-[#0D6E5E] text-white text-xs font-medium hover:bg-[#095246] disabled:opacity-50 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>{busyAction === 'download' ? 'Enreg…' : 'Télécharger PDF'}</span>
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
          <div className={`flex-1 grid ${share ? 'lg:grid-cols-12' : 'grid-cols-1'} overflow-hidden min-h-[360px]`}>
            <div className={`${share ? 'lg:col-span-8' : ''} bg-slate-100 p-3 sm:p-5 overflow-y-auto`}>
              {previewHtml ? (
                <div
                  className="w-full"
                  dangerouslySetInnerHTML={{ __html: previewHtml }}
                />
              ) : (
                <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-600">
                  Document prêt ({filename}). Utilisez « Télécharger PDF » ou « Imprimer ».
                </div>
              )}
            </div>

            {share && (
              <div className="lg:col-span-4 border-t lg:border-t-0 lg:border-l border-slate-200 p-4 flex flex-col gap-3 overflow-y-auto bg-white">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">Envoi WhatsApp / Email</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Utilisez « Partager PDF » pour envoyer le fichier PDF directement, ou transférez ce récapitulatif :
                  </p>
                </div>
                <textarea
                  rows={8}
                  value={customBody}
                  onChange={(e) => setCustomBody(e.target.value)}
                  className="w-full flex-1 min-h-[140px] px-3 py-2 rounded-lg border border-slate-200 text-xs leading-relaxed font-sans"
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
                    href={liveMailtoUrl}
                    className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-3 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800"
                  >
                    <Mail className="w-4 h-4 shrink-0" />
                    <span>Email / Gmail</span>
                  </a>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <a
                    href={liveGmailUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-2.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Mail className="w-3.5 h-3.5 shrink-0" />
                    <span>Gmail Web</span>
                  </a>
                  <button
                    type="button"
                    onClick={handleCopyText}
                    className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-2.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5 shrink-0" />
                    <span>Copier texte</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Dedicated full-page print portal so window.print() works reliably on Android APK & Desktop */}
      {isPrinting &&
        previewHtml &&
        createPortal(
          <div id="madafleet-print-sheet" dangerouslySetInnerHTML={{ __html: previewHtml }} />,
          document.body
        )}
    </>
  );
};
