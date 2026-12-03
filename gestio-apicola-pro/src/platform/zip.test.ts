import { describe, expect, it } from 'vitest';
import { makeZip, readZip, crc32, isZip, ZipError } from './zip';

const encoder = new TextEncoder();

describe('zip (Fase 7)', () => {
  it('fa un viatge d\'anada i tornada amb diverses entrades, texte unicode i binari', async () => {
    const entries = [
      { name: 'manifest.json', data: encoder.encode('{"format":"prova","nom":"Còpia de l\'Apiari Nord ☂"}') },
      { name: 'binari.bin', data: new Uint8Array(256).map((_, i) => i) },
      { name: 'buit.txt', data: encoder.encode('') },
    ];
    const zip = await makeZip(entries);
    expect(isZip(zip)).toBe(true);

    const read = await readZip(zip);
    expect(read.map((e) => e.name)).toEqual(['manifest.json', 'binari.bin', 'buit.txt']);
    expect(new TextDecoder().decode(read[0].data)).toBe('{"format":"prova","nom":"Còpia de l\'Apiari Nord ☂"}');
    expect(Array.from(read[1].data)).toEqual(Array.from(entries[1].data));
    expect(read[2].data.length).toBe(0);
  });

  it('comprimeix el contingut repetitiu i el resultat és més petit', async () => {
    const data = encoder.encode(JSON.stringify({ notes: 'Revisió de l\'apiari. '.repeat(40) }));
    const zip = await makeZip([{ name: 'notes.json', data }]);
    expect(zip.length).toBeLessThan(data.length + 40); // capçaleres + dades comprimides
    expect(new TextDecoder().decode((await readZip(zip))[0].data)).toBe(new TextDecoder().decode(data));
  });

  it('respecta l\'ordre i les entrades sense comprimir quan s\'hi demana', async () => {
    const first = encoder.encode('primer');
    const second = encoder.encode('segon amb dades que no compressen gaire 1234567890');
    const zip = await makeZip([
      { name: 'a.txt', data: first },
      { name: 'b.txt', data: second, compress: false },
    ]);
    const read = await readZip(zip);
    expect(read.map((e) => e.name)).toEqual(['a.txt', 'b.txt']);
    expect(new TextDecoder().decode(read[1].data)).toBe('segon amb dades que no compressen gaire 1234567890');
  });

  it('rebutja fitxers que no són ZIP', async () => {
    await expect(readZip(encoder.encode('això no és un zip'))).rejects.toBeInstanceOf(ZipError);
    expect(isZip(new Uint8Array([0x50, 0x4b, 0x03]))).toBe(false);
  });

  it('detecta una entrada malmesa (la suma de verificació no coincideix)', async () => {
    const zip = await makeZip([{ name: 'dades.json', data: encoder.encode('{"apiaris":1}'), compress: false }]);
    const dataStart = 30 + 'dades.json'.length; // capçalera local + nom → dades emmagatzemades sense comprimir
    zip[dataStart + 2] ^= 0xFF; // corromp un byte de les dades emmagatzemades
    await expect(readZip(zip)).rejects.toThrow(/suma de verificació/);
  });

  it('calcula el CRC-32 conegut d\'una cadena', () => {
    // CRC-32 estàndard de «123456789» (comprovació amb zlib).
    expect(crc32(encoder.encode('123456789'))).toBe(0xCBF43926);
  });
});
