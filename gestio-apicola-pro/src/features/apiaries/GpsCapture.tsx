import { useEffect, useMemo, useRef, useState } from 'react';
import type { GeoPoint } from '../../domain/geo';
import {
  averageSamples, FIX_QUALITY_LABELS, isFixGoodEnough, parseCoordinatesText, TARGET_ACCURACY_M,
  type AveragedFix, type GeoSample,
} from '../../domain/gpsCapture';
import { canUseGeolocation, watchPrecisePosition } from '../../platform/geolocation';

/** Durada màxima de la captura: després es fa servir la millor posició obtinguda. */
const MAX_SECONDS = 90;
/** Lectures que es conserven (les més recents). */
const MAX_SAMPLES = 120;

export interface CapturedLocation { point: GeoPoint; message: string; warning: string }

const LOW_ACCURACY_WARNING = 'Precisió baixa: probablement és una ubicació per xarxa (antenes o wifi), no pels satèl·lits. '
  + 'Sortiu a cel obert, activeu la «ubicació precisa» del mòbil i torneu-ho a provar, o enganxeu les coordenades d\'una aplicació de GPS.';

function describeFix(fix: AveragedFix): CapturedLocation {
  const readings = fix.used === 1 ? '1 lectura' : `la mitjana de ${fix.used} lectures`;
  return {
    point: { latitude: fix.latitude, longitude: fix.longitude },
    message: `Ubicació capturada amb ${readings} (de ${fix.total} rebudes), precisió ±${Math.round(fix.accuracy)} m (${FIX_QUALITY_LABELS[fix.quality]}). Comproveu-la i deseu.`,
    warning: fix.quality === 'poor' ? LOW_ACCURACY_WARNING : '',
  };
}

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

/**
 * Captura precisa de la ubicació: recull lectures del GPS durant uns segons, mostra la precisió en directe
 * i acaba sola quan arriba a ±5 m amb prou lectures (o als 90 s, amb la millor obtinguda).
 * També es pot acabar abans amb «Fer servir aquesta ubicació».
 */
export function GpsCapture({ onCaptured, disabled }: { onCaptured: (result: CapturedLocation) => void; disabled?: boolean }) {
  const [capturing, setCapturing] = useState(false);
  const [samples, setSamples] = useState<GeoSample[]>([]);
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState('');
  const stopRef = useRef<(() => void) | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const fix = useMemo(() => averageSamples(samples), [samples]);

  const stop = () => {
    stopRef.current?.(); stopRef.current = null;
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = null;
    setCapturing(false);
  };

  useEffect(() => stop, []);

  const finish = (result: AveragedFix | null) => {
    stop();
    if (result) onCaptured(describeFix(result));
    else setError('No s\'ha rebut cap lectura del GPS. Comproveu que la ubicació està activada i que l\'aplicació hi té permís.');
  };

  // Acaba sola quan la precisió és prou bona, o quan s'esgota el temps màxim.
  useEffect(() => {
    if (!capturing) return;
    if (isFixGoodEnough(fix) || elapsed >= MAX_SECONDS) finish(fix);
  }, [fix, elapsed, capturing]);

  function start() {
    setSamples([]); setElapsed(0); setError('');
    setCapturing(true);
    const started = Date.now();
    timerRef.current = setInterval(() => setElapsed(Math.floor((Date.now() - started) / 1000)), 1000);
    stopRef.current = watchPrecisePosition(
      (sample) => setSamples((current) => [...current, sample].slice(-MAX_SAMPLES)),
      (message) => { stop(); setError(message); },
    );
  }

  if (!canUseGeolocation()) return null;
  return (
    <div className="gps-capture">
      {!capturing ? (
        <div className="actions">
          <button type="button" className="btn btn--quiet" onClick={start} disabled={disabled}>Capturar la ubicació amb el GPS</button>
        </div>
      ) : (
        <div className="panel gps-capture__live" role="group" aria-label="Captura de la ubicació">
          <p className="gps-capture__status" role="status" aria-live="polite">
            {fix ? (
              <>
                <strong className={`gps-quality gps-quality--${fix.quality}`}>±{Math.round(fix.accuracy)} m · precisió {FIX_QUALITY_LABELS[fix.quality]}</strong>
                <span> · {fix.total === 1 ? '1 lectura' : `${fix.total} lectures`} · {clock(elapsed)}</span>
              </>
            ) : (
              <span>Cercant satèl·lits… {clock(elapsed)}</span>
            )}
          </p>
          <p className="field__hint">
            Mantingueu el mòbil quiet, a cel obert. Acaba sola en arribar a ±{TARGET_ACCURACY_M} m, o als {MAX_SECONDS} s amb la millor posició.
          </p>
          <div className="actions">
            <button type="button" className="btn" onClick={() => finish(fix)} disabled={!fix}>Fer servir aquesta ubicació</button>
            <button type="button" className="btn btn--quiet" onClick={stop}>Cancel·lar</button>
          </div>
        </div>
      )}
      {error && <p className="status status--error" role="alert">{error}</p>}
    </div>
  );
}

/** Coordenades enganxades des d'una altra aplicació (Google Maps, Organic Maps, OsmAnd, GPS Status…). */
export function CoordinatesPaste({ onCaptured, disabled }: { onCaptured: (result: CapturedLocation) => void; disabled?: boolean }) {
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  function apply() {
    const point = parseCoordinatesText(text);
    if (!point) {
      setError('No s\'han reconegut les coordenades. Enganxeu un enllaç de Google Maps, un enllaç «geo:», graus-minuts-segons (41°23\'06"N 2°10\'24"E) o dos números (41,3851; 2,1734).');
      return;
    }
    setError(''); setText('');
    onCaptured({ point, message: `Coordenades importades: ${point.latitude}, ${point.longitude}. Comproveu-les i deseu.`, warning: '' });
  }
  return (
    <details className="gps-paste">
      <summary>Enganxar coordenades d'una altra aplicació de GPS</summary>
      <p className="field__hint">
        Per a més precisió podeu fer servir una aplicació de GPS dedicada (que fa la mitjana de moltes lectures) i
        compartir-ne la posició: enllaç de Google Maps, enllaç «geo:» (Organic Maps, OsmAnd, GPS Status…),
        graus-minuts-segons o latitud i longitud.
      </p>
      <div className="gps-paste__row">
        <label className="visually-hidden" htmlFor="gps-paste-input">Coordenades o enllaç</label>
        <input id="gps-paste-input" value={text} onChange={(e) => setText(e.target.value)} placeholder="geo:41.3851,2.1734 · https://maps.google.com/… · 41°23'06&quot;N 2°10'24&quot;E" autoComplete="off" disabled={disabled}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); apply(); } }} />
        <button type="button" className="btn btn--quiet" onClick={apply} disabled={disabled || !text.trim()}>Aplicar</button>
      </div>
      {error && <p className="status status--error" role="alert">{error}</p>}
    </details>
  );
}
