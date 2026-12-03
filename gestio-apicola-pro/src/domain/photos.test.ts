import { describe, expect, it } from 'vitest';
import { base64ToBlob, blobToBase64, dtoToPhoto, hasValidPayload, photoToDto } from './photos';
import { validatePhoto } from './validation';
import { makePhoto } from '../test/factories';
import type { Photo } from './types';

describe('serialització de fotografies (Fase 8)', () => {
  it('el Blob va a base64 i torna sense perdre res', async () => {
    const bytes = new Uint8Array([0, 1, 2, 3, 250, 255]);
    const blob = new Blob([bytes], { type: 'image/jpeg' });
    const text = await blobToBase64(blob);
    expect(text).toMatch(/^[A-Za-z0-9+/]+={0,2}$/);
    const back = base64ToBlob(text, 'image/jpeg');
    expect(back.type).toBe('image/jpeg');
    expect(back.size).toBe(bytes.length);
    expect(new Uint8Array(await back.arrayBuffer())).toEqual(bytes);
  });

  it('la foto i el seu DTO serialitzat es converteixen l\'un en l\'altre', async () => {
    const photo = makePhoto({ notes: 'vista general' });
    const dto = await photoToDto(photo);
    expect(dto.data.length).toBeGreaterThan(0);
    expect((dto as Record<string, unknown>).blob).toBeUndefined();
    expect(dto.notes).toBe('vista general');

    const back = dtoToPhoto(dto);
    expect(back.blob).toBeInstanceOf(Blob);
    expect(back.blob.size).toBe(photo.blob.size);
    expect({ ...back, blob: undefined }).toEqual({ ...photo, blob: undefined });
  });

  it('el payload és vàlid com a Blob (base de dades) o com a base64 (fitxers)', () => {
    expect(hasValidPayload({ blob: new Blob(['x']) })).toBe(true);
    expect(hasValidPayload({ data: 'QUJD' })).toBe(true);
    expect(hasValidPayload({ data: 'això no és base64!' })).toBe(false);
    expect(hasValidPayload({ data: '' })).toBe(false);
    expect(hasValidPayload({})).toBe(false);
  });
});

describe('validatePhoto', () => {
  it('accepta la forma amb Blob (base de dades) i la forma serialitzada (base64)', () => {
    expect(validatePhoto(makePhoto())).toEqual([]);
    const { blob, ...rest } = makePhoto();
    expect(blob).toBeInstanceOf(Blob);
    expect(validatePhoto({ ...rest, data: 'QUJDREVG' })).toEqual([]);
  });

  it('rebutja tipus, objectiu, data, mida i manca d\'imatge incorrectes', () => {
    expect(validatePhoto(makePhoto({ kind: 'queen' as Photo['kind'] }))[0].field).toBe('kind');
    expect(validatePhoto(makePhoto({ targetId: 'rusc-inexistent' }))[0].field).toBe('targetId');
    expect(validatePhoto(makePhoto({ capturedOn: 'demà' }))[0].field).toBe('capturedOn');
    expect(validatePhoto(makePhoto({ sizeBytes: 0 }))[0].field).toBe('sizeBytes');
    expect(validatePhoto(makePhoto({ width: 0 }))[0].field).toBe('width');
    const senseImatge = { ...makePhoto(), blob: undefined };
    expect(validatePhoto(senseImatge).map((e) => e.field)).toContain('blob');
  });
});
