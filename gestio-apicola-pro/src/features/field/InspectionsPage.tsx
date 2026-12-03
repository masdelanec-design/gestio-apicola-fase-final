import { useState, type FormEvent } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Link, useSearchParams } from 'react-router-dom';
import { useCatalog } from '../../app/useCatalog';
import { useFieldService } from '../../app/useFieldService';
import { describeError } from '../../domain/errors';
import { todayLocal } from '../../domain/text';
import { Field } from '../../ui/Field';
import { PageHeader } from '../../ui/PageHeader';

interface InspectionFormState {
  date: string;
  work: string;
  observations: string;
  next: string;
}

const emptyForm = (): InspectionFormState => ({ date: todayLocal(), work: '', observations: '', next: '' });

export function InspectionsPage() {
  const catalog = useCatalog();
  const service = useFieldService();
  const [params] = useSearchParams();
  const apiaries = useLiveQuery(() => catalog.listApiaries(), [catalog]);
  const rows = useLiveQuery(() => service.listInspections(), [service]);
  const [apiaryId, setApiaryId] = useState(params.get('apiari') ?? '');
  const [form, setForm] = useState<InspectionFormState>(emptyForm);
  const [edit, setEdit] = useState<{ id: string; version: number; data: InspectionFormState } | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const names = new Map((apiaries ?? []).map(x => [x.apiary.id, x.apiary.name]));

  async function save(e: FormEvent) {
    e.preventDefault(); setBusy(true); setError(''); setNotice(null);
    try {
      if (!apiaryId) throw new Error('Selecciona un apiari.');
      // Mitjanit local del dia triat: mai no és futura i sempre es mostra amb el dia correcte.
      await service.addInspection({ apiaryId, inspectedAt: new Date(`${form.date}T00:00:00`).toISOString(), workPerformed: form.work, observations: form.observations, nextVisitOn: form.next || null });
      setForm({ ...emptyForm(), date: form.date });
      setNotice({ kind: 'ok', text: 'Revisió registrada correctament.' });
    } catch (e) { setError(describeError(e)); }
    finally { setBusy(false); }
  }

  async function saveEdit(e: FormEvent) {
    e.preventDefault(); setBusy(true); setError(''); setNotice(null);
    if (!edit) return;
    try {
      await service.updateInspection(edit.id, {
        inspectedAt: new Date(`${edit.data.date}T00:00:00`).toISOString(),
        workPerformed: edit.data.work,
        observations: edit.data.observations,
        nextVisitOn: edit.data.next || null,
      }, edit.version);
      setEdit(null);
      setNotice({ kind: 'ok', text: 'Revisió actualitzada correctament.' });
    } catch (e) { setError(describeError(e)); }
    finally { setBusy(false); }
  }

  const startEdit = (id: string, version: number, data: InspectionFormState) => {
    setNotice(null);
    setEdit({ id, version, data });
  };

  return <>
    <PageHeader title="Revisions d’apiari" subtitle="Visites generals, treballs realitzats i observacions de cada ubicació" />
    {notice && <p className={`status status--${notice.kind}`} role={notice.kind === 'error' ? 'alert' : 'status'}>{notice.text}</p>}
    {!edit && (
      <section className="panel">
        <h2>Registrar una revisió</h2>
        <form className="form" onSubmit={save}>
          <Field label="Apiari"><select value={apiaryId} onChange={e => setApiaryId(e.target.value)} required><option value="">Selecciona…</option>{apiaries?.map(x => <option key={x.apiary.id} value={x.apiary.id}>{x.apiary.name}</option>)}</select></Field>
          <Field label="Data de visita"><input type="date" value={form.date} max={todayLocal()} onChange={e => setForm((f) => ({ ...f, date: e.target.value }))} required /></Field>
          <Field label="Treballs realitzats"><textarea rows={3} maxLength={5000} value={form.work} onChange={e => setForm((f) => ({ ...f, work: e.target.value }))} placeholder="Tasques fetes a l’apiari: manteniment, desbrossament, revisió de l’entorn…" /></Field>
          <Field label="Observacions generals"><textarea rows={4} maxLength={5000} value={form.observations} onChange={e => setForm((f) => ({ ...f, observations: e.target.value }))} placeholder="Estat general de l’emplaçament, accessos, condicions ambientals…" /></Field>
          <Field label="Pròxima visita prevista"><input type="date" value={form.next} min={form.date} onChange={e => setForm((f) => ({ ...f, next: e.target.value }))} /></Field>
          {error && <p className="status status--error" role="alert">{error}</p>}
          <button className="btn" disabled={busy || !apiaries?.length}>{busy ? 'Guardant…' : 'Guardar revisió'}</button>
        </form>
      </section>
    )}
    {edit && (
      <section className="panel" aria-labelledby="inspection-edit">
        <h2 id="inspection-edit">Editar la revisió</h2>
        <form className="form" onSubmit={saveEdit}>
          <Field label="Data de visita"><input type="date" value={edit.data.date} max={todayLocal()} onChange={e => setEdit((c) => c && { ...c, data: { ...c.data, date: e.target.value } })} required /></Field>
          <Field label="Treballs realitzats"><textarea rows={3} maxLength={5000} value={edit.data.work} onChange={e => setEdit((c) => c && { ...c, data: { ...c.data, work: e.target.value } })} /></Field>
          <Field label="Observacions generals"><textarea rows={4} maxLength={5000} value={edit.data.observations} onChange={e => setEdit((c) => c && { ...c, data: { ...c.data, observations: e.target.value } })} /></Field>
          <Field label="Pròxima visita prevista"><input type="date" value={edit.data.next} min={edit.data.date} onChange={e => setEdit((c) => c && { ...c, data: { ...c.data, next: e.target.value } })} /></Field>
          {error && <p className="status status--error" role="alert">{error}</p>}
          <div className="actions">
            <button className="btn" disabled={busy}>{busy ? 'Guardant…' : 'Guardar canvis'}</button>
            <button type="button" className="btn btn--quiet" onClick={() => { setEdit(null); setError(''); }} disabled={busy}>Cancel·lar</button>
          </div>
        </form>
      </section>
    )}
    <section className="section">
      <h2>Historial de revisions</h2>
      {!rows ? <p>Carregant…</p> : rows.length === 0 ? <p className="muted">Encara no hi ha revisions.</p> : <ul className="module-list">{rows.map(r => (
        <li key={r.id}>
          <article className="panel" style={{ padding: '1rem' }}>
            <div className="facts">
              <div><strong>{r.apiaryId ? <Link to={`/apiaris/${r.apiaryId}`}>{names.get(r.apiaryId) ?? 'Apiari desconegut'}</Link> : 'Sense apiari assignat · registre antic'}</strong></div>
              <div><span className="muted">Visita:</span> {new Date(r.inspectedAt).toLocaleDateString('ca-ES')}{r.nextVisitOn ? ` · Pròxima visita: ${r.nextVisitOn}` : ''}</div>
              {r.workPerformed && <div className="prewrap"><span className="muted">Treballs:</span> {r.workPerformed}</div>}
              {r.observations && <div className="prewrap">{r.observations}</div>}
            </div>
            <div className="actions" style={{ marginTop: '0.75rem' }}>
              <button type="button" className="btn btn--quiet" disabled={busy || !!edit} onClick={() => startEdit(r.id, r.version, {
                date: todayLocal(new Date(r.inspectedAt)), work: r.workPerformed, observations: r.observations, next: r.nextVisitOn ?? '',
              })}>Editar</button>
            </div>
          </article>
        </li>
      ))}</ul>}
    </section>
  </>;
}
