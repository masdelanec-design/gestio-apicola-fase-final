import { useCallback, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useCatalog } from '../../app/useCatalog';
import { useCan } from '../../app/useSession';
import { KIND_LABELS, STATUS_LABELS, STRENGTH_LABELS } from '../../domain/colony';
import { describeError } from '../../domain/errors';
import type { UUID } from '../../domain/types';
import { formatDay } from '../../domain/text';
import { ConfirmPanel } from '../../ui/ConfirmPanel';
import { Field } from '../../ui/Field';
import { HistoryList } from '../../ui/HistoryList';
import { PageHeader } from '../../ui/PageHeader';
import { StrengthHex } from '../../ui/StrengthHex';
import { PhotoGallery } from '../shared/PhotoGallery';

export function HiveDetailPage() {
  const { id = '' } = useParams();
  const catalog = useCatalog();
  const can = useCan();
  const navigate = useNavigate();
  const loaded = useLiveQuery(async () => {
    const hive = await catalog.getHive(id);
    const apiary = hive?.apiaryId ? await catalog.getApiary(hive.apiaryId) : undefined;
    return { hive, apiary };
  }, [id, catalog]);
  const apiaries = useLiveQuery(() => catalog.listActiveApiaries(), [catalog]);
  const history = useLiveQuery(() => catalog.hiveHistory(id), [id, catalog]);
  const workers = useLiveQuery(() => catalog.listWorkers({ includeInactive: true, includeDeleted: true }), [catalog]);
  const [panel, setPanel] = useState<'none' | 'move' | 'delete'>('none');
  const [destination, setDestination] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  const authorName = useCallback(
    (authorId: UUID) => workers?.find((worker) => worker.id === authorId)?.name,
    [workers],
  );

  if (!loaded) return <p className="muted" role="status">Carregant…</p>;
  const { hive, apiary } = loaded;
  if (!hive) return <><PageHeader title="Rusc no trobat" /><p><Link to="/ruscos" className="btn">Tornar als ruscos</Link></p></>;

  const target = destination ?? hive.apiaryId ?? '';

  async function run(task: () => Promise<void>) {
    setBusy(true); setNotice(null);
    try { await task(); } catch (e) { setNotice({ kind: 'error', text: describeError(e) }); } finally { setBusy(false); }
  }

  const onMove = () => run(async () => {
    const moved = await catalog.moveHive(id, target || null, hive!.version);
    const name = apiaries?.find((a) => a.id === moved.apiaryId)?.name;
    setPanel('none'); setDestination(null);
    setNotice({ kind: 'ok', text: name ? `Rusc traslladat a «${name}». L'historial es conserva.` : 'Rusc deixat sense apiari. L\'historial es conserva.' });
  });

  const onDelete = () => run(async () => {
    await catalog.removeHive(id, hive!.version);
    navigate('/ruscos');
  });

  return (
    <>
      <PageHeader title={`${KIND_LABELS[hive.kind]} ${hive.code}`} subtitle={apiary ? `Apiari ${apiary.name}` : 'Sense apiari'} />
      {hive.deletedAt && (
        <aside className="notice"><h2>Aquest rusc és a la paperera</h2><p>Es pot restaurar des de la paperera.</p><Link to="/paperera" className="btn">Anar a la paperera</Link></aside>
      )}
      {!hive.deletedAt && (
        <div className="actions">
          {can('manage_inventory') && (
            <>
              <Link to={`/ruscos/${id}/editar`} className="btn">Editar</Link>
              <button type="button" className="btn btn--quiet" onClick={() => setPanel(panel === 'move' ? 'none' : 'move')}>Traslladar</button>
              <button type="button" className="btn btn--quiet" onClick={() => setPanel('delete')}>Enviar a la paperera</button>
            </>
          )}
          {can('field_write') && (
            <>
              <Link to={`/reines?rusc=${id}`} className="btn btn--quiet">Gestió de reines</Link>
              <Link to={`/tractaments?rusc=${id}`} className="btn btn--quiet">Tractaments</Link>
              <Link to={`/alimentacio?rusc=${id}`} className="btn btn--quiet">Alimentació</Link>
              <Link to={`/reproduccio?rusc=${id}`} className="btn btn--quiet">Divisions</Link>
            </>
          )}
        </div>
      )}
      {notice && <p className={`status status--${notice.kind}`} role={notice.kind === 'error' ? 'alert' : 'status'}>{notice.text}</p>}

      {panel === 'move' && (
        <section className="panel move-panel" aria-label="Traslladar el rusc">
          <Field label="Apiari de destinació">
            {(p) => (
              <select {...p} value={target} onChange={(e) => setDestination(e.target.value)}>
                <option value="">Sense apiari</option>
                {apiaries?.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
            )}
          </Field>
          <div className="actions">
            <button type="button" className="btn" onClick={onMove} disabled={busy || target === (hive.apiaryId ?? '')}>Traslladar</button>
            <button type="button" className="btn btn--quiet" onClick={() => setPanel('none')}>Cancel·lar</button>
          </div>
        </section>
      )}
      {panel === 'delete' && (
        <ConfirmPanel title="Enviar el rusc a la paperera?" confirmLabel="Enviar a la paperera" busy={busy} onConfirm={onDelete} onCancel={() => setPanel('none')}>
          Es pot restaurar des de la paperera i conserva tot el seu historial.
        </ConfirmPanel>
      )}

      <section className="section" aria-labelledby="h-info">
        <h2 id="h-info">Fitxa</h2>
        <dl className="panel facts">
          <div><dt>Força</dt><dd className="with-hex"><StrengthHex strength={hive.strength} size={28} />{STRENGTH_LABELS[hive.strength]}</dd></div>
          <div><dt>Estat</dt><dd>{STATUS_LABELS[hive.status]}</dd></div>
          <div><dt>Tipus</dt><dd>{KIND_LABELS[hive.kind]}</dd></div>
          <div><dt>Apiari</dt><dd>{apiary ? <Link to={`/apiaris/${apiary.id}`}>{apiary.name}</Link> : 'Sense apiari'}</dd></div>
          <div><dt>Origen</dt><dd>{hive.origin || '—'}</dd></div>
          <div><dt>Data d'alta</dt><dd>{formatDay(hive.registeredOn)}</dd></div>
          <div><dt>Codi QR</dt><dd>{hive.qrCode ?? '—'}</dd></div>
          <div><dt>Observacions</dt><dd className="prewrap">{hive.notes || '—'}</dd></div>
        </dl>
      </section>

      <section className="section" aria-labelledby="h-photos">
        <h2 id="h-photos">Fotografies</h2>
        <PhotoGallery kind="hive" targetId={id} canManage={!hive.deletedAt && can('manage_inventory')} />
      </section>

      <section className="section" aria-labelledby="h-history">
        <h2 id="h-history">Historial complet</h2>
        <p className="muted">Canvis del rusc i esdeveniments de les seves reines, tractaments, alimentacions, divisions i fotografies.</p>
        <HistoryList items={history} showSubject authorName={authorName} />
      </section>
    </>
  );
}
