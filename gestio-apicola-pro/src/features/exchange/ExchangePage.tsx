import { useRef, useState, type ChangeEvent } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useDevice } from '../../app/DeviceContext';
import { useCan } from '../../app/useSession';
import type { BackupFile, DataCounts, BackupTable } from '../../data/backup';
import { BackupError, describeError } from '../../domain/errors';
import { canDownloadFiles, downloadBinaryFile } from '../../platform/files';
import * as exchange from '../../services/exchangeService';
import { Field } from '../../ui/Field';
import { PageHeader } from '../../ui/PageHeader';
import { Segmented } from '../../ui/Segmented';

const dateTime = new Intl.DateTimeFormat('ca', { dateStyle: 'medium', timeStyle: 'short' });
const when = (iso: string) => dateTime.format(new Date(iso));
const shortDevice = (id: string) => id.slice(0, 8);

const TABLE_LABELS: Record<BackupTable, string> = {
  apiaries: 'apiaris', hives: 'ruscos', changeLog: 'canvis', inspections: 'revisions', incidents: 'incidències',
  queens: 'reines', treatments: 'tractaments', feedings: 'alimentacions', harvests: 'collites',
  reproductions: 'divisions', workers: 'treballadors', photos: 'fotografies',
};

const describeCounts = (counts: DataCounts): string => {
  const parts = (Object.keys(TABLE_LABELS) as BackupTable[]).filter((t) => t !== 'changeLog' && counts[t] > 0)
    .map((t) => `${counts[t]} ${TABLE_LABELS[t]}`);
  return parts.length > 0 ? parts.join(', ') : 'cap registre';
};

interface Notice { kind: 'ok' | 'error'; text: string; details?: string[] }

interface PendingFile {
  bytes: Uint8Array;
  manifest: exchange.ExchangeManifest | null;
  needsPassword: boolean;
  password: string;
  backup?: BackupFile;
}

/**
 * Mòdul «Còpies i intercanvi» (Fase 7): passar dades entre dispositius amb un fitxer, sense
 * connexió ni servidor. Qui exporta no perd res; qui importa combina: per cada registre guanya
 * la versió més nova i mai no s'esborra res del dispositiu que rep.
 */
export function ExchangePage() {
  const { deviceId } = useDevice();
  const can = useCan();
  const canExchange = can('data_safety');
  const fileInput = useRef<HTMLInputElement>(null);
  const [kind, setKind] = useState<'full' | 'incremental'>('full');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [pending, setPending] = useState<PendingFile | null>(null);
  const [report, setReport] = useState<exchange.MergeReport | null>(null);
  const since = useLiveQuery(() => exchange.lastExchangeAt(), []);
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

  const onCreateFile = () => run(async () => {
    const file = await exchange.createExchangeFile(kind, deviceId, password || undefined);
    await downloadBinaryFile(file.filename, file.bytes);
    setNotice({
      kind: 'ok',
      text: `Fitxer creat: ${file.filename}. Porta ${describeCounts(file.manifest.counts)} i ${file.manifest.counts.changeLog} canvis d'historial. Passa'l a l'altre dispositiu.`,
    });
  });

  const onFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    void run(async () => {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const inspection = await exchange.inspectFile(bytes);
      if (inspection.type === 'exchange' && inspection.needsPassword) {
        setPending({ bytes, manifest: inspection.manifest, needsPassword: true, password: '' });
      } else {
        setPending({
          bytes,
          manifest: inspection.type === 'exchange' ? inspection.manifest : null,
          needsPassword: false,
          password: '',
          backup: inspection.backup,
        });
      }
    });
  };

  const onOpenWithPassword = () => run(async () => {
    if (!pending) return;
    const { backup } = await exchange.loadFile(pending.bytes, pending.password);
    setPending({ ...pending, backup, needsPassword: false });
  });

  const onMerge = () => run(async () => {
    if (!pending?.backup) return;
    const result = await exchange.applyExchange(pending.backup);
    setReport(result);
    setPending(null);
    setNotice({ kind: 'ok', text: 'Dades combinades. Aquest dispositiu conserva tot el que ja tenia.' });
  });

  const pendingCounts = pending?.backup?.counts ?? pending?.manifest?.counts;

  return (
    <>
      <PageHeader title="Còpies i intercanvi" subtitle="Mou les dades entre dispositius amb un fitxer: tot l'estat o només els canvis. Combinar no esborra mai res." />

      <section className="section" aria-labelledby="h-enviar">
        <h2 id="h-enviar">Enviar les dades a un altre dispositiu</h2>
        {canExchange ? (
          <>
            <Segmented
              legend="Què hi ha d'haver al fitxer?"
              value={kind}
              onChange={setKind}
              options={[
                { value: 'full', label: 'Tot l\'estat actual' },
                { value: 'incremental', label: 'Només els canvis nous' },
              ]}
            />
            <p className="muted">
              {kind === 'full'
                ? 'El fitxer complet porta totes les dades: serveix per a un dispositiu nou o per tornar a començar.'
                : since
                  ? `Només el canviat des de l'últim fitxer creat aquí (${when(since)}): el fitxer és petit i l'altre dispositiu hi afegeix el que li falta.`
                  : 'Encara no s\'ha creat cap fitxer des d\'aquí: el primer portarà totes les dades, com un complet.'}
            </p>
            <Field label="Contrasenya del fitxer (opcional)" hint="Xifra el contingut (AES-GCM). No hi ha manera de recuperar-la: comparteix-la apart.">
              <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" />
            </Field>
            <div className="actions">
              <button type="button" className="btn" onClick={onCreateFile} disabled={busy || !canDownload}>Crea el fitxer d'intercanvi</button>
            </div>
            {!canDownload && <p className="status">La descàrrega de fitxers no està disponible en aquesta versió allotjada: feu servir l'app al navegador o l'aplicació Android.</p>}
          </>
        ) : (
          <p className="muted">Només el propietari o l'encarregat poden crear fitxers d'intercanvi i combinar-los amb aquest dispositiu.</p>
        )}
        {notice && (
          <div role="status" className={`status status--${notice.kind}`}>
            <p>{notice.text}</p>
            {notice.details && notice.details.length > 0 && <ul className="detail-list">{notice.details.map((d, i) => <li key={i}>{d}</li>)}</ul>}
          </div>
        )}
      </section>

      <section className="section" aria-labelledby="h-rebre">
        <h2 id="h-rebre">Rebre les dades d'un altre dispositiu</h2>
        {canExchange ? (
          <>
            <p className="muted">
              Tria el fitxer (un intercanvi o una còpia de seguretat, en ZIP o JSON) i es combina aquí:
              per cada registre guanya la versió més nova i res del que ja tens no s'esborra. Si el fitxer té contrasenya, se't demanarà.
            </p>
            <div className="actions">
              <button type="button" className="btn btn--quiet" onClick={() => fileInput.current?.click()} disabled={busy}>Tria un fitxer…</button>
              <input ref={fileInput} type="file" accept=".zip,.json,application/zip,application/json" hidden aria-label="Fitxer d'intercanvi o còpia" onChange={onFile} />
            </div>
            {pending && (
              <aside className="notice" role="group" aria-labelledby="h-combina">
                <h2 id="h-combina">{pending.needsPassword ? 'Obrir el fitxer amb la contrasenya' : 'Combinar aquest fitxer?'}</h2>
                <p>
                  {pending.manifest
                    ? pending.manifest.kind === 'full'
                      ? 'Fitxer complet'
                      : `Fitxer de canvis${pending.manifest.since ? ` (des de ${when(pending.manifest.since)})` : ''}`
                    : 'Còpia de seguretat'}
                  {' '}creat el {when((pending.manifest?.createdAt ?? pending.backup?.createdAt) ?? '')}
                  {pending.manifest ? ` pel dispositiu ${shortDevice(pending.manifest.deviceId)}.` : '.'}
                  {' '}{pendingCounts ? `Porta ${describeCounts(pendingCounts)} i ${pendingCounts.changeLog} canvis d'historial.` : ''}
                </p>
                {pending.needsPassword ? (
                  <>
                    <Field label="Contrasenya del fitxer">
                      <input type="password" value={pending.password} onChange={(e) => setPending({ ...pending, password: e.target.value })} autoComplete="off" />
                    </Field>
                    <div className="actions">
                      <button type="button" className="btn" onClick={onOpenWithPassword} disabled={busy || !pending.password}>Obrir amb la contrasenya</button>
                      <button type="button" className="btn btn--quiet" onClick={() => setPending(null)} disabled={busy}>Cancel·lar</button>
                    </div>
                  </>
                ) : (
                  <div className="actions">
                    <button type="button" className="btn" onClick={onMerge} disabled={busy || !pending.backup}>Combina amb aquest dispositiu</button>
                    <button type="button" className="btn btn--quiet" onClick={() => setPending(null)} disabled={busy}>Cancel·lar</button>
                  </div>
                )}
              </aside>
            )}
          </>
        ) : (
          <p className="muted">Qui rep les dades combina el fitxer: res del que ja hi ha no s'esborra, i el que és més nou s'hi afegeix.</p>
        )}
      </section>

      {report && (
        <section className="section" aria-labelledby="h-informe">
          <h2 id="h-informe">Resultat de combinar</h2>
          <div className="status" role="status">
            <p>
              {describeCounts(report.applied) !== 'cap registre'
                ? `S'han aplicat ${describeCounts(report.applied)}.`
                : 'No hi havia res més nou que aplicar.'}
              {' '}S'han afegit {report.changesAdded} entrades d'historial.
              {Object.values(report.keptLocal).some((n) => n > 0) && ` Es conserven com estaven ${describeCounts(report.keptLocal)} locals (eren més nous que els del fitxer).`}
            </p>
            {report.conflicts.length > 0 && (
              <ul className="detail-list">
                {report.conflicts.map((c) => (
                  <li key={`${c.table}-${c.id}`}>{TABLE_LABELS[c.table]} amb la mateixa versió ({c.version}) però contingut diferent: es conserva el valor d'aquest dispositiu.</li>
                ))}
              </ul>
            )}
            <p className="muted">Si dos dispositius han canviat el mateix registre, la comprovació d'integritat de Configuració pot ajudar a revisar-ho.</p>
          </div>
        </section>
      )}
    </>
  );
}
