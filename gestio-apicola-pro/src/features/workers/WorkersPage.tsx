import { useState, type FormEvent } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useCan, useSession } from '../../app/useSession';
import { useWorkers } from '../../app/useWorkers';
import { describeError } from '../../domain/errors';
import { ENTITY_LABELS, OPERATION_LABELS } from '../../domain/history';
import {
  PERMISSION_LABELS, WORKER_ROLE_DESCRIPTIONS, WORKER_ROLE_LABELS, WORKER_ROLES, roleCan,
  type Permission, type WorkerRole,
} from '../../domain/permissions';
import type { Worker } from '../../domain/types';
import { ConfirmPanel } from '../../ui/ConfirmPanel';
import { Field } from '../../ui/Field';
import { PageHeader } from '../../ui/PageHeader';
import { Segmented } from '../../ui/Segmented';

const dateTime = new Intl.DateTimeFormat('ca', { dateStyle: 'medium', timeStyle: 'short' });
const when = (iso: string) => dateTime.format(new Date(iso));

interface WorkerFormState {
  name: string;
  phone: string;
  role: WorkerRole;
  active: 'active' | 'inactive';
  notes: string;
}

const emptyForm = (): WorkerFormState => ({ name: '', phone: '', role: 'field', active: 'active', notes: '' });

const formRecord = (form: WorkerFormState) => ({
  name: form.name,
  phone: form.phone,
  role: form.role,
  active: form.active === 'active',
  notes: form.notes,
});

interface WorkerRow {
  worker: Worker;
  activity: { total: number; entries: Array<{ at: string; entry: { id: string; entity: keyof typeof ENTITY_LABELS; operation: keyof typeof OPERATION_LABELS } }> };
}

/**
 * Mòdul «Treballadors» (Fase 6): perfils de les persones de l'explotació, usuari actiu del dispositiu
 * (qui firma les escriptures) i traçabilitat dels canvis que ha firmat cadascú.
 */
export function WorkersPage() {
  const service = useWorkers();
  const session = useSession();
  const can = useCan();
  const canManage = can('manage_workers');

  const rows = useLiveQuery(async (): Promise<WorkerRow[]> => {
    const workers = await service.listWorkers({ includeInactive: true });
    return Promise.all(workers.map(async (worker) => ({
      worker,
      activity: await service.workerActivity(worker.id, 3),
    })));
  }, [service]);
  const selectable = useLiveQuery(() => service.listWorkers(), [service]);

  const [form, setForm] = useState<WorkerFormState>(emptyForm);
  const [edit, setEdit] = useState<{ id: string; version: number; data: WorkerFormState } | null>(null);
  const [deleting, setDeleting] = useState<Worker | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  const setField = <K extends keyof WorkerFormState>(key: K) => (value: WorkerFormState[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true); setNotice(null);
    try {
      await service.createWorker(formRecord(form));
      setForm(emptyForm());
      setNotice({ kind: 'ok', text: 'Treballador afegit correctament.' });
    } catch (error) {
      setNotice({ kind: 'error', text: describeError(error) });
    } finally { setBusy(false); }
  }

  async function saveEdit(event: FormEvent) {
    event.preventDefault();
    if (!edit) return;
    setBusy(true); setNotice(null);
    try {
      await service.updateWorker(edit.id, formRecord(edit.data), edit.version);
      setEdit(null);
      setNotice({ kind: 'ok', text: 'Treballador actualitzat correctament.' });
    } catch (error) {
      setNotice({ kind: 'error', text: describeError(error) });
    } finally { setBusy(false); }
  }

  async function onDeleteWorker() {
    if (!deleting) return;
    setBusy(true); setNotice(null);
    try {
      await service.removeWorker(deleting.id, deleting.version);
      setDeleting(null);
      setNotice({ kind: 'ok', text: 'Treballador enviat a la paperera: es pot restaurar des de la paperera.' });
    } catch (error) {
      setNotice({ kind: 'error', text: describeError(error) });
    } finally { setBusy(false); }
  }

  async function onSetActive(value: string) {
    setBusy(true); setNotice(null);
    try {
      await service.setActiveWorker(value || null);
      setNotice({ kind: 'ok', text: value
        ? 'Usuari actiu canviat: els propers registres els firmarà aquest treballador.'
        : 'Ja no hi ha usuari actiu: els registres es guarden sense autoria.' });
    } catch (error) {
      setNotice({ kind: 'error', text: describeError(error) });
    } finally { setBusy(false); }
  }

  const startEdit = (worker: Worker) => {
    setDeleting(null);
    setEdit({
      id: worker.id, version: worker.version,
      data: {
        name: worker.name, phone: worker.phone, role: worker.role,
        active: worker.active ? 'active' : 'inactive', notes: worker.notes,
      },
    });
  };

  const setEditField = (key: keyof WorkerFormState) => (value: WorkerFormState[keyof WorkerFormState]) =>
    setEdit((current) => current && { ...current, data: { ...current.data, [key]: value } });

  const PERMISSION_ORDER: Permission[] = ['manage_workers', 'manage_inventory', 'field_write', 'data_safety'];
  const permissionsOf = (role: WorkerRole): string[] =>
    PERMISSION_ORDER.filter((p) => roleCan(role, p)).map((p) => PERMISSION_LABELS[p]);

  return (
    <>
      <PageHeader title="Treballadors" subtitle="Perfils, permisos i traçabilitat de qui registra cada canvi" />
      <p className="muted">
        Els rols organitzen la feina i diuen qui firma cada registre; no xifren ni protegeixen les dades del dispositiu.
      </p>

      {notice && <p className={`status status--${notice.kind}`} role={notice.kind === 'error' ? 'alert' : 'status'}>{notice.text}</p>}

      <section className="section" aria-labelledby="h-active-user">
        <h2 id="h-active-user">Usuari actiu</h2>
        <dl className="panel facts">
          {session.worker ? (
            <>
              <div><dt>Treballador</dt><dd>{session.worker.name}</dd></div>
              <div><dt>Rol</dt><dd>{WORKER_ROLE_LABELS[session.worker.role]}</dd></div>
              <div><dt>Permisos</dt><dd>{permissionsOf(session.worker.role).join(' · ')}</dd></div>
            </>
          ) : (
            <div><dt>Treballador</dt><dd>Cap: els registres es guarden sense autoria, com fins a la versió 0.7.</dd></div>
          )}
        </dl>
        <Field label="Qui fa servir ara el dispositiu?" hint="Tria qui firma els registres des d'ara. Es pot canviar sempre.">
          {(p) => (
            <select {...p} value={session.worker?.id ?? ''} disabled={busy} onChange={(e) => void onSetActive(e.target.value)}>
              <option value="">— Cap usuari —</option>
              {selectable?.map((worker) => (
                <option key={worker.id} value={worker.id}>{worker.name} · {WORKER_ROLE_LABELS[worker.role]}</option>
              ))}
            </select>
          )}
        </Field>
        {session.worker && <p className="muted">{WORKER_ROLE_DESCRIPTIONS[session.worker.role]}</p>}
      </section>

      {canManage && !edit && !deleting && (
        <section className="section" aria-labelledby="worker-new">
          <h2 id="worker-new">Afegir un treballador</h2>
          <form className="form" onSubmit={submit}>
            <Field label="Nom">
              {(p) => <input {...p} value={form.name} onChange={(e) => setField('name')(e.target.value)} required autoComplete="off" />}
            </Field>
            <Field label="Telèfon" hint="Opcional, per contactar-lo al camp">
              {(p) => <input {...p} value={form.phone} onChange={(e) => setField('phone')(e.target.value)} inputMode="tel" autoComplete="off" />}
            </Field>
            <Segmented legend="Rol" value={form.role} onChange={setField('role')}
              options={WORKER_ROLES.map((role) => ({ value: role, label: WORKER_ROLE_LABELS[role] }))} />
            <Segmented legend="Estat del treballador" value={form.active} onChange={setField('active')}
              options={[{ value: 'active', label: 'Actiu' }, { value: 'inactive', label: 'De baixa' }]} />
            <Field label="Observacions">
              {(p) => <textarea {...p} rows={3} value={form.notes} onChange={(e) => setField('notes')(e.target.value)} />}
            </Field>
            <div className="actions">
              <button type="submit" className="btn" disabled={busy}>Afegir treballador</button>
            </div>
          </form>
        </section>
      )}

      {canManage && edit && (
        <section className="section" aria-labelledby="worker-edit">
          <h2 id="worker-edit">Editar el treballador</h2>
          <form className="form" onSubmit={saveEdit}>
            <Field label="Nom">
              {(p) => <input {...p} value={edit.data.name} onChange={(e) => setEditField('name')(e.target.value)} required autoComplete="off" />}
            </Field>
            <Field label="Telèfon">
              {(p) => <input {...p} value={edit.data.phone} onChange={(e) => setEditField('phone')(e.target.value)} inputMode="tel" autoComplete="off" />}
            </Field>
            <Segmented legend="Rol" value={edit.data.role} onChange={setEditField('role')}
              options={WORKER_ROLES.map((role) => ({ value: role, label: WORKER_ROLE_LABELS[role] }))} />
            <Segmented legend="Estat del treballador" value={edit.data.active} onChange={setEditField('active')}
              options={[{ value: 'active', label: 'Actiu' }, { value: 'inactive', label: 'De baixa' }]} />
            <Field label="Observacions">
              {(p) => <textarea {...p} rows={3} value={edit.data.notes} onChange={(e) => setEditField('notes')(e.target.value)} />}
            </Field>
            <div className="actions">
              <button type="submit" className="btn" disabled={busy}>Guardar canvis</button>
              <button type="button" className="btn btn--quiet" onClick={() => setEdit(null)} disabled={busy}>Cancel·lar</button>
            </div>
          </form>
        </section>
      )}

      {canManage && deleting && (
        <ConfirmPanel title="Enviar el treballador a la paperera?" confirmLabel="Enviar a la paperera" busy={busy} onConfirm={onDeleteWorker} onCancel={() => setDeleting(null)}>
          Es pot restaurar des de la paperera; el seu historial i els canvis que ha firmat es conserven.
        </ConfirmPanel>
      )}

      <section className="section" aria-labelledby="worker-list">
        <h2 id="worker-list">Persones de l'explotació</h2>
        {!canManage && <p className="muted">Només el propietari pot crear o editar perfils; tu només els consultes.</p>}
        {rows === undefined ? <p className="muted" role="status">Carregant…</p> : rows.length === 0 ? (
          <aside className="notice">
            <h2>Encara no hi ha treballadors</h2>
            <p>Crea els perfils per saber qui registra cada canvi i repartir la feina per rols.</p>
          </aside>
        ) : (
          <ul className="module-list">
            {rows.map(({ worker, activity }) => {
              const isCurrent = session.worker?.id === worker.id;
              return (
                <li key={worker.id}>
                  <article className="panel" style={{ padding: '1rem' }}>
                    <div className="facts">
                      <div>
                        <strong>{worker.name}{isCurrent && ' (usuari actiu)'}</strong> · <span className="tag">{WORKER_ROLE_LABELS[worker.role]}</span>
                        {!worker.active && <span className="tag">De baixa</span>}
                      </div>
                      {worker.phone && <div><span className="muted">Telèfon:</span> {worker.phone}</div>}
                      <div>
                        <span className="muted">Canvis firmats:</span> {activity.total}
                        {activity.entries.length > 0 && <> · l'últim el {when(activity.entries[0].at)}</>}
                      </div>
                      {worker.notes && <div className="prewrap">{worker.notes}</div>}
                    </div>
                    {activity.entries.length > 0 && (
                      <ul className="detail-list">
                        {activity.entries.map(({ at, entry }) => (
                          <li key={entry.id}>{when(at)} — {ENTITY_LABELS[entry.entity]}: {OPERATION_LABELS[entry.operation].toLowerCase()}</li>
                        ))}
                      </ul>
                    )}
                    <div className="actions" style={{ marginTop: '0.75rem' }}>
                      {!isCurrent && worker.active && (
                        <button type="button" className="btn btn--quiet" disabled={busy} onClick={() => void onSetActive(worker.id)}>
                          Fer-lo usuari actiu
                        </button>
                      )}
                      {canManage && (
                        <>
                          <button type="button" className="btn btn--quiet" disabled={busy} onClick={() => startEdit(worker)}>Editar</button>
                          <button type="button" className="btn btn--quiet" disabled={busy} onClick={() => { setEdit(null); setDeleting(worker); }}>Enviar a la paperera</button>
                        </>
                      )}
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
