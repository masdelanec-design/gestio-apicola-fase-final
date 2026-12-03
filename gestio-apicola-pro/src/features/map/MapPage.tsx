import { useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useCatalog } from '../../app/useCatalog';
import type { Apiary } from '../../domain/types';
import { formatCoordinate, plural } from '../../domain/text';
import { formatKm, haversineKm, projectPoints } from '../../domain/geo';
import { navigationHref } from '../../platform/navigation';
import { Icon } from '../../ui/Icon';
import { PageHeader } from '../../ui/PageHeader';

/**
 * Mapa dels apiaris (Fase 8), totalment fora de línia: cap tessel·la ni connexió. Les posicions
 * es calculen de les coordenades guardades (projecció rectangular amb correcció de latitud).
 * Els marcadors obren la fitxa de l'apiari; la navegació externa és un enllaç que cal connexió.
 */
export function MapPage() {
  const catalog = useCatalog();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const focusId = params.get('apiari');
  const apiaries = useLiveQuery(() => catalog.listActiveApiaries(), [catalog]);

  const { placed, withoutCoords } = useMemo(() => {
    const withCoords: Apiary[] = [];
    const missing: Apiary[] = [];
    for (const apiary of apiaries ?? []) {
      (apiary.latitude !== null && apiary.longitude !== null ? withCoords : missing).push(apiary);
    }
    const positions = projectPoints(withCoords.map((a) => ({ latitude: a.latitude!, longitude: a.longitude! })));
    return {
      placed: withCoords.map((apiary, i) => ({ apiary, x: positions[i].x, y: positions[i].y })),
      withoutCoords: missing,
    };
  }, [apiaries]);

  const focused = placed.find(({ apiary }) => apiary.id === focusId)?.apiary ?? null;
  const focusedPoint = focused && focused.latitude !== null && focused.longitude !== null
    ? { latitude: focused.latitude, longitude: focused.longitude }
    : null;
  const nearest = focusedPoint && placed.length > 1
    ? placed
        .filter(({ apiary }) => apiary.id !== focused?.id)
        .map(({ apiary }) => ({ apiary, km: haversineKm(focusedPoint, { latitude: apiary.latitude!, longitude: apiary.longitude! }) }))
        .sort((a, b) => a.km - b.km)[0]
    : null;

  return (
    <>
      <PageHeader title="Mapa" subtitle={apiaries ? `${plural(placed.length, 'apiari ubicat', 'apiaris ubicats')} de ${apiaries.length}` : undefined} />
      <p className="muted">Les posicions surten de les coordenades de cada apiari; el mapa funciona sense connexió. La navegació externa s'obre amb el navegador (cal connexió).</p>

      {apiaries === undefined ? <p className="muted" role="status">Carregant…</p> : placed.length === 0 ? (
        <p className="muted">Cap apiari té coordenades encara. Obriu-ne la fitxa, editeu-lo i poseu la ubicació (amb el GPS o a mà).</p>
      ) : (
        <>
          <div className="map-frame" role="img" aria-label={`Mapa amb ${placed.length} apiaris ubicats`}>
            <svg className="map-grid" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
              {Array.from({ length: 9 }, (_, i) => (i + 1) * 10).flatMap((line) => [
                <line key={`v${line}`} x1={line} y1="0" x2={line} y2="100" />,
                <line key={`h${line}`} x1="0" y1={line} x2="100" y2={line} />,
              ])}
            </svg>
            {placed.map(({ apiary, x, y }) => (
              <button
                key={apiary.id}
                type="button"
                className={`map-marker${apiary.id === focusId ? ' is-focused' : ''}`}
                style={{ left: `${x * 100}%`, top: `${y * 100}%` }}
                aria-label={`Apiari ${apiary.name} (${formatCoordinate(apiary.latitude)}, ${formatCoordinate(apiary.longitude)})`}
                title={`Apiari ${apiary.name}`}
                onClick={() => navigate(`/apiaris/${apiary.id}`)}
              >
                <Icon name="apiary" size={22} />
                <span>{apiary.name}</span>
              </button>
            ))}
          </div>
          {focused && (
            <p className="status" role="status">
              Apiari «{focused.name}» destacat al mapa.
              {nearest && ` El més proper és «${nearest.apiary.name}» a ${formatKm(nearest.km)}.`}
            </p>
          )}

          <section className="section" aria-labelledby="h-map-list">
            <h2 id="h-map-list">Apiaris amb ubicació</h2>
            <ul className="module-list">
              {placed.map(({ apiary }) => (
                <li key={apiary.id} className="row">
                  <span>
                    <Link to={`/apiaris/${apiary.id}`}>{apiary.name}</Link>
                    <small className="muted block">{formatCoordinate(apiary.latitude)}, {formatCoordinate(apiary.longitude)}</small>
                  </span>
                  <a className="btn btn--quiet" href={navigationHref({ latitude: apiary.latitude!, longitude: apiary.longitude! }, apiary.name)} target="_blank" rel="noreferrer">Navegar-hi</a>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}

      {withoutCoords.length > 0 && (
        <section className="section" aria-labelledby="h-map-missing">
          <h2 id="h-map-missing">Sense coordenades</h2>
          <ul className="module-list">
            {withoutCoords.map((apiary) => (
              <li key={apiary.id} className="row">
                <span>{apiary.name}<small className="muted block">Obriu «Editar» per afegir la ubicació amb el GPS.</small></span>
                <Link className="btn btn--quiet" to={`/apiaris/${apiary.id}/editar`}>Afegir ubicació</Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
