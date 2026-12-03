import { useState, type FormEvent } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Link, useSearchParams } from 'react-router-dom';
import { useCatalog } from '../../app/useCatalog';
import { useFieldService } from '../../app/useFieldService';
import { describeError } from '../../domain/errors';
import { localDateTimeInput } from '../../domain/text';
import type { ApiaryIncidentType, IncidentSeverity, IncidentStatus } from '../../domain/types';
import { Field } from '../../ui/Field';
import { PageHeader } from '../../ui/PageHeader';

const types: Record<ApiaryIncidentType, string> = { weather: 'Fenòmens meteorològics', fire: 'Incendi', flood: 'Inundació', theft: 'Robatori', vandalism: 'Vandalisme', damage: 'Danys materials', access: 'Problemes d’accés', equipment: 'Equipament', pest: 'Plaga o depredador a l’entorn', sanitary: 'Problema sanitari general', other: 'Altres' };
const severities: Record<IncidentSeverity, string> = { low: 'Baixa', medium: 'Mitjana', high: 'Alta', critical: 'Crítica' };
const statuses: Record<IncidentStatus, string> = { open: 'Oberta', in_progress: 'En curs', resolved: 'Resolta' };

interface IncidentFormState {
  type: ApiaryIncidentType;
  severity: IncidentSeverity;
  title: string;
  description: string;
  action: string;
  when: string;
}

const emptyForm = (): IncidentFormState => ({
  type: 'other', severity: 'medium', title: '', description: '', action: '', when: localDateTimeInput(),
});

export function IncidentsPage() {
  const catalog = useCatalog(); const service = useFieldService(); const [params] = useSearchParams();
  const apiaries = useLiveQuery(() => catalog.listApiaries(), [catalog]);
  const rows = useLiveQuery(() => service.listIncidents(), [service]);
  const [apiaryId, setApiaryId] = useState(params.get('apiari') ?? '');
  const [form, setForm] = useState<IncidentFormState>(emptyForm);
  const [edit, setEdit] = useState<{ id: string; version: number; data: IncidentFormState } | null>(null);
  const [error, setError] = useState(''); const [notice, setNotice] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null); const [busy, setBusy] = useState(false);
  const names = new Map((apiaries ?? []).map(x => [x.apiary.id, x.apiary.name]));

  async function save(e: FormEvent) {
    e.preventDefault(); setBusy(true); setError(''); setNotice(null);
    try {
      if (!apiaryId) throw new Error('Selecciona un apiari.');
      await service.addIncident({ apiaryId, occurredAt: new Date(form.when).toISOString(), type: form.type, severity: form.severity, status: 'open', title: form.title, description: form.description, actionTaken: form.action, resolvedAt: null });
      setForm({ ...emptyForm(), type: form.type, severity: form.severity });
      setNotice({ kind: 'ok', text: 'Incidència registrada correctament.' });
    } catch (e) { setError(describeError(e)); }
    finally { setBusy(false); }
  }

  async function saveEdit(e: FormEvent) {
    e.preventDefault(); setBusy(true); setError(''); setNotice(null);
    if (!edit) return;
    try {
      await service.updateIncident(edit.id, {
        occurredAt: new Date(edit.data.when).toISOString(),
        type: edit.data.type,
        severity: edit.data.severity,
        title: edit.data.title,
        description: edit.data.description,
        actionTaken: edit.data.action,
      }, edit.version);
      setEdit(null);
      setNotice({ kind: 'ok', text: 'Incidència actualitzada correctament.' });
    } catch (e) { setError(describeError(e)); }
    finally { setBusy(false); }
  }

  async function update(id: string, version: number, status: IncidentStatus) {
    setNotice(null);
    try { await service.updateIncident(id, { status }, version); }
    catch (e) { setNotice({ kind: 'error', text: describeError(e) }); }
  }

  const startEdit = (id: string, version: number, data: IncidentFormState) => {
    setNotice(null);
    setEdit({ id, version, data });
  };

  return <>
    <PageHeader title="Incidències d’apiari" subtitle="Problemes generals de l’emplaçament, instal·lacions, accessos i entorn" />
    {notice && <p className={`status status--${notice.kind}`} role={notice.kind === 'error' ? 'alert' : 'status'}>{notice.text}</p>}
    {!edit && (
      <section className="panel"><h2>Registrar una incidència</h2><form className="form" onSubmit={save}>
        <Field label="Apiari"><select value={apiaryId} onChange={e => setApiaryId(e.target.value)} required><option value="">Selecciona…</option>{apiaries?.map(x => <option key={x.apiary.id} value={x.apiary.id}>{x.apiary.name}</option>)}</select></Field>
        <Field label="Data i hora" hint="Quan va passar: es pot enregistrar amb data anterior"><input type="datetime-local" value={form.when} max={localDateTimeInput()} onChange={e => setForm((f) => ({ ...f, when: e.target.value }))} required /></Field>
        <Field label="Tipus"><select value={form.type} onChange={e => setForm((f) => ({ ...f, type: e.target.value as ApiaryIncidentType }))}>{Object.entries(types).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
        <Field label="Gravetat"><select value={form.severity} onChange={e => setForm((f) => ({ ...f, severity: e.target.value as IncidentSeverity }))}>{Object.entries(severities).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
        <Field label="Títol"><input value={form.title} maxLength={160} onChange={e => setForm((f) => ({ ...f, title: e.target.value }))} required /></Field>
        <Field label="Descripció"><textarea rows={3} maxLength={5000} value={form.description} onChange={e => setForm((f) => ({ ...f, description: e.target.value }))} required /></Field>
        <Field label="Actuació realitzada"><textarea rows={2} maxLength={5000} value={form.action} onChange={e => setForm((f) => ({ ...f, action: e.target.value }))} /></Field>
        {error && <p className="status status--error" role="alert">{error}</p>}
        <button className="btn" disabled={busy || !apiaries?.length}>{busy ? 'Guardant…' : 'Guardar incidència'}</button>
      </form></section>
    )}
    {edit && (
      <section className="panel" aria-labelledby="incident-edit"><h2 id="incident-edit">Editar la incidència</h2>
        <form className="form" onSubmit={saveEdit}>
          <Field label="Data i hora"><input type="datetime-local" value={edit.data.when} max={localDateTimeInput()} onChange={e => setEdit((c) => c && { ...c, data: { ...c.data, when: e.target.value } })} required /></Field>
          <Field label="Tipus"><select value={edit.data.type} onChange={e => setEdit((c) => c && { ...c, data: { ...c.data, type: e.target.value as ApiaryIncidentType } })}>{Object.entries(types).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
          <Field label="Gravetat"><select value={edit.data.severity} onChange={e => setEdit((c) => c && { ...c, data: { ...c.data, severity: e.target.value as IncidentSeverity } })}>{Object.entries(severities).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
          <Field label="Títol"><input value={edit.data.title} maxLength={160} onChange={e => setEdit((c) => c && { ...c, data: { ...c.data, title: e.target.value } })} required /></Field>
          <Field label="Descripció"><textarea rows={3} maxLength={5000} value={edit.data.description} onChange={e => setEdit((c) => c && { ...c, data: { ...c.data, description: e.target.value } })} required /></Field>
          <Field label="Actuació realitzada"><textarea rows={2} maxLength={5000} value={edit.data.action} onChange={e => setEdit((c) => c && { ...c, data: { ...c.data, action: e.target.value } })} /></Field>
          {error && <p className="status status--error" role="alert">{error}</p>}
          <div className="actions">
            <button className="btn" disabled={busy}>{busy ? 'Guardant…' : 'Guardar canvis'}</button>
            <button type="button" className="btn btn--quiet" onClick={() => { setEdit(null); setError(''); }} disabled={busy}>Cancel·lar</button>
          </div>
        </form>
      </section>
    )}
    <section className="section"><h2>Registre d’incidències</h2>
      {!rows ? <p>Carregant…</p> : rows.length === 0 ? <p className="muted">No hi ha incidències registrades.</p> : <ul className="module-list">{rows.map(r => (
        <li key={r.id}>
          <article className="panel" style={{ padding: '1rem' }}>
            <div className="facts">
              <div><strong>{r.title}</strong></div>
              <div className="block"><span className="muted">Apiari:</span> {r.apiaryId ? <Link to={`/apiaris/${r.apiaryId}`}>{names.get(r.apiaryId) ?? 'Apiari desconegut'}</Link> : 'Sense apiari assignat · registre antic'} · {types[r.type]} · {severities[r.severity]} · {new Date(r.occurredAt).toLocaleString('ca-ES')}</div>
              <div className="prewrap">{r.description}</div>
              {r.actionTaken && <div className="prewrap"><span className="muted">Actuació:</span> {r.actionTaken}</div>}
              <div className="muted">Historial: {r.statusHistory.map(x => `${statuses[x.status]} (${new Date(x.at).toLocaleDateString('ca-ES')})`).join(' → ')}</div>
            </div>
            <div className="actions" style={{ marginTop: '0.75rem' }}>
              <span className="field" style={{ minWidth: '10rem' }}>
                <label className="field__hint" htmlFor={`status-${r.id}`}>Estat</label>
                <select id={`status-${r.id}`} value={r.status} onChange={e => update(r.id, r.version, e.target.value as IncidentStatus)}>{Object.entries(statuses).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
              </span>
              <button type="button" className="btn btn--quiet" disabled={busy || !!edit} onClick={() => startEdit(r.id, r.version, {
                type: r.type, severity: r.severity, title: r.title, description: r.description, action: r.actionTaken,
                when: localDateTimeInput(new Date(r.occurredAt)),
              })}>Editar</button>
            </div>
          </article>
        </li>
      ))}</ul>}
    </section>
  </>;
}
