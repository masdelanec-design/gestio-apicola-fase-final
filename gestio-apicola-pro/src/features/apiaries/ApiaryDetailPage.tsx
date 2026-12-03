import { useCallback, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useCatalog } from '../../app/useCatalog';
import { useCan } from '../../app/useSession';
import { useFieldService } from '../../app/useFieldService';
import { describeError } from '../../domain/errors';
import { navigationHref } from '../../platform/navigation';
import { QUEEN_COLOR_LABELS, type UUID } from '../../domain/types';
import { formatDay, plural } from '../../domain/text';
import { ConfirmPanel } from '../../ui/ConfirmPanel';
import { HistoryList } from '../../ui/HistoryList';
import { PageHeader } from '../../ui/PageHeader';
import { QueenColorDot } from '../../ui/QueenColorDot';
import { StrengthHex } from '../../ui/StrengthHex';
import { KIND_LABELS, STRENGTH_LABELS } from '../../domain/colony';
import { PhotoGallery } from '../shared/PhotoGallery';
import { apiaryLatestTexts } from './apiaryLatest';

const PREVIEW = 10;

export function ApiaryDetailPage() {
  const { id = '' } = useParams();
  const catalog = useCatalog();
  const field = useFieldService();
  const can = useCan();
  const navigate = useNavigate();
  const loaded = useLiveQuery(async () => {
    const apiary = await catalog.getApiary(id);
    const rows = apiary ? (await catalog.listHives()).filter((r) => r.hive.apiaryId === id) : [];
    return { apiary, rows };
  }, [id, catalog]);
  const history = useLiveQuery(() => catalog.apiaryHistory(id), [id, catalog]);
  const queensByHive = useLiveQuery(() => catalog.activeQueensByHive(), [catalog]);
  const inspections = useLiveQuery(() => field.listInspections(id), [id, field]);
  const latest = useLiveQuery(() => catalog.latestActivityByApiary(), [catalog]);
  const incidents = useLiveQuery(() => field.listIncidents({ apiaryId: id }), [id, field]);
  const workers = useLiveQuery(() => catalog.listWorkers({ includeInactive: true, includeDeleted: true }), [catalog]);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const authorName = useCallback(
    (authorId: UUID) => workers?.find((worker) => worker.id === authorId)?.name,
    [workers],
  );

  if (!loaded) return <p className="muted" role="status">Carregant…</p>;
  const { apiary, rows } = loaded;
  if (!apiary) return <><PageHeader title="Apiari no trobat" /><p><Link to="/apiaris" className="btn">Tornar als apiaris</Link></p></>;

  const active = rows.filter((r) => r.hive.status === 'active');
  const hives = active.filter((r) => r.hive.kind === 'hive').length;
  const nuclei = active.length - hives;
  const responsible = workers?.find((worker) => worker.id === apiary.responsibleWorkerId)?.name ?? apiary.manager;

  async function onDelete() {
    setBusy(true); setError('');
    try {
      await catalog.removeApiary(id, apiary!.version);
      navigate('/apiaris');
    } catch (e) {
      setError(describeError(e)); setConfirming(false); setBusy(false);
    }
  }

  return (
    <>
      <PageHeader title={apiary.name} subtitle={`${plural(hives, 'rusc', 'ruscos')} · ${plural(nuclei, 'nucli', 'nuclis')}`} />
      {apiary.deletedAt && (
        <aside className="notice"><h2>Aquest apiari és a la paperera</h2><p>Es pot restaurar des de la paperera.</p><Link to="/paperera" className="btn">Anar a la paperera</Link></aside>
      )}
      {!apiary.deletedAt && can('manage_inventory') && (
        <div className="actions">
          <Link to={`/apiaris/${id}/editar`} className="btn">Editar</Link>
          <Link to={`/ruscos/nou?apiari=${id}`} className="btn btn--quiet">Afegir ruscos</Link>
          <button type="button" className="btn btn--quiet" onClick={() => setConfirming(true)}>Enviar a la paperera</button>
        </div>
      )}
      {error && <p className="form__alert" role="alert">{error}</p>}
      {confirming && (
        <ConfirmPanel title="Enviar l'apiari a la paperera?" confirmLabel="Enviar a la paperera" busy={busy} onConfirm={onDelete} onCancel={() => setConfirming(false)}>
          Es pot restaurar des de la paperera. Si té ruscos actius, primer s'han de traslladar o eliminar.
        </ConfirmPanel>
      )}

      <section className="section" aria-labelledby="h-info">
        <h2 id="h-info">Dades</h2>
        <dl className="panel facts">
          <div>
            <dt>Ubicació</dt>
            <dd>
              {apiary.latitude !== null ? (
                <>
                  {apiary.latitude}, {apiary.longitude}{' '}
                  <Link to={`/mapa?apiari=${id}`}>Veure al mapa</Link>
                  {' '}
                  <a href={navigationHref({ latitude: apiary.latitude, longitude: apiary.longitude! }, apiary.name)} target="_blank" rel="noreferrer">Navegar-hi</a>
                </>
              ) : (
                <>
                  Sense coordenades <Link to={`/apiaris/${id}/editar`}>Afegir la ubicació</Link>
                </>
              )}
            </dd>
          </div>
          <div><dt>Responsable</dt><dd>{responsible || '—'}</dd></div>
          <div><dt>Data d'alta</dt><dd>{formatDay(apiary.registeredOn)}</dd></div>
          {latest && (() => {
            const last = apiaryLatestTexts(latest.get(id));
            return (
              <>
                <div><dt>Últim tractament</dt><dd>{last.treatment}</dd></div>
                <div><dt>Última alimentació</dt><dd>{last.feeding}</dd></div>
                <div><dt>Última visita</dt><dd>{last.inspection}</dd></div>
              </>
            );
          })()}
          <div><dt>Observacions</dt><dd className="prewrap">{apiary.notes || '—'}</dd></div>
        </dl>
      </section>

      <section className="section" aria-labelledby="h-photos">
        <h2 id="h-photos">Fotografies</h2>
        <PhotoGallery kind="apiary" targetId={id} canManage={!apiary.deletedAt && can('manage_inventory')} />
      </section>

      <section className="section" aria-labelledby="h-hives">
        <h2 id="h-hives">Ruscos i nuclis</h2>
        {rows.length === 0 ? <p className="muted">Aquest apiari no té cap rusc.</p> : (
          <>
            <ul className="module-list">
              {rows.slice(0, PREVIEW).map(({ hive }) => (
                <li key={hive.id}>
                  <Link to={`/ruscos/${hive.id}`} className="module-link">
                    <StrengthHex strength={hive.strength} size={32} />
                    {queensByHive && (() => {
                      const q = queensByHive.get(hive.id);
                      return q && q.color !== 'none' ? <QueenColorDot color={q.color} label={QUEEN_COLOR_LABELS[q.color]} size={16} /> : null;
                    })()}
                    <span className="module-link__text">{hive.code}<small>{KIND_LABELS[hive.kind]} · {STRENGTH_LABELS[hive.strength]}</small></span>
                  </Link>
                </li>
              ))}
            </ul>
            {rows.length > PREVIEW && <p className="actions"><Link to={`/ruscos?apiari=${id}`} className="btn btn--quiet">Veure els {rows.length} ruscos</Link></p>}
          </>
        )}
      </section>

      <section className="section" aria-labelledby="h-field">
        <h2 id="h-field">Seguiment de l’apiari</h2>
        <div className="actions">
          <Link className="btn" to={`/revisions?apiari=${id}`}>Registrar revisió</Link>
          <Link className="btn btn--quiet" to={`/incidencies?apiari=${id}`}>Registrar incidència</Link>
        </div>
        <div className="panel facts">
          <div><dt>Revisions registrades</dt><dd>{inspections?.length ?? '—'}</dd></div>
          <div><dt>Incidències obertes</dt><dd>{incidents?.filter(x => x.status !== 'resolved').length ?? '—'}</dd></div>
        </div>
        <h3>Últimes revisions</h3>
        {!inspections ? <p className="muted">Carregant…</p> : inspections.length === 0 ? <p className="muted">Encara no hi ha revisions.</p> : inspections.slice(0, 5).map(r => <p key={r.id}>{new Date(r.inspectedAt).toLocaleDateString('ca-ES')} · {r.workPerformed || r.observations || 'Visita registrada'}</p>)}
        <h3>Últimes incidències</h3>
        {!incidents ? <p className="muted">Carregant…</p> : incidents.length === 0 ? <p className="muted">No hi ha incidències.</p> : incidents.slice(0, 5).map(r => <p key={r.id}><Link to={`/incidencies?apiari=${id}`}>{r.title}</Link> · {r.status === 'resolved' ? 'Resolta' : r.status === 'in_progress' ? 'En curs' : 'Oberta'}</p>)}
      </section>

      <section className="section" aria-labelledby="h-history">
        <h2 id="h-history">Historial d'activitat</h2>
        <HistoryList items={history} showSubject authorName={authorName} />
      </section>
    </>
  );
}
