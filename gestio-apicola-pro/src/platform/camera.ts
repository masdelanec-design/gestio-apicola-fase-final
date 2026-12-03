/**
 * Càmera i compressió d'imatges (Fase 8). Redueix cada fotografia amb un llenç (<canvas>):
 * màxim de 1.600 px de costat i JPEG al 85 % de qualitat, perquè la base de dades no creixi
 * sense control. És l'únic lloc que toca els elements d'imatge del navegador.
 * A Android (Fase 10) les fotos es fan amb la càmera nativa (nativeCamera.ts) i passen per aquesta compressió.
 */

export const PHOTO_MAX_EDGE = 1600;
export const PHOTO_JPEG_QUALITY = 0.85;

export function isImageFile(file: Blob): boolean {
  return file.type.startsWith('image/');
}

export interface CompressedImage {
  blob: Blob;
  width: number;
  height: number;
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('No s\'ha pogut llegir la imatge sel·leccionada.'));
    image.src = url;
  });
}

/**
 * Comprimeix una imatge (ja sigui de la càmera o de la galeria) a JPEG: com a màxim 1.600 px
 * de costat, mantenint les proporcions, i al 85 % de qualitat. Si el navegador no pot
 * processar-la, l'error ho diu clar (no es guarda res corrupte).
 */
export async function compressImage(file: Blob, maxEdge: number = PHOTO_MAX_EDGE, quality: number = PHOTO_JPEG_QUALITY): Promise<CompressedImage> {
  if (!isImageFile(file)) throw new Error('El fitxer triat no és una imatge.');
  const url = URL.createObjectURL(file);
  try {
    const image = await loadImage(url);
    const scale = Math.min(1, maxEdge / Math.max(image.naturalWidth, image.naturalHeight));
    const width = Math.max(1, Math.round(image.naturalWidth * scale));
    const height = Math.max(1, Math.round(image.naturalHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Aquest navegador no pot processar imatges per reduir-les.');
    context.drawImage(image, 0, 0, width, height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
    if (!blob || blob.size === 0) throw new Error('No s\'ha pogut comprimir la imatge.');
    return { blob, width, height };
  } finally {
    URL.revokeObjectURL(url);
  }
}
