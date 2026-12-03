import type { Photo, PhotoDto } from './types';

/**
 * Fotografies (Fase 8): constants, etiquetes i la serialització Blob ↔ base64
 * que permet posar les imatges dins del JSON de les còpies i dels fitxers d'intercanvi.
 * A la base de dades la imatge és un Blob (comprimida); als fitxers, text base64.
 */

export const PHOTO_KINDS = ['apiary', 'hive'] as const;

export const PHOTO_KIND_LABELS: Record<string, string> = {
  apiary: 'Fotografia d\'apiari',
  hive: 'Fotografia de rusc',
};

/** Mida màxima del Blob desat: les fotos es redueixen en comprimir-les (platform/camera). */
export const MAX_PHOTO_BYTES = 20_000_000;

const BASE64_RE = /^[A-Za-z0-9+/]+={0,2}$/;

/** Blob → text base64 (per lots, per no sobrepassar la pila de `btoa`). */
export async function blobToBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = '';
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  }
  return btoa(binary);
}

/** Text base64 → Blob amb el tipus MIME indicat. */
export function base64ToBlob(data: string, mimeType: string): Blob {
  const binary = atob(data);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: mimeType });
}

/** Foto de la base de dades (amb Blob) → foto serialitzada (amb base64), sense mutar l'original. */
export async function photoToDto(photo: Photo): Promise<PhotoDto> {
  const { blob, ...rest } = photo;
  return { ...rest, data: await blobToBase64(blob) };
}

/** Foto serialitzada (amb base64) → foto de la base de dades (amb Blob). */
export function dtoToPhoto(dto: PhotoDto): Photo {
  const { data, ...rest } = dto;
  return { ...rest, blob: base64ToBlob(data, dto.mimeType) };
}

/** El valor de la imatge és vàlid: Blob real o (serialitzat) base64 no buit. */
export function hasValidPayload(value: { blob?: unknown; data?: unknown }): boolean {
  return value.blob instanceof Blob || (typeof value.data === 'string' && value.data.length > 0 && BASE64_RE.test(value.data));
}
