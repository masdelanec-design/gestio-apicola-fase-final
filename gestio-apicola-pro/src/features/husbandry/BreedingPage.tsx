import { useState, type FormEvent } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Link, useSearchParams } from 'react-router-dom';
import { useCatalog } from '../../app/useCatalog';
import { useHusbandry } from '../../app/useHusbandry';
import { todayLocal, formatDay } from '../../domain/text';
import type { ColonyKind, Reproduction } from '../../domain/types';
import { describeError } from '../../domain/errors';
import { ConfirmPanel } from '../../ui/ConfirmPanel';
import { Field } from '../../ui/Field';
import { PageHeader } from '../../ui/PageHeader';
import { Segmented } from '../../ui/Segmented';

interface DivisionFormState {
  sourceHiveId: string;
  performedOn: string;
  broodFrames: string;
  destinationMode: 'existing' | 'new';
  destinationHiveId: string;
  newCode: string;
  newKind: ColonyKind;
  newApiaryId: string;
  queenNote: string;
  notes: string;
}

/** Registre de divisions (reproducció) i gestió dels nuclis que neixen d'elles. */
export function BreedingPage() {
  const catalog = useCatalog();
  const service = useHusbandry();
  const [params] = useSearchParams();
  const selectedHiveId = params.get('rusc') ?? '';
  const hives = useLiveQuery(() => catalog.listHives(), [catalog]);
  const apiaries = useLiveQuery(() => catalog.listApiaries(), [catalog]);
  const reproductions = useLiveQuery(() => service.listReproductions(selectedHiveId || undefined), [service, selectedHiveId]);
  const nuclei = useLiveQuery(() => service.listNuclei(), [service]);
  const selectedHive = hives?.find(({ hive }) => hive.id === selectedHiveId)?.hive;

  const [form, setForm] = useState<DivisionFormState>({
    sourceHiveId: selectedHiveId, performedOn: todayLocal(), broodFrames: '2', destinationMode: 'new',
    destinationHiveId: '', newCode: '', newKind: 'nucleus', newApiaryId: '', queenNote: '', notes: '',
  });
  const [edit, setEdit] = useState<{ id: string; version: number; data: { performedOn: string; broodFrames: string; queenNote: string; notes: string } } | null>(null);
  const [deleting, setDeleting] = useState<Reproduction | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  const sourceHive = hives?.find(({ hive }) => hive.id === form.sourceHiveId)?.hive;
  const destinationOptions = hives?.filter(({ hive }) => hive.id !== form.sourceHiveId) ?? [];

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true); setNotice(null);
    try {
      if (!form.sourceHiveId) { setNotice({ kind: 'error', text: 'Selecciona el rusc d\'origen de la divisió.' }); setBusy(false); return; }
      const destination = form.destinationMode === 'new'
        ? { mode: 'new' as const, code: form.newCode, kind: form.newKind, apiaryId: (form.newApiaryId || sourceHive?.apiaryId) ?? null }
        : { mode: 'existing' as const, hiveId: form.destinationHiveId };
      if (form.destinationMode === 'new' && !form.newCode.trim()) { setNotice({ kind: 'error', text: 'Indica el codi del nou rusc o nucli.' }); setBusy(false); return; }
      if (form.destinationMode === 'existing' && !form.destinationHiveId) { setNotice({ kind: 'error', text: 'Selecciona la destinació de la divisió.' }); setBusy(false); return; }

      const { destinationHiveId } = await service.registerDivision({
        sourceHiveId: form.sourceHiveId,
        performedOn: form.performedOn,
        broodFrames: Number(form.broodFrames),
        queenNote: form.queenNote,
        notes: form.notes,
        destination,
      });
      const created = hives?.find(({ hive }) => hive.id === destinationHiveId)?.hive.code;
      setNotice({ kind: 'ok', text: form.destinationMode === 'new'
        ? `${created ?? 'Registre nou'} creat i divisió registrada, tot en una sola operació.`
        : 'Divisió registrada correctament.' });
      setForm((f) => ({ ...f, newCode: '', queenNote: '', notes: '' }));
    } catch (error) {
      setNotice({ kind: 'error', text: describeError(error) });
    } finally { setBusy(false); }
  }

  async function saveEdit(event: FormEvent) {
    event.preventDefault();
    if (!edit) return;
    setBusy(true); setNotice(null);
    try {
      await service.updateReproduction(edit.id, {
        performedOn: edit.data.performedOn,
        broodFrames: Number(edit.data.broodFrames),
        queenNote: edit.data.queenNote,
        notes: edit.data.notes,
      }, edit.version);
      setEdit(null);
      setNotice({ kind: 'ok', text: 'Divisió actualitzada correctament.' });
    } catch (error) {
      setNotice({ kind: 'error', text: describeError(error) });
    } finally { setBusy(false); }
  }

  async function onDeleteReproduction() {
    if (!deleting) return;
    setBusy(true); setNotice(null);
    try {
      await service.removeReproduction(deleting.id, deleting.version);
      setDeleting(null);
      setNotice({ kind: 'ok', text: 'Divisió enviada a la paperera: es pot restaurar des de la paperera.' });
    } catch (error) {
      setNotice({ kind: 'error', text: describeError(error) });
    } finally { setBusy(false); }
  }

  async function promote(id: string, version: number, code: string) {
    setBusy(true); setNotice(null);
    try {
      await service.promoteNucleus(id, version);
      setNotice({ kind: 'ok', text: `El nucli ${code} ara és un rusc: conserva identificador i historial.` });
    } catch (error) {
      setNotice({ kind: 'error', text: describeError(error) });
    } finally { setBusy(false); }
  }

  const startEdit = (reproduction: Reproduction) => {
    setDeleting(null);
    setEdit({
      id: reproduction.id, version: reproduction.version,
      data: {
        performedOn: reproduction.performedOn,
        broodFrames: String(reproduction.broodFrames),
        queenNote: reproduction.queenNote,
        notes: reproduction.notes,
      },
    });
  };

  const codeOf = (id: string) => hives?.find(({ hive }) => hive.id === id)?.hive.code ?? null;
  const apiaryNameOf = (id: string | null) => apiaries?.find(({ apiary }) => apiary.id === id)?.apiary.name ?? null;

  return (
    <>
      <PageHeader title="Reproducció i nuclis" subtitle="Divisions dels ruscos i seguiment dels nuclis que en neixen" />
      {notice && <p className={`status status--${notice.kind}`} role={notice.kind === 'error' ? 'alert' : 'status'}>{notice.text}</p>}

      {!edit && !deleting && (
        <section className="section" aria-labelledby="division-new">
          <h2 id="division-new">Registrar una divisió</h2>
          <form className="form" onSubmit={submit}>
            <Field label="Rusc d'origen" hint="D'aquest rusc surten els quadres de cria">
              {(p) => (
                <select {...p} value={form.sourceHiveId} onChange={(e) => setForm((f) => ({ ...f, sourceHiveId: e.target.value }))} required>
                  <option value="">Selecciona el rusc…</option>
                  {hives?.map(({ hive, apiaryName }) => (
                    <option key={hive.id} value={hive.id}>{hive.code} · {apiaryName ?? 'Sense apiari'}</option>
                  ))}
                </select>
              )}
            </Field>
            <Field label="Data de la divisió">
              {(p) => <input {...p} type="date" value={form.performedOn} onChange={(e) => setForm((f) => ({ ...f, performedOn: e.target.value }))} required />}
            </Field>
            <Field label="Quadres de cria traslladats">
              {(p) => <input {...p} type="number" min={0} max={24} value={form.broodFrames} onChange={(e) => setForm((f) => ({ ...f, broodFrames: e.target.value }))} required />}
            </Field>
            <Segmented legend="Destinació de la divisió" value={form.destinationMode} options={[{ value: 'new', label: 'Nou rusc o nucli' }, { value: 'existing', label: 'Rusc ja existent' }]} onChange={(mode) => setForm((f) => ({ ...f, destinationMode: mode }))} />
            {form.destinationMode === 'new' ? (
              <>
                <Field label="Codi del nou registre" hint="P. ex. N-12 per a un nucli nou">
                  {(p) => <input {...p} value={form.newCode} onChange={(e) => setForm((f) => ({ ...f, newCode: e.target.value }))} required autoComplete="off" />}
                </Field>
                <Segmented legend="Tipus de colònia" value={form.newKind} options={[{ value: 'nucleus', label: 'Nucli' }, { value: 'hive', label: 'Rusc complet' }]} onChange={(kind) => setForm((f) => ({ ...f, newKind: kind }))} />
                <Field label="Apiari de la destinació" hint={`Per defecte, el mateix que l'origen${sourceHive ? ` (${sourceHive.code})` : ''}`}>
                  {(p) => (
                    <select {...p} value={form.newApiaryId || sourceHive?.apiaryId || ''} onChange={(e) => setForm((f) => ({ ...f, newApiaryId: e.target.value }))}>
                      {apiaries?.map(({ apiary }) => <option key={apiary.id} value={apiary.id}>{apiary.name}</option>)}
                    </select>
                  )}
                </Field>
                <p className="field__hint">La divisió es registra i el nou registre es crea dins d'UNA sola operació: si alguna cosa falla, no es crea res.</p>
              </>
            ) : (
              <Field label="Rusc de destinació">
                {(p) => (
                  <select {...p} value={form.destinationHiveId} onChange={(e) => setForm((f) => ({ ...f, destinationHiveId: e.target.value }))} required>
                    <option value="">Selecciona la destinació…</option>
                    {destinationOptions.map(({ hive, apiaryName }) => (
                      <option key={hive.id} value={hive.id}>{hive.code} · {apiaryName ?? 'Sense apiari'}</option>
                    ))}
                  </select>
                )}
              </Field>
            )}
            <Field label="Reina de la destinació" hint="Cel·la madura, reina verge, sense reina…">
              {(p) => <input {...p} value={form.queenNote} onChange={(e) => setForm((f) => ({ ...f, queenNote: e.target.value }))} autoComplete="off" />}
            </Field>
            <Field label="Observacions">
              {(p) => <textarea {...p} rows={3} value={form.notes} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} />}
            </Field>
            <div className="actions">
              <button type="submit" className="btn" disabled={busy}>Registrar divisió</button>
            </div>
          </form>
        </section>
      )}

      {edit && (
        <section className="section" aria-labelledby="division-edit">
          <h2 id="division-edit">Editar la divisió</h2>
          <form className="form" onSubmit={saveEdit}>
            <Field label="Data de la divisió">
              {(p) => <input {...p} type="date" value={edit.data.performedOn} onChange={(e) => setEdit((c) => c && { ...c, data: { ...c.data, performedOn: e.target.value } })} required />}
            </Field>
            <Field label="Quadres de cria traslladats">
              {(p) => <input {...p} type="number" min={0} max={24} value={edit.data.broodFrames} onChange={(e) => setEdit((c) => c && { ...c, data: { ...c.data, broodFrames: e.target.value } })} required />}
            </Field>
            <Field label="Reina de la destinació">
              {(p) => <input {...p} value={edit.data.queenNote} onChange={(e) => setEdit((c) => c && { ...c, data: { ...c.data, queenNote: e.target.value } })} autoComplete="off" />}
            </Field>
            <Field label="Observacions">
              {(p) => <textarea {...p} rows={3} value={edit.data.notes} onChange={(e) => setEdit((c) => c && { ...c, data: { ...c.data, notes: e.target.value } })} />}
            </Field>
            <div className="actions">
              <button type="submit" className="btn" disabled={busy}>Guardar canvis</button>
              <button type="button" className="btn btn--quiet" onClick={() => setEdit(null)} disabled={busy}>Cancel·lar</button>
            </div>
          </form>
        </section>
      )}

      {deleting && (
        <ConfirmPanel title="Enviar la divisió a la paperera?" confirmLabel="Enviar a la paperera" busy={busy} onConfirm={onDeleteReproduction} onCancel={() => setDeleting(null)}>
          El registre de la divisió es pot restaurar des de la paperera. Els ruscos que hi participen no es toquen.
        </ConfirmPanel>
      )}

      <section className="section" aria-labelledby="nuclei-list">
        <h2 id="nuclei-list">Nuclis actius</h2>
        {nuclei === undefined ? <p className="muted" role="status">Carregant…</p> : nuclei.length === 0 ? (
          <p className="muted">Encara no hi ha nuclis actius. Neixen de les divisions registrades a dalt o del alta directe de ruscos de tipus nucli.</p>
        ) : (
          <ul className="module-list">
            {nuclei.map(({ id, code, apiaryId, version }) => (
              <li key={id} className="row">
                <span>{code}<small className="muted block">{apiaryId ? `Apiari ${apiaryNameOf(apiaryId) ?? 'desconegut'}` : 'Sense apiari'}</small></span>
                <span className="actions">
                  <Link to={`/ruscos/${id}`} className="btn btn--quiet">Fitxa</Link>
                  <button type="button" className="btn btn--quiet" disabled={busy} onClick={() => void promote(id, version, code)}>Promocionar a rusc</button>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="section" aria-labelledby="division-list">
        <h2 id="division-list">{selectedHiveId ? `Divisions de ${selectedHive?.code ?? 'rusc'}` : 'Historial de divisions'}</h2>
        {reproductions === undefined || hives === undefined ? <p className="muted" role="status">Carregant…</p> : reproductions.length === 0 ? (
          <p className="muted">Encara no hi ha divisions registrades.</p>
        ) : (
          <ul className="module-list">
            {reproductions.map((reproduction) => {
              const sourceCode = codeOf(reproduction.sourceHiveId);
              const destinationCode = codeOf(reproduction.destinationHiveId);
              return (
                <li key={reproduction.id}>
                  <article className="panel" style={{ padding: '1rem' }}>
                    <div className="facts">
                      <div>
                        <strong>{sourceCode ? <Link to={`/ruscos/${reproduction.sourceHiveId}`}>{sourceCode}</Link> : 'Origen desconegut'}</strong>
                        {' → '}
                        <strong>{destinationCode ? <Link to={`/ruscos/${reproduction.destinationHiveId}`}>{destinationCode}</Link> : 'Destinació desconeguda'}</strong>
                      </div>
                      <div><span className="muted">Data:</span> {formatDay(reproduction.performedOn)} · <span className="muted">Quadres:</span> {reproduction.broodFrames}</div>
                      {reproduction.queenNote && <div><span className="muted">Reina:</span> {reproduction.queenNote}</div>}
                      {reproduction.notes && <div className="prewrap">{reproduction.notes}</div>}
                    </div>
                    <div className="actions" style={{ marginTop: '0.75rem' }}>
                      <button type="button" className="btn btn--quiet" disabled={busy} onClick={() => startEdit(reproduction)}>Editar</button>
                      <button type="button" className="btn btn--quiet" disabled={busy} onClick={() => { setEdit(null); setDeleting(reproduction); }}>Enviar a la paperera</button>
                    </div>
                  </article>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </>
  );
}
