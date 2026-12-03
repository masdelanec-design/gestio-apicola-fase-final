/**
 * ZIP mínim (format PKZIP), sense dependències: escriptor i lector.
 * La compressió usa DEFLATE via `CompressionStream` quan el context la ofereix
 * (https, localhost, Node 18+ o Capacitor); si no, l'entrada s'hi emmagatzema sense comprimir
 * (mètode 0) i el ZIP continua sent vàlid per a qualsevol eina.
 */

export class ZipError extends Error {}

export interface ZipEntryInput {
  name: string;
  data: Uint8Array;
  /** `false` per emmagatzemar sense comprimir (dades ja xifrades o incompressibles). */
  compress?: boolean;
}

export interface ZipEntry {
  name: string;
  data: Uint8Array;
}

const CRC_TABLE: Uint32Array = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
    table[i] = c >>> 0;
  }
  return table;
})();

export function crc32(data: Uint8Array): number {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < data.length; i++) c = CRC_TABLE[(c ^ data[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}

const encoder = new TextEncoder();
const decoder = new TextDecoder();

const MAX_32 = 0xFFFFFFFF;

/** Data i hora DOS del moment de crear el fitxer (mínim 1980, que exigeix el format). */
function dosStamp(now = new Date()): { time: number; date: number } {
  const year = Math.max(1980, now.getFullYear());
  const date = ((year - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  const time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  return { time, date };
}

async function deflate(data: Uint8Array): Promise<Uint8Array | null> {
  if (typeof CompressionStream !== 'function') return null;
  try {
    const stream = new Blob([data as unknown as BlobPart]).stream().pipeThrough(new CompressionStream('deflate-raw'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  } catch {
    return null;
  }
}

async function inflate(data: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream !== 'function') {
    throw new ZipError('Aquest context no pot descomprimir el fitxer (falta DecompressionStream).');
  }
  try {
    const stream = new Blob([data as unknown as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  } catch {
    throw new ZipError('L\'entrada del ZIP no s\'ha pogut descomprimir (malmesa).');
  }
}

function concat(chunks: Uint8Array[]): Uint8Array {
  const total = chunks.reduce((n, c) => n + c.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { out.set(chunk, offset); offset += chunk.length; }
  return out;
}

/** Crea un ZIP amb les entrades indicades, comprimides amb DEFLATE quan val la pena. */
export async function makeZip(entries: readonly ZipEntryInput[]): Promise<Uint8Array> {
  if (entries.length === 0) throw new ZipError('Un ZIP necessita almenys una entrada.');
  const { time, date } = dosStamp();
  const locals: Uint8Array[] = [];
  const centrals: Uint8Array[] = [];
  let offset = 0;
  let count = 0;

  for (const entry of entries) {
    if (entry.data.length > MAX_32) throw new ZipError('L\'entrada és massa gran per al format ZIP de 32 bits.');
    const name = encoder.encode(entry.name);
    if (name.length > 0xFFFF) throw new ZipError('El nom de l\'entrada és massa llarg.');
    const deflated = entry.compress === false ? null : await deflate(entry.data);
    const method = deflated && deflated.length < entry.data.length ? 8 : 0;
    const payload = method === 8 ? deflated as Uint8Array : entry.data;
    const crc = crc32(entry.data);

    const local = new ArrayBuffer(30);
    const lv = new DataView(local);
    lv.setUint32(0, 0x04034b50, true);      // capçalera local
    lv.setUint16(4, 20, true);                // versió mínima
    lv.setUint16(6, 0x0800, true);            // noms UTF-8
    lv.setUint16(8, method, true);
    lv.setUint16(10, time, true);
    lv.setUint16(12, date, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, payload.length, true);   // mida comprimit
    lv.setUint32(22, entry.data.length, true); // mida sense comprimir
    lv.setUint16(26, name.length, true);
    lv.setUint16(28, 0, true);                // sense camps extra
    const central = new ArrayBuffer(46);
    const cv = new DataView(central);
    cv.setUint32(0, 0x02014b50, true);       // capçalera del directori central
    cv.setUint16(4, 20, true);                // versió creadora (MS-DOS)
    cv.setUint16(6, 20, true);                // versió mínima
    cv.setUint16(8, 0x0800, true);            // noms UTF-8
    cv.setUint16(10, method, true);
    cv.setUint16(12, time, true);
    cv.setUint16(14, date, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, payload.length, true);
    cv.setUint32(24, entry.data.length, true);
    cv.setUint16(28, name.length, true);
    cv.setUint16(30, 0, true);                // extra
    cv.setUint16(32, 0, true);                // comentari
    cv.setUint16(34, 0, true);                // disc inicial
    cv.setUint16(36, 0, true);                // atributs interns
    cv.setUint32(38, 0, true);                // atributs externs
    cv.setUint32(42, offset, true);          // posició de la capçalera local

    locals.push(new Uint8Array(local), name, payload);
    centrals.push(new Uint8Array(central), name);
    offset += 30 + name.length + payload.length;
    count += 1;
  }

  const centralBytes = concat(centrals);
  const end = new ArrayBuffer(22);
  const ev = new DataView(end);
  ev.setUint32(0, 0x06054b50, true);         // final del directori central
  ev.setUint16(4, 0, true);                  // disc
  ev.setUint16(6, 0, true);                  // disc del directori
  ev.setUint16(8, count, true);              // entrades en aquest disc
  ev.setUint16(10, count, true);             // entrades en total
  ev.setUint32(12, centralBytes.length, true);
  ev.setUint32(16, offset, true);             // inici del directori central
  ev.setUint16(20, 0, true);                // sense comentari
  return concat([...locals, centralBytes, new Uint8Array(end)]);
}

export const ZIP_SIGNATURE = 0x04034b50;

/** Diu si els bytes comencen amb la signatura «PK» d'un ZIP. */
export function isZip(bytes: Uint8Array): boolean {
  return bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4B && bytes[2] === 0x03 && bytes[3] === 0x04;
}

/** Llegeix totes les entrades d'un ZIP i en verifica la suma CRC de cadascuna. */
export async function readZip(bytes: Uint8Array): Promise<ZipEntry[]> {
  if (!isZip(bytes)) throw new ZipError('El fitxer no és un ZIP.');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  // Final del directori central: es busca des del final (hi pot haver comentari).
  let eocd = -1;
  const floor = Math.max(0, bytes.length - 22 - 0xFFFF);
  for (let i = bytes.length - 22; i >= floor; i--) {
    if (view.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new ZipError('El ZIP està malmès: no s\'hi troba el directori.');

  const count = view.getUint16(eocd + 10, true);
  let cd = view.getUint32(eocd + 16, true);
  const entries: ZipEntry[] = [];
  for (let i = 0; i < count; i++) {
    if (cd + 46 > bytes.length || view.getUint32(cd, true) !== 0x02014b50) {
      throw new ZipError('El ZIP està malmès: el directori central és inconsistent.');
    }
    const method = view.getUint16(cd + 10, true);
    const crc = view.getUint32(cd + 16, true);
    const csize = view.getUint32(cd + 20, true);
    const nameLen = view.getUint16(cd + 28, true);
    const extraLen = view.getUint16(cd + 30, true);
    const commentLen = view.getUint16(cd + 32, true);
    const local = view.getUint32(cd + 42, true);
    const name = decoder.decode(bytes.subarray(cd + 46, cd + 46 + nameLen));

    if (local + 30 > bytes.length || view.getUint32(local, true) !== ZIP_SIGNATURE) {
      throw new ZipError(`L'entrada «${name}» del ZIP està malmesa.`);
    }
    const localNameLen = view.getUint16(local + 26, true);
    const localExtraLen = view.getUint16(local + 28, true);
    const start = local + 30 + localNameLen + localExtraLen;
    const raw = bytes.subarray(start, start + csize);
    let data: Uint8Array;
    if (method === 0) data = raw.slice();
    else if (method === 8) data = await inflate(raw);
    else throw new ZipError(`L'entrada «${name}» usa un mètode de compressió no suportat (${method}).`);
    if (crc32(data) !== crc) throw new ZipError(`L'entrada «${name}» del ZIP està malmesa (la suma de verificació no coincideix).`);
    entries.push({ name, data });
    cd += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}
