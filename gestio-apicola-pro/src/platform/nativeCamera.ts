/**
 * Càmera nativa d'Android (Fase 10): foto amb la càmera o del selector de fotos del sistema (`@capacitor/camera`).
 * Retorna la imatge sencera; la compressió es fa després amb `compressImage` (camera.ts), com al navegador.
 */
import { Camera, MediaTypeSelection, type MediaResult } from '@capacitor/camera';
import { isNative } from './runtime';

/** A Android, les fotos es fan amb la càmera nativa i el selector de fotos del sistema. */
export const hasNativeCamera = (): boolean => isNative();

/** Codis de «cancel·lat per l'usuari» del connector (README de @capacitor/camera). */
const CANCEL_CODES = new Set(['OS-PLUG-CAMR-0006', 'OS-PLUG-CAMR-0020']);

function isCameraCancel(error: unknown): boolean {
  const code = String((error as { code?: unknown })?.code ?? '');
  const message = String((error as { message?: unknown })?.message ?? '');
  return CANCEL_CODES.has(code) || /cancel/i.test(message);
}

export function describeCameraError(error: unknown): string {
  const message = String((error as { message?: unknown })?.message ?? '');
  if (/denied|permission/i.test(message)) {
    return 'No s\'ha permès l\'accés a la càmera o a les fotos. Activeu-lo a Configuració > Aplicacions > Gestió Apícola Pro > Permisos.';
  }
  if (/no camera|doesn't have a camera|camera available/i.test(message)) return 'Aquest dispositiu no té càmera disponible.';
  return 'No s\'ha pogut obtenir la fotografia.';
}

/**
 * Fa una foto amb la càmera (o en tria una de la galeria) i en retorna la imatge sencera, encara sense comprimir.
 * Retorna `null` si l'usuari cancel·la: no és cap error.
 */
export async function pickNativePhoto(source: 'camera' | 'gallery'): Promise<Blob | null> {
  let result: MediaResult | undefined;
  try {
    result = source === 'camera'
      ? await Camera.takePhoto({ quality: 90, correctOrientation: true })
      : (await Camera.chooseFromGallery({ mediaType: MediaTypeSelection.Photo, allowMultipleSelection: false, quality: 90, correctOrientation: true })).results[0];
  } catch (error) {
    if (isCameraCancel(error)) return null;
    throw new Error(describeCameraError(error));
  }
  if (!result?.webPath) return null;
  const response = await fetch(result.webPath);
  if (!response.ok) throw new Error('No s\'ha pogut llegir la fotografia feta.');
  // Bytes + tipus (si el sistema no el diu, és el JPEG de la càmera): sempre un Blob d'imatge vàlid per comprimir.
  const type = response.headers.get('content-type')?.split(';')[0].trim() ?? '';
  return new Blob([await response.arrayBuffer()], { type: type.startsWith('image/') ? type : 'image/jpeg' });
}
