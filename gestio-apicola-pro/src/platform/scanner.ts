/**
 * Lectura del codi QR del rusc amb la càmera (Fase 8). Fa servir l'API `BarcodeDetector`
 * (Chrome i Android) amb la càmera del darrere; si el navegador no la ofereix, l'app amaga
 * el botó i no pasa res (mai no s'ho simula).
 */

export interface ScanSignal {
  /** Es posa a `true` per cancel·lar la lectura en curs (p. ex. en tancar el panell). */
  aborted: boolean;
}

type BarcodeDetectorLike = { detect: (source: CanvasImageSource) => Promise<Array<{ rawValue: string }>> };

function getDetector(): (new (options: { formats: string[] }) => BarcodeDetectorLike) | undefined {
  const ctor = (globalThis as Record<string, unknown>).BarcodeDetector as (new (options: { formats: string[] }) => BarcodeDetectorLike) | undefined;
  return typeof ctor === 'function' ? ctor : undefined;
}

export function isQrScannerSupported(): boolean {
  return typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia !== undefined && getDetector() !== undefined;
}

/**
 * Llegeix el primer codi QR que aparegui davant la càmera. Es pot cancel·lar amb `signal`.
 * El flux de vídeo s'atura sempre (trobi el codi, falli o es cancel·li).
 */
export async function scanQrWithCamera(video: HTMLVideoElement, signal: ScanSignal): Promise<string> {
  const Detector = getDetector();
  if (!Detector || !navigator.mediaDevices?.getUserMedia) {
    throw new Error('Aquest navegador no pot llegir codis QR amb la càmera.');
  }
  const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
  video.srcObject = stream;
  try {
    await video.play();
    const detector = new Detector({ formats: ['qr_code'] });
    for (;;) {
      if (signal.aborted) throw new Error('S\'ha cancel·lat la lectura del codi.');
      const codes = await detector.detect(video);
      const value = codes.find((code) => code.rawValue.trim() !== '')?.rawValue.trim();
      if (value) return value;
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
  } finally {
    for (const track of stream.getTracks()) track.stop();
    video.srcObject = null;
  }
}
