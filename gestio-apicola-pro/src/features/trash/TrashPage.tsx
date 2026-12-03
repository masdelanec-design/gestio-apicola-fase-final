import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useCatalog } from '../../app/useCatalog';
import { usePhotos } from '../../app/usePhotos';
import { describeError } from '../../domain/errors';
import { WORKER_ROLE_LABELS } from '../../domain/permissions';
import { PageHeader } from '../../ui/PageHeader';

const dateTime = new Intl.DateTimeFormat('ca', { dateStyle: 'medium', timeStyle: 'short' });

export function TrashPage() {
  const catalog = useCatalog();
  const photos = usePhotos();
  const trash = useLiveQuery(() => catalog.listTrash(), [catalog]);
  const trashPhotos = useLiveQuery(() => photos.listTrashPhotos(), [photos]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function restore(task: () => Promise<unknown>) {
    setBusy(true); setError('');
    try { await task(); } catch (e) { setError(describeError(e)); } finally { setBusy(false); }
  }

  const empty = trash && trash.apiaries.length === 0 && trash.hives.length === 0 && trash.queens.length === 0
    && trash.treatments.length === 0 && trash.feedings.length === 0 && trash.harvests.length === 0 && trash.reproductions.length === 0
    && trash.workers.length === 0 && (trashPhotos?.length ?? 0) === 0;
  return (
    <>
      <PageHeader title="Paperera" subtitle="Els registres eliminats es conserven amb tot el seu historial i es poden restaurar." />
      {error && <p className="form__alert" role="alert">{error}</p>}
      {trash === undefined && <p className="muted" role="status">Carregant…</p>}
      {empty && <p className="muted">La paperera és buida.</p>}
      {trash && trash.apiaries.length > 0 && (
        <section className="section" aria-labelledby="h-t-apiaries">
          <h2 id="h-t-apiaries">Apiaris</h2>
          <ul className="module-list">
            {trash.apiaries.map((a) => (
              <li key={a.id} className="row">
                <span>{a.name}<small className="muted block">Eliminat el {dateTime.format(new Date(a.deletedAt!))}</small></span>
                <button type="button" className="btn btn--quiet" disabled={busy} onClick={() => restore(() => catalog.restoreApiary(a.id))} aria-label={`Restaurar l'apiari ${a.name}`}>Restaurar</button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {trash && trash.hives.length > 0 && (
        <section className="section" aria-labelledby="h-t-hives">
          <h2 id="h-t-hives">Ruscos</h2>
          <ul className="module-list">
            {trash.hives.map(({ hive, apiaryName }) => (
              <li key={hive.id} className="row">
                <span>{hive.code}<small className="muted block">{apiaryName ?? 'Sense apiari'} · eliminat el {dateTime.format(new Date(hive.deletedAt!))}</small></span>
                <button type="button" className="btn btn--quiet" disabled={busy} onClick={() => restore(() => catalog.restoreHive(hive.id))} aria-label={`Restaurar el rusc ${hive.code}`}>Restaurar</button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {trash && trash.queens.length > 0 && (
        <section className="section" aria-labelledby="h-t-queens">
          <h2 id="h-t-queens">Reines</h2>
          <ul className="module-list">
            {trash.queens.map(({ queen, hiveCode }) => (
              <li key={queen.id} className="row">
                <span>{queen.identifier || `Reina ${queen.id.slice(0, 8)}`}<small className="muted block">{hiveCode ? `Rusc ${hiveCode}` : 'Rusc desconegut'} · eliminada el {dateTime.format(new Date(queen.deletedAt!))}</small></span>
                <button type="button" className="btn btn--quiet" disabled={busy} onClick={() => restore(() => catalog.restoreQueen(queen.id))} aria-label={`Restaurar la reina ${queen.identifier || queen.id.slice(0, 8)}`}>Restaurar</button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {trash && trash.treatments.length > 0 && (
        <section className="section" aria-labelledby="h-t-treatments">
          <h2 id="h-t-treatments">Tractaments</h2>
          <ul className="module-list">
            {trash.treatments.map(({ treatment, hiveCode }) => (
              <li key={treatment.id} className="row">
                <span>{treatment.product}<small className="muted block">{hiveCode ? `Rusc ${hiveCode}` : 'Rusc desconegut'} · {treatment.appliedOn} · eliminat el {dateTime.format(new Date(treatment.deletedAt!))}</small></span>
                <button type="button" className="btn btn--quiet" disabled={busy} onClick={() => restore(() => catalog.restoreTreatment(treatment.id))} aria-label={`Restaurar el tractament ${treatment.product}`}>Restaurar</button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {trash && trash.feedings.length > 0 && (
        <section className="section" aria-labelledby="h-t-feedings">
          <h2 id="h-t-feedings">Alimentacions</h2>
          <ul className="module-list">
            {trash.feedings.map(({ feeding, hiveCode }) => (
              <li key={feeding.id} className="row">
                <span>Alimentació del {feeding.fedOn}<small className="muted block">{hiveCode ? `Rusc ${hiveCode}` : 'Rusc desconegut'} · eliminada el {dateTime.format(new Date(feeding.deletedAt!))}</small></span>
                <button type="button" className="btn btn--quiet" disabled={busy} onClick={() => restore(() => catalog.restoreFeeding(feeding.id))} aria-label="Restaurar l'alimentació">Restaurar</button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {trash && trash.harvests.length > 0 && (
        <section className="section" aria-labelledby="h-t-harvests">
          <h2 id="h-t-harvests">Collites</h2>
          <ul className="module-list">
            {trash.harvests.map(({ harvest, apiaryName }) => (
              <li key={harvest.id} className="row">
                <span>{harvest.quantity} {harvest.unit}<small className="muted block">{apiaryName ? `Apiari ${apiaryName}` : 'Apiari desconegut'} · {harvest.harvestedOn} · eliminada el {dateTime.format(new Date(harvest.deletedAt!))}</small></span>
                <button type="button" className="btn btn--quiet" disabled={busy} onClick={() => restore(() => catalog.restoreHarvest(harvest.id))} aria-label="Restaurar la collita">Restaurar</button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {trash && trash.reproductions.length > 0 && (
        <section className="section" aria-labelledby="h-t-reproductions">
          <h2 id="h-t-reproductions">Divisions</h2>
          <ul className="module-list">
            {trash.reproductions.map(({ reproduction, sourceCode, destinationCode }) => (
              <li key={reproduction.id} className="row">
                <span>Divisió del {reproduction.performedOn}<small className="muted block">{sourceCode ? `De ${sourceCode}` : 'Origen desconegut'} → {destinationCode ?? 'Destinació desconeguda'} · eliminada el {dateTime.format(new Date(reproduction.deletedAt!))}</small></span>
                <button type="button" className="btn btn--quiet" disabled={busy} onClick={() => restore(() => catalog.restoreReproduction(reproduction.id))} aria-label="Restaurar la divisió">Restaurar</button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {trash && trash.workers.length > 0 && (
        <section className="section" aria-labelledby="h-t-workers">
          <h2 id="h-t-workers">Treballadors</h2>
          <ul className="module-list">
            {trash.workers.map((worker) => (
              <li key={worker.id} className="row">
                <span>{worker.name}<small className="muted block">{WORKER_ROLE_LABELS[worker.role]} · eliminat el {dateTime.format(new Date(worker.deletedAt!))}</small></span>
                <button type="button" className="btn btn--quiet" disabled={busy} onClick={() => restore(() => catalog.restoreWorker(worker.id))} aria-label={`Restaurar el treballador ${worker.name}`}>Restaurar</button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {trashPhotos && trashPhotos.length > 0 && (
        <section className="section" aria-labelledby="h-t-photos">
          <h2 id="h-t-photos">Fotografies</h2>
          <ul className="module-list">
            {trashPhotos.map(({ photo, targetLabel }) => (
              <li key={photo.id} className="row">
                <span>Fotografia del {photo.capturedOn}<small className="muted block">{targetLabel ?? 'Registre desconegut'} · eliminada el {dateTime.format(new Date(photo.deletedAt!))}</small></span>
                <button type="button" className="btn btn--quiet" disabled={busy} onClick={() => restore(() => photos.restorePhoto(photo.id))} aria-label={`Restaurar la fotografia del ${photo.capturedOn}`}>Restaurar</button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
