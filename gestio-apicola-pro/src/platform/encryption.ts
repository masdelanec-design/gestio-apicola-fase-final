/**
 * Xifrat opcional amb contrasenya (Fase 7) per als fitxers d'intercanvi entre dispositius.
 *
 * Format: capçalera JSON en texte + xifrat AES-GCM en binari.
 * Clau derivada amb PBKDF2-SHA256 (150.000 iteracions) i sal aleatòria: la contrasenya
 * mai no es guarda ni viatja; sense ella el contingut no es pot recuperar.
 * Cal un context segur (https, localhost o Capacitor) per a WebCrypto.
 */

export class EncryptionError extends Error {}

const MAGIC = 'GACENC1';
const KDF = 'PBKDF2-SHA256';
const ITERATIONS = 150_000;

const encoder = new TextEncoder();
const decoder = new TextDecoder();

const toHex = (bytes: Uint8Array): string => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
const fromHex = (hex: string): Uint8Array => new Uint8Array(hex.match(/../g)?.map((b) => parseInt(b, 16)) ?? []);

const subtle = (): SubtleCrypto => {
  const value = globalThis.crypto?.subtle;
  if (!value) throw new EncryptionError('Aquest context no permet xifrar (cal https o localhost).');
  return value;
};

async function deriveKey(password: string, salt: Uint8Array): Promise<CryptoKey> {
  const material = await subtle().importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveKey']);
  return subtle().deriveKey(
    { name: 'PBKDF2', salt: salt as unknown as BufferSource, iterations: ITERATIONS, hash: 'SHA-256' },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

/** Xifra un contingut amb contrasenya; el resultat és autònom (capçalera + xifrat). */
export async function encryptBytes(plain: Uint8Array, password: string): Promise<Uint8Array> {
  if (!password) throw new EncryptionError('Cal una contrasenya per xifrar el fitxer.');
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(password, salt);
  const cipher = new Uint8Array(await subtle().encrypt({ name: 'AES-GCM', iv: iv as unknown as BufferSource }, key, plain as unknown as BufferSource));
  const header = encoder.encode(`${MAGIC} ${JSON.stringify({ kdf: KDF, iterations: ITERATIONS, salt: toHex(salt), iv: toHex(iv) })}\n`);
  const out = new Uint8Array(header.length + cipher.length);
  out.set(header);
  out.set(cipher, header.length);
  return out;
}

/** Desxifra un contingut de `encryptBytes`; contrasenya errònia o fitxer modificat → `EncryptionError`. */
export async function decryptBytes(blob: Uint8Array, password: string): Promise<Uint8Array> {
  const end = blob.indexOf(10);
  if (end < 0) throw new EncryptionError('El fitxer xifrat està malmès.');
  const first = decoder.decode(blob.subarray(0, Math.min(8, end)));
  if (!first.startsWith(`${MAGIC} `)) throw new EncryptionError('No és un fitxer xifrat de Gestió Apícola Pro.');
  let header: { kdf?: unknown; salt?: unknown; iv?: unknown };
  try {
    header = JSON.parse(decoder.decode(blob.subarray(MAGIC.length + 1, end)));
  } catch {
    throw new EncryptionError('El fitxer xifrat està malmès.');
  }
  if (header.kdf !== KDF || typeof header.salt !== 'string' || typeof header.iv !== 'string') {
    throw new EncryptionError('El fitxer xifrat està malmès.');
  }
  const salt = fromHex(header.salt);
  const iv = fromHex(header.iv);
  try {
    const key = await deriveKey(password, salt);
    const plain = await subtle().decrypt({ name: 'AES-GCM', iv: iv as unknown as BufferSource }, key, blob.subarray(end + 1) as unknown as BufferSource);
    return new Uint8Array(plain);
  } catch {
    throw new EncryptionError('La contrasenya no és correcta o el fitxer s\'ha modificat.');
  }
}

/** Diu si el contingut comença amb la capçalera dels fitxers xifrats de l'app. */
export function isEncryptedBlob(bytes: Uint8Array): boolean {
  return bytes.length > 8 && decoder.decode(bytes.subarray(0, 7)) === MAGIC;
}