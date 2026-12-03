import { describe, expect, it } from 'vitest';
import { decryptBytes, encryptBytes, EncryptionError, isEncryptedBlob } from './encryption';

const encoder = new TextEncoder();
const decoder = new TextDecoder();

describe('xifrat amb contrasenya (Fase 7)', () => {
  it('xifra i desxifra contingut amb texte unicode', async () => {
    const plain = encoder.encode('{"apiaris":[{"nom":"Apiari Nord ☂","notes":"revisió"}]}');
    const blob = await encryptBytes(plain, 'mel de romaní');
    expect(isEncryptedBlob(blob)).toBe(true);
    expect(decoder.decode(await decryptBytes(blob, 'mel de romaní'))).toBe('{"apiaris":[{"nom":"Apiari Nord ☂","notes":"revisió"}]}');
  });

  it('la contrasenya errònia es rebutja amb un missatge clar', async () => {
    const blob = await encryptBytes(encoder.encode('dades'), 'contrasenya bona');
    await expect(decryptBytes(blob, 'contrasenya dolenta')).rejects.toThrow(/contrasenya no és correcta/i);
  });

  it('un fitxer modificat es detecta (AES-GCM verifica la integritat)', async () => {
    const blob = await encryptBytes(encoder.encode('dades molt importants'), 'clau');
    const altered = blob.slice();
    altered.set([altered[altered.length - 1] ^ 0xFF], altered.length - 1);
    await expect(decryptBytes(altered, 'clau')).rejects.toBeInstanceOf(EncryptionError);
  });

  it('cada xifrat és diferent (sal i vector inicial aleatoris) i la capçalera és llegible', async () => {
    const one = await encryptBytes(encoder.encode('igual'), 'clau');
    const two = await encryptBytes(encoder.encode('igual'), 'clau');
    expect(Array.from(one)).not.toEqual(Array.from(two));
    const header = JSON.parse(decoder.decode(one.subarray(one.indexOf(' '.charCodeAt(0)) + 1, one.indexOf(10))));
    expect(header).toMatchObject({ kdf: 'PBKDF2-SHA256', iterations: 150000 });
    expect(typeof header.salt).toBe('string');
    expect(typeof header.iv).toBe('string');
  });

  it('rebutja continguts que no són fitxers xifrats de l\'app i no admet contrasenyes buides', async () => {
    await expect(decryptBytes(encoder.encode('res'), 'clau')).rejects.toThrow(/malmès|No és un fitxer/);
    const blob = await encryptBytes(encoder.encode('dades'), 'clau');
    await expect(decryptBytes(blob.subarray(0, blob.indexOf(10) + 20), 'clau')).rejects.toBeInstanceOf(EncryptionError);
    await expect(encryptBytes(encoder.encode('dades'), '')).rejects.toBeInstanceOf(EncryptionError);
  });
});
