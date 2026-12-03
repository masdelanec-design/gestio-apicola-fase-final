import { useState, type FormEvent } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Link, useSearchParams } from 'react-router-dom';
import { useCatalog } from '../../app/useCatalog';
import { todayLocal, formatDay } from '../../domain/text';
import { QUEEN_COLOR_LABELS, QUEEN_COLORS, type Queen, type QueenColor, type QueenLayingQuality, type QueenStatus } from '../../domain/types';
import { describeError } from '../../domain/errors';
import { ConfirmPanel } from '../../ui/ConfirmPanel';
import { Field } from '../../ui/Field';
import { PageHeader } from '../../ui/PageHeader';
import { QueenColorDot } from '../../ui/QueenColorDot';

const STATUS_LABELS: Record<QueenStatus, string> = {
  active: 'Activa', superseded: 'Substituïda', lost: 'Perduda', dead: 'Morta',
};
const QUALITY_LABELS: Record<QueenLayingQuality, string> = {
  not_assessed: 'No avaluada', excellent: 'Excel·lent', good: 'Bona', poor: 'Dolenta',
};

interface QueenFormState {
  identifier: string;
  introducedOn: string;
  origin: string;
  geneticLine: string;
  layingQuality: QueenLayingQuality;
  color: QueenColor;
  notes: string;
}

const emptyForm = (): QueenFormState => ({
  identifier: '', introducedOn: todayLocal(), origin: '', geneticLine: '',
  layingQuality: 'not_assessed', color: 'none', notes: '',
});

export function QueensPage() {
  const catalog = useCatalog();
  const [params, setParams] = useSearchParams();
  const selectedHiveId = params.get('rusc') ?? '';
  const hives = useLiveQuery(() => catalog.listHives(), [catalog]);
  const queens = useLiveQuery(() => catalog.listQueens(selectedHiveId || undefined), [catalog, selectedHiveId]);
  const selectedHive = hives?.find(({ hive }) => hive.id === selectedHiveId)?.hive;
  const [form, setForm] = useState<QueenFormState>(emptyForm);
  const [edit, setEdit] = useState<{ id: string; version: number; hiveId: string; data: QueenFormState } | null>(null);
  const [deleting, setDeleting] = useState<Queen | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!selectedHiveId) return;
    setBusy(true); setNotice(null);
    try {
      await catalog.createQueen({
        hiveId: selectedHiveId,
        identifier: form.identifier,
        introducedOn: form.introducedOn,
        origin: form.origin,
        geneticLine: form.geneticLine,
        layingQuality: form.layingQuality,
        color: form.color,
        status: 'active',
        notes: form.notes,
      });
      setForm(emptyForm());
      setNotice({ kind: 'ok', text: 'Reina registrada correctament.' });
    } catch (error) {
      setNotice({ kind: 'error', text: describeError(error) });
    } finally { setBusy(false); }
  }

  async function changeStatus(id: string, version: number, status: QueenStatus) {
    setBusy(true); setNotice(null);
    try {
      await catalog.updateQueen(id, { status }, version);
      setNotice({ kind: 'ok', text: `Estat actualitzat: ${STATUS_LABELS[status].toLowerCase()}.` });
    } catch (error) {
      setNotice({ kind: 'error', text: describeError(error) });
    } finally { setBusy(false); }
  }

  async function saveEdit(event: FormEvent) {
    event.preventDefault();
    if (!edit) return;
    setBusy(true); setNotice(null);
    try {
      const original = queens?.find((queen) => queen.id === edit.id);
      // Trasllat a un altre rusc o nucli (v0.12.0): només s'envia el rusc si ha canviat, i el repositori
      // continua impedint que el rusc de destinació tinga dues reines actives.
      const moved = !!original && original.hiveId !== edit.hiveId;
      await catalog.updateQueen(edit.id, moved ? { ...edit.data, hiveId: edit.hiveId } : { ...edit.data }, edit.version);
      setEdit(null);
      setNotice({ kind: 'ok', text: moved ? 'Reina traslladada i actualitzada correctament.' : 'Reina actualitzada correctament.' });
    } catch (error) {
      setNotice({ kind: 'error', text: describeError(error) });
    } finally { setBusy(false); }
  }

  async function onDeleteQueen() {
    if (!deleting) return;
    setBusy(true); setNotice(null);
    try {
      await catalog.removeQueen(deleting.id, deleting.version);
      setDeleting(null);
      setNotice({ kind: 'ok', text: 'Reina enviada a la paperera: es pot restaurar des de la paperera.' });
    } catch (error) {
      setNotice({ kind: 'error', text: describeError(error) });
    } finally { setBusy(false); }
  }

  const startEdit = (queen: Queen) => {
    setDeleting(null);
    setEdit({
      id: queen.id, version: queen.version, hiveId: queen.hiveId,
      data: {
        identifier: queen.identifier, introducedOn: queen.introducedOn, origin: queen.origin,
        geneticLine: queen.geneticLine, layingQuality: queen.layingQuality, color: queen.color, notes: queen.notes,
      },
    });
  };

  const activeQueen = queens?.find((queen) => queen.status === 'active');

  return (
    <>
      <PageHeader title="Gestió de reines" subtitle="Identificació, seguiment i historial de cada reina" />
      <section className="section">
        <Field label="Selecciona el rusc">
          {(p) => (
            <select {...p} value={selectedHiveId} onChange={(e) => setParams(e.target.value ? { rusc: e.target.value } : {})}>
              <option value="">Tots els ruscos</option>
              {hives?.map(({ hive, apiaryName }) => (
                <option key={hive.id} value={hive.id}>{hive.code} · {apiaryName ?? 'Sense apiari'}</option>
              ))}
            </select>
          )}
        </Field>
      </section>

      {notice && <p className={`status status--${notice.kind}`} role={notice.kind === 'error' ? 'alert' : 'status'}>{notice.text}</p>}

      {selectedHiveId && selectedHive && !selectedHive.deletedAt && selectedHive.status === 'active' && !edit && !deleting && (
        <section className="section" aria-labelledby="queen-new">
          <h2 id="queen-new">Registrar una reina</h2>
          {activeQueen && <p className="field__hint">Aquest rusc ja té una reina activa. Abans de registrar-ne una altra, marca la reina actual com a substituïda, perduda o morta.</p>}
          <form className="form" onSubmit={submit}>
            <Field label="Identificació / marcatge" hint="Número, color de l'any o codi identificatiu">
              {(p) => <input {...p} value={form.identifier} onChange={(e) => setForm((f) => ({ ...f, identifier: e.target.value }))} autoComplete="off" />}
            </Field>
            <Field label="Data d'introducció">
              {(p) => <input {...p} type="date" value={form.introducedOn} onChange={(e) => setForm((f) => ({ ...f, introducedOn: e.target.value }))} required />}
            </Field>
            <Field label="Procedència" hint="Criador, compra, cria pròpia, cel·la reial...">
              {(p) => <input {...p} value={form.origin} onChange={(e) => setForm((f) => ({ ...f, origin: e.target.value }))} />}
            </Field>
            <Field label="Línia genètica">
              {(p) => <input {...p} value={form.geneticLine} onChange={(e) => setForm((f) => ({ ...f, geneticLine: e.target.value }))} />}
            </Field>
            <Field label="Qualitat de la posta">
              {(p) => (
                <select {...p} value={form.layingQuality} onChange={(e) => setForm((f) => ({ ...f, layingQuality: e.target.value as QueenLayingQuality }))}>
                  {Object.entries(QUALITY_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              )}
            </Field>
            <Field label="Color de marcatge" hint="Color de l'any apícola assignat a la reina (blanc, groc, vermell, verd, blau)">
              {(p) => (
                <select {...p} value={form.color} onChange={(e) => setForm((f) => ({ ...f, color: e.target.value as QueenColor }))}>
                  {QUEEN_COLORS.map((value) => <option key={value} value={value}>{QUEEN_COLOR_LABELS[value]}</option>)}
                </select>
              )}
            </Field>
            <Field label="Observacions">
              {(p) => <textarea {...p} rows={3} value={form.notes} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} />}
            </Field>
            <div className="actions">
              <button type="submit" className="btn" disabled={busy || !!activeQueen}>Registrar reina</button>
              <Link to={`/ruscos/${selectedHiveId}`} className="btn btn--quiet">Tornar al rusc</Link>
            </div>
          </form>
        </section>
      )}

      {edit && (
        <section className="section" aria-labelledby="queen-edit">
          <h2 id="queen-edit">Editar la reina</h2>
          <form className="form" onSubmit={saveEdit}>
            <Field label="Rusc o nucli" hint="Per traslladar la reina, tria el rusc o nucli on es troba ara">
              {(p) => (
                <select {...p} value={edit.hiveId} onChange={(e) => setEdit((current) => current && { ...current, hiveId: e.target.value })}>
                  {hives?.filter(({ hive }) => !hive.deletedAt && (hive.status === 'active' || hive.id === edit.hiveId)).map(({ hive, apiaryName }) => (
                    <option key={hive.id} value={hive.id}>{hive.code} · {apiaryName ?? 'Sense apiari'}</option>
                  ))}
                </select>
              )}
            </Field>
            <Field label="Identificació / marcatge" hint="Número, color de l'any o codi identificatiu">
              {(p) => <input {...p} value={edit.data.identifier} onChange={(e) => setEdit((current) => current && { ...current, data: { ...current.data, identifier: e.target.value } })} autoComplete="off" />}
            </Field>
            <Field label="Data d'introducció">
              {(p) => <input {...p} type="date" value={edit.data.introducedOn} onChange={(e) => setEdit((current) => current && { ...current, data: { ...current.data, introducedOn: e.target.value } })} required />}
            </Field>
            <Field label="Procedència" hint="Criador, compra, cria pròpia, cel·la reial...">
              {(p) => <input {...p} value={edit.data.origin} onChange={(e) => setEdit((current) => current && { ...current, data: { ...current.data, origin: e.target.value } })} />}
            </Field>
            <Field label="Línia genètica">
              {(p) => <input {...p} value={edit.data.geneticLine} onChange={(e) => setEdit((current) => current && { ...current, data: { ...current.data, geneticLine: e.target.value } })} />}
            </Field>
            <Field label="Qualitat de la posta">
              {(p) => (
                <select {...p} value={edit.data.layingQuality} onChange={(e) => setEdit((current) => current && { ...current, data: { ...current.data, layingQuality: e.target.value as QueenLayingQuality } })}>
                  {Object.entries(QUALITY_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              )}
            </Field>
            <Field label="Color de marcatge" hint="Color de l'any apícola assignat a la reina (blanc, groc, vermell, verd, blau)">
              {(p) => (
                <select {...p} value={edit.data.color} onChange={(e) => setEdit((current) => current && { ...current, data: { ...current.data, color: e.target.value as QueenColor } })}>
                  {QUEEN_COLORS.map((value) => <option key={value} value={value}>{QUEEN_COLOR_LABELS[value]}</option>)}
                </select>
              )}
            </Field>
            <Field label="Observacions">
              {(p) => <textarea {...p} rows={3} value={edit.data.notes} onChange={(e) => setEdit((current) => current && { ...current, data: { ...current.data, notes: e.target.value } })} />}
            </Field>
            <div className="actions">
              <button type="submit" className="btn" disabled={busy}>Guardar canvis</button>
              <button type="button" className="btn btn--quiet" onClick={() => setEdit(null)} disabled={busy}>Cancel·lar</button>
            </div>
          </form>
        </section>
      )}

      {deleting && (
        <ConfirmPanel title="Enviar la reina a la paperera?" confirmLabel="Enviar a la paperera" busy={busy} onConfirm={onDeleteQueen} onCancel={() => setDeleting(null)}>
          La reina es pot restaurar des de la paperera i conserva tot el seu historial.
        </ConfirmPanel>
      )}

      <section className="section" aria-labelledby="queen-history">
        <h2 id="queen-history">{selectedHiveId ? `Historial de ${selectedHive?.code ?? 'rusc'}` : 'Historial de reines'}</h2>
        {queens === undefined || hives === undefined ? <p className="muted" role="status">Carregant…</p> : queens.length === 0 ? (
          <p className="muted">Encara no hi ha cap reina registrada{selectedHive ? ` per al rusc ${selectedHive.code}` : ''}.</p>
        ) : (
          <ul className="module-list">
            {queens.map((queen) => {
              const hive = hives.find(({ hive: h }) => h.id === queen.hiveId)?.hive;
              return (
                <li key={queen.id}>
                  <article className="panel" style={{ padding: '1rem' }}>
                    <div className="facts">
                      <div><strong>{hive?.code ?? 'Rusc desconegut'}</strong> · <span className="tag">{STATUS_LABELS[queen.status]}</span></div>
                      <div><span className="muted">Introduïda:</span> {formatDay(queen.introducedOn)}</div>
                      <div><span className="muted">Identificació:</span> {queen.identifier || '—'}</div>
                      <div><span className="muted">Color:</span> {queen.color !== 'none' ? <QueenColorDot color={queen.color} label={QUEEN_COLOR_LABELS[queen.color]} /> : 'Sense color'}</div>
                      <div><span className="muted">Procedència:</span> {queen.origin || '—'}</div>
                      <div><span className="muted">Línia genètica:</span> {queen.geneticLine || '—'}</div>
                      <div><span className="muted">Posta:</span> {QUALITY_LABELS[queen.layingQuality]}</div>
                      {queen.notes && <div className="prewrap">{queen.notes}</div>}
                    </div>
                    <div className="actions" style={{ marginTop: '0.75rem' }}>
                      {queen.status === 'active' && (
                        <>
                          <button type="button" className="btn btn--quiet" disabled={busy} onClick={() => void changeStatus(queen.id, queen.version, 'superseded')}>Substituïda</button>
                          <button type="button" className="btn btn--quiet" disabled={busy} onClick={() => void changeStatus(queen.id, queen.version, 'lost')}>Perduda</button>
                          <button type="button" className="btn btn--quiet" disabled={busy} onClick={() => void changeStatus(queen.id, queen.version, 'dead')}>Morta</button>
                        </>
                      )}
                      <button type="button" className="btn btn--quiet" disabled={busy} onClick={() => startEdit(queen)}>Editar</button>
                      <button type="button" className="btn btn--quiet" disabled={busy} onClick={() => { setEdit(null); setDeleting(queen); }}>Enviar a la paperera</button>
                    </div>
                    {!selectedHiveId && <p><Link to={`/reines?rusc=${queen.hiveId}`}>Veure historial del rusc</Link></p>}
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
