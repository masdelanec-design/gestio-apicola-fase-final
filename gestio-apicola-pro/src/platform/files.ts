import { isNative } from './runtime';

const EMBEDDED = import.meta.env.VITE_EMBEDDED === 'true';

/**
 * Descàrrega de fitxers des del navegador. No funciona dins la versió allotjada (pàgina publicada) ni dins
 * d'Android (WebView): allà caldrà el plugin de fitxers de Capacitor (Fases 7 i 10).
 */
export const canDownloadFiles = (): boolean => !isNative() && !EMBEDDED;

function triggerDownload(filename: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function downloadTextFile(filename: string, text: string, mime = 'text/plain'): void {
  triggerDownload(filename, new Blob([text], { type: mime }));
}

/** Des de la Fase 7 els fitxers d'intercanvi i còpies són ZIP (binaris), no texte. */
export function downloadBinaryFile(filename: string, bytes: Uint8Array, mime = 'application/zip'): void {
  triggerDownload(filename, new Blob([bytes as unknown as BlobPart], { type: mime }));
}
