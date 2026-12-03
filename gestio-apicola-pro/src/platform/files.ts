import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { isNative } from './runtime';

const EMBEDDED = import.meta.env.VITE_EMBEDDED === 'true';

/** Carpeta temporal (memòria cau de l'app) on es deixen els fitxers abans de compartir-los. */
const EXPORT_DIR = 'exportacions';

/**
 * Desar fitxers (còpies, intercanvis, informes).
 * - Navegador: descàrrega normal.
 * - Android (Fase 10): el fitxer s'escriu a la memòria cau de l'app i s'obre el menú «Compartir» del sistema,
 *   des d'on es pot desar a Drive o a Fitxers, o enviar per correu, WhatsApp, Quick Share…
 * - Versió allotjada dins d'una pàgina publicada: no es pot (el marc no deixa descarregar).
 */
export const canDownloadFiles = (): boolean => isNative() || !EMBEDDED;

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

/** Base64 per trossos: amb fitxers grans (còpies amb fotos), `btoa` d'una sola cadena desbordaria la pila. */
export function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  }
  return btoa(binary);
}

/** Noms segurs per al sistema de fitxers d'Android (sense barres ni caràcters reservats). */
export function safeFilename(filename: string): string {
  const cleaned = filename.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '_').trim();
  return cleaned === '' ? 'fitxer' : cleaned;
}

function isShareCancel(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String((error as { message?: unknown })?.message ?? error);
  return /cancel/i.test(message);
}

async function shareNativeFile(filename: string, bytes: Uint8Array): Promise<void> {
  const name = safeFilename(filename);
  // Només es guarda l'última exportació: els fitxers anteriors de la memòria cau s'esborren abans.
  await Filesystem.rmdir({ path: EXPORT_DIR, directory: Directory.Cache, recursive: true }).catch(() => undefined);
  let uri: string;
  try {
    ({ uri } = await Filesystem.writeFile({
      path: `${EXPORT_DIR}/${name}`,
      data: bytesToBase64(bytes),
      directory: Directory.Cache,
      recursive: true,
    }));
  } catch {
    throw new Error('No s\'ha pogut preparar el fitxer al mòbil (potser no hi ha prou espai lliure).');
  }
  try {
    await Share.share({ title: name, files: [uri], dialogTitle: 'Desar o enviar el fitxer' });
  } catch (error) {
    if (isShareCancel(error)) {
      throw new Error(`No s'ha desat ni enviat «${name}»: s'ha tancat el menú de compartir. Torneu-ho a provar i trieu on desar-lo.`);
    }
    throw new Error('No s\'ha pogut obrir el menú per desar o compartir el fitxer.');
  }
}

async function saveBytes(filename: string, bytes: Uint8Array, mime: string): Promise<void> {
  if (isNative()) {
    await shareNativeFile(filename, bytes);
    return;
  }
  triggerDownload(filename, new Blob([bytes as unknown as BlobPart], { type: mime }));
}

export function downloadTextFile(filename: string, text: string, mime = 'text/plain'): Promise<void> {
  return saveBytes(filename, new TextEncoder().encode(text), mime);
}

/** Des de la Fase 7 els fitxers d'intercanvi i còpies són ZIP (binaris), no texte. */
export function downloadBinaryFile(filename: string, bytes: Uint8Array, mime = 'application/zip'): Promise<void> {
  return saveBytes(filename, bytes, mime);
}
