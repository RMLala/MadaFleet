import type jsPDF from 'jspdf';

interface CapacitorFsPlugin {
  writeFile: (opts: {
    path: string;
    data: string;
    directory: string;
    encoding?: string;
    recursive?: boolean;
  }) => Promise<{ uri?: string }>;
}

function getCapacitorFs(): CapacitorFsPlugin | null {
  if (typeof window === 'undefined') return null;
  if (!window.Capacitor?.isNativePlatform?.()) return null;
  return (window.Capacitor?.Plugins?.Filesystem as CapacitorFsPlugin | undefined) || null;
}

export function isNativeAndroidApp(): boolean {
  return Boolean(getCapacitorFs());
}

/**
 * Sauvegarde un jsPDF sur Android APK (Download/MadaFleet/<filename>)
 * ou déclenche le téléchargement classique sur navigateur Web/PWA.
 */
export async function savePdfFile(
  doc: jsPDF,
  filename: string
): Promise<{ ok: boolean; locationLabel?: string; error?: string }> {
  const fs = getCapacitorFs();
  if (fs) {
    try {
      const dataUri = doc.output('datauristring');
      const base64 = dataUri.includes(',') ? dataUri.split(',')[1] : dataUri;
      const targets = [
        { directory: 'EXTERNAL_STORAGE', path: `Download/MadaFleet/${filename}` },
        { directory: 'DOCUMENTS', path: `MadaFleet/${filename}` },
      ];
      for (const t of targets) {
        try {
          await fs.writeFile({
            path: t.path,
            data: base64,
            directory: t.directory,
            recursive: true,
          });
          return { ok: true, locationLabel: t.path };
        } catch {
          // try next Android folder
        }
      }
      return { ok: false, error: 'Accès au stockage Android refusé pour enregistrer le PDF.' };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Erreur lors de la création du fichier PDF.',
      };
    }
  }

  try {
    doc.save(filename);
    return { ok: true, locationLabel: filename };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Téléchargement PDF impossible.',
    };
  }
}

/**
 * Partage le vrai fichier PDF (via la feuille de partage Android / mobile si supportée),
 * avec repli sur partage texte seul si les fichiers ne sont pas pris en charge.
 */
export async function sharePdfFile(
  doc: jsPDF,
  filename: string,
  title: string,
  text: string
): Promise<{ ok: boolean; method: 'file' | 'text' | 'unsupported'; error?: string }> {
  if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') {
    return { ok: false, method: 'unsupported' };
  }

  try {
    const blob = doc.output('blob');
    const file = new File([blob], filename, { type: 'application/pdf' });
    if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
      await navigator.share({
        title,
        text,
        files: [file],
      });
      return { ok: true, method: 'file' };
    }
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      return { ok: false, method: 'file', error: 'Partage annulé.' };
    }
    // fall through to text-only share
  }

  try {
    await navigator.share({ title, text });
    return { ok: true, method: 'text' };
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      return { ok: false, method: 'text', error: 'Partage annulé.' };
    }
    return {
      ok: false,
      method: 'unsupported',
      error: err instanceof Error ? err.message : 'Partage système indisponible.',
    };
  }
}

/**
 * Exporte un contenu CSV (UTF-8 avec BOM) sur Web et dans Download/MadaFleet sur Android APK.
 */
export async function saveCsvFile(
  filename: string,
  csvWithBom: string
): Promise<{ ok: boolean; locationLabel?: string }> {
  const fs = getCapacitorFs();
  if (fs) {
    const targets = [
      { directory: 'EXTERNAL_STORAGE', path: `Download/MadaFleet/${filename}` },
      { directory: 'DOCUMENTS', path: `MadaFleet/${filename}` },
    ];
    for (const t of targets) {
      try {
        await fs.writeFile({
          path: t.path,
          data: csvWithBom,
          directory: t.directory,
          encoding: 'utf8',
          recursive: true,
        });
        return { ok: true, locationLabel: t.path };
      } catch {
        // try next folder
      }
    }
  }

  try {
    const blob = new Blob([csvWithBom], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return { ok: true, locationLabel: filename };
  } catch {
    return { ok: false };
  }
}
