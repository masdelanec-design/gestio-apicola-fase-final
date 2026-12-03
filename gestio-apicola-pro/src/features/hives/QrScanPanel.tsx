import { useEffect, useRef, useState } from 'react';
import { scanQrWithCamera, type ScanSignal } from '../../platform/scanner';

/**
 * Panell de lectura del codi QR d'un rusc amb la càmera (Fase 8). Només es mostra quan el
 * navegador pot llegir codis (`BarcodeDetector`); en tancar-lo es cancel·la la lectura i s'atura
 * la càmera. El valor llegit es passa a `onCode` per cercar el rusc que el té assignat.
 */
export function QrScanPanel({ onCode, onClose }: { onCode: (code: string) => void; onClose: () => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const signal = useRef<ScanSignal>({ aborted: false });
  const [error, setError] = useState('');

  useEffect(() => {
    const scan = signal.current;
    const video = videoRef.current;
    if (!video) return;
    scanQrWithCamera(video, scan)
      .then(onCode, (e) => setError(e instanceof Error ? e.message : String(e)));
    return () => { scan.aborted = true; };
    // Es detrimental una sola vegada: el panell viu fins que es llegeix un codi o es cancel·la.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <section className="panel qr-panel" aria-label="Lectura del codi QR">
      <video ref={videoRef} playsInline muted aria-label="Càmera per llegir el codi QR del rusc" />
      <p className="muted">Apunteu la càmera al codi QR del rusc: la fitxa s'obre sola en llegir-lo.</p>
      {error && <p className="status status--error" role="alert">{error}</p>}
      <div className="actions">
        <button type="button" className="btn btn--quiet" onClick={onClose}>Cancel·lar la lectura</button>
      </div>
    </section>
  );
}
