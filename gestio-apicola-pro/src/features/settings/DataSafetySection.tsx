import { useRef, useState, type ChangeEvent } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useDevice } from '../../app/DeviceContext';
import { useCan } from '../../app/useSession';
import { BackupError, describeError } from '../../domain/errors';
import { canDownloadFiles, downloadBinaryFile } from '../../platform/files';
import * as safety from '../../services/safetyService';

const dateTime = new Intl.DateTimeFormat('ca', { dateStyle: 'medium', timeStyle: 'short' });
const when = (iso: string) => dateTime.format(new Date(iso));
const describeCounts = (c: safety.DataCounts) => `${c.apiaries} apiaris, ${c.hives} ruscos, ${c.changeLog} canvis, ${c.inspections ?? 0} revisions i ${c.incidents ?? 0} incidències, ${c.queens ?? 0} reines, ${c.treatments ?? 0} tractaments, ${c.feedings ?? 0} alimentacions, ${c.harvests ?? 0} collites i ${c.reproductions ?? 0} divisions, ${c.workers ?? 0} treballadors i ${c.photos ?? 0} fotografies`;

interface Notice { kind: 'ok' | 'error'; text: string; details?: string[] }

export function DataSafetySection() {
  const { deviceId } = useDevice();
  const can = useCan();
  const canSafety = can('data_safety');
  const fileInput = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [pending, setPending] = useState<safety.RestorePreview | null>(null);
  const [report, setReport] = useState<safety.IntegrityReport | null>(null);
  const counts = useLiveQuery(() => safety.getDataCounts(), []);
  const operations = useLiveQuery(() => safety.listOperations(10), []);
  const snapshots = useLiveQuery(() => safety.listSnapshots(), []);
  const canDownload = canDownloadFiles();

  async function run(task: () => Promise<void>) {
    setBusy(true);
    setNotice(null);
    try {
      await task();
    } catch (error) {
      setNotice({ kind: 'error', text: describeError(error), details: error instanceof BackupError ? error.details : undefined });
    } finally {
      setBusy(false);
    }
  }

  const onBackup = () => run(async () => {
    const { filename, bytes } = await safety.exportBackup(deviceId);
    await downloadBinaryFile(filename, bytes);
    setNotice({ kind: 'ok', text: `Còpia creada: ${filename}. Guarda-la fora d'aquest dispositiu.` });
  });

  const onFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (file) void run(async () => { setPending(await safety.previewBackupBytes(new Uint8Array(await file.arrayBuffer()))); });
  };

  const onSnapshot = (id: string) => run(async () => { setPending(await safety.previewSnapshot(id, deviceId)); });

  const onConfirm = () => run(async () => {
    if (!pending) return;
    await safety.applyBackup(pending.backup);
    setPending(null);
    setReport(null);
    setNotice({ kind: 'ok', text: 'Còpia restaurada. L\'estat anterior s\'ha guardat com a còpia automàtica.' });
  });

  const onCheck = () => run(async () => { setReport(await safety.runIntegrityCheck()); });

  return (
    <>
      <section className="section" aria-labelledby="h-data">
        <h2 id="h-data">Dades i còpies de seguretat</h2>
        <dl className="panel facts">
          <div><dt>Registres guardats</dt><dd>{counts ? describeCounts(counts) : 'Comprovant…'}</dd></div>
        </dl>
        <div className="actions">
          {canSafety ? (
            <>
              <button type="button" className="btn" onClick={onBackup} disabled={busy || !canDownload}>Crear còpia de seguretat</button>
              <button type="button" className="btn btn--quiet" onClick={() => fileInput.current?.click()} disabled={busy}>Restaurar des d'un fitxer…</button>
              <input ref={fileInput} type="file" accept=".zip,.json,application/zip,application/json" hidden aria-label="Fitxer de còpia de seguretat" onChange={onFile} />
            </>
          ) : (
            <p className="muted">Només el propietari o l'encarregat poden crear còpies, restaurar-les i comprovar la integritat.</p>
          )}
        </div>
        {!canDownload && <p className="status">La descàrrega de còpies no està disponible en aquesta versió allotjada: feu servir l'app al navegador o l'aplicació Android.</p>}
        {notice && (
          <div role="status" className={`status status--${notice.kind}`}>
            <p>{notice.text}</p>
            {notice.details && notice.details.length > 0 && <ul className="detail-list">{notice.details.map((d, i) => <li key={i}>{d}</li>)}</ul>}
          </div>
        )}
        {pending && (
          <aside className="notice notice--danger" aria-labelledby="h-restore">
            <h2 id="h-restore">Restaurar aquesta còpia?</h2>
            <p>
              Còpia del {when(pending.backup.createdAt)}: {describeCounts(pending.backup.counts)}.
              Se substituiran les dades actuals ({describeCounts(pending.current)}). Abans es guardarà una còpia automàtica de l'estat actual.
            </p>
            <div className="actions">
              <button type="button" className="btn btn--danger" onClick={onConfirm} disabled={busy}>Restaurar i substituir</button>
              <button type="button" className="btn btn--quiet" onClick={() => setPending(null)} disabled={busy}>Cancel·lar</button>
            </div>
          </aside>
        )}
      </section>

      {snapshots && snapshots.length > 0 && (
        <section className="section" aria-labelledby="h-snap">
          <h2 id="h-snap">Còpies automàtiques</h2>
          <ul className="module-list">
            {snapshots.map((s) => (
              <li key={s.id} className="row">
                <span>{when(s.createdAt)}<small className="muted block">{describeCounts(s.counts as safety.DataCounts)}</small></span>
                <button type="button" className="btn btn--quiet" onClick={() => onSnapshot(s.id)} disabled={busy || !canSafety}>Restaurar</button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="section" aria-labelledby="h-integrity">
        <h2 id="h-integrity">Integritat de les dades</h2>
        <div className="actions">
          {canSafety
            ? <button type="button" className="btn btn--quiet" onClick={onCheck} disabled={busy}>Comprovar integritat</button>
            : <p className="muted">La comprovació d'integritat requereix el rol de propietari o encarregat.</p>}
        </div>
        {report && (
          <div className="status" role="status">
            <p>
              {report.issues.length === 0 ? 'Cap problema detectat' : `${report.issues.length} problemes detectats`}
              {' '}({report.checked.apiaries} apiaris, {report.checked.hives} ruscos, {report.checked.changes} canvis, {report.checked.queens} reines, {report.checked.treatments} tractaments, {report.checked.feedings} alimentacions, {report.checked.harvests} collites, {report.checked.reproductions} divisions, {report.checked.workers} treballadors i {report.checked.photos} fotografies revisats). No s'ha modificat res.
            </p>
            {report.issues.length > 0 && <ul className="detail-list">{report.issues.map((i, n) => <li key={n}>{i.message}</li>)}</ul>}
          </div>
        )}
      </section>

      <section className="section" aria-labelledby="h-log">
        <h2 id="h-log">Registre d'operacions</h2>
        {operations === undefined ? <p className="muted">Carregant…</p> : operations.length === 0 ? (
          <p className="muted">Encara no hi ha operacions registrades.</p>
        ) : (
          <ol className="log panel">
            {operations.map((o) => (
              <li key={o.id}><time dateTime={o.at}>{when(o.at)}</time><span>{o.summary}</span></li>
            ))}
          </ol>
        )}
      </section>
    </>
  );
}
