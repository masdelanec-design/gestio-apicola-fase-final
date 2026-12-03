import { useState, type FormEvent } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Link, useSearchParams } from 'react-router-dom';
import { useCatalog } from '../../app/useCatalog';
import { useHusbandry } from '../../app/useHusbandry';
import { TREATMENT_METHOD_LABELS, TREATMENT_TARGET_LABELS } from '../../domain/history';
import { todayLocal, formatDay } from '../../domain/text';
import type { Treatment, TreatmentMethod, TreatmentTarget } from '../../domain/types';
import { describeError } from '../../domain/errors';
import { ConfirmPanel } from '../../ui/ConfirmPanel';
import { Field } from '../../ui/Field';
import { PageHeader } from '../../ui/PageHeader';
import { Segmented } from '../../ui/Segmented';

const TARGET_LABELS = TREATMENT_TARGET_LABELS;
const METHOD_LABELS = TREATMENT_METHOD_LABELS;

interface TreatmentFormState {
  product: string;
  target: TreatmentTarget;
  method: TreatmentMethod;
  dose: string;
  appliedOn: string;
  completedOn: string;
  withdrawalDays: string;
  notes: string;
}

const emptyForm = (): TreatmentFormState => ({
  product: '', target: 'varroa', method: 'trickle', dose: '', appliedOn: todayLocal(),
  completedOn: '', withdrawalDays: '', notes: '',
});

/** Registre de tractaments sanitaris per rusc, o de cop a tot un apiari. */
export function TreatmentsPage() {
  const catalog = useCatalog();
  const service = useHusbandry();
  const [params, setParams] = useSearchParams();
  const selectedHiveId = params.get('rusc') ?? '';
  const hives = useLiveQuery(() => catalog.listHives(), [catalog]);
  const apiaries = useLiveQuery(() => catalog.listApiaries(), [catalog]);
  const treatments = useLiveQuery(() => service.listTreatments(selectedHiveId || undefined), [service, selectedHiveId]);
  const selectedHive = hives?.find(({ hive }) => hive.id === selectedHiveId)?.hive;

  const [scope, setScope] = useState<'rusc' | 'apiari'>('rusc');
  const [hiveId, setHiveId] = useState(selectedHiveId);
  const [apiaryId, setApiaryId] = useState('');
  const [form, setForm] = useState<TreatmentFormState>(emptyForm);
  const [edit, setEdit] = useState<{ id: string; version: number; data: TreatmentFormState } | null>(null);
  const [deleting, setDeleting] = useState<Treatment | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true); setNotice(null);
    const record = {
      product: form.product,
      target: form.target,
      method: form.method,
      dose: form.dose,
      appliedOn: form.appliedOn,
      completedOn: form.completedOn || null,
      withdrawalDays: form.withdrawalDays === '' ? null : Number(form.withdrawalDays),
      notes: form.notes,
    };
    try {
      if (scope === 'apiari') {
        if (!apiaryId) { setNotice({ kind: 'error', text: 'Selecciona l\'apiari al qual s\'aplica el tractament.' }); return; }
        const created = await service.createTreatmentsForApiary(apiaryId, record);
        setNotice({ kind: 'ok', text: `Tractament aplicat a ${created.length} ruscos de l'apiari, en una sola operació.` });
      } else {
        if (!hiveId) { setNotice({ kind: 'error', text: 'Selecciona el rusc tractat.' }); return; }
        await service.createTreatment({ ...record, hiveId });
        setNotice({ kind: 'ok', text: 'Tractament registrat correctament.' });
      }
      setForm(emptyForm());
    } catch (error) {
      setNotice({ kind: 'error', text: describeError(error) });
    } finally { setBusy(false); }
  }

  async function saveEdit(event: FormEvent) {
    event.preventDefault();
    if (!edit) return;
    setBusy(true); setNotice(null);
    try {
      await service.updateTreatment(edit.id, {
        ...edit.data,
        completedOn: edit.data.completedOn || null,
        withdrawalDays: edit.data.withdrawalDays === '' ? null : Number(edit.data.withdrawalDays),
      }, edit.version);
      setEdit(null);
      setNotice({ kind: 'ok', text: 'Tractament actualitzat correctament.' });
    } catch (error) {
      setNotice({ kind: 'error', text: describeError(error) });
    } finally { setBusy(false); }
  }

  async function onDeleteTreatment() {
    if (!deleting) return;
    setBusy(true); setNotice(null);
    try {
      await service.removeTreatment(deleting.id, deleting.version);
      setDeleting(null);
      setNotice({ kind: 'ok', text: 'Tractament enviat a la paperera: es pot restaurar des de la paperera.' });
    } catch (error) {
      setNotice({ kind: 'error', text: describeError(error) });
    } finally { setBusy(false); }
  }

  const startEdit = (treatment: Treatment) => {
    setDeleting(null);
    setEdit({
      id: treatment.id, version: treatment.version,
      data: {
        product: treatment.product, target: treatment.target, method: treatment.method, dose: treatment.dose,
        appliedOn: treatment.appliedOn, completedOn: treatment.completedOn ?? '',
        withdrawalDays: treatment.withdrawalDays === null ? '' : String(treatment.withdrawalDays),
        notes: treatment.notes,
      },
    });
  };

  return (
    <>
      <PageHeader title="Tractaments" subtitle="Registre sanitari per rusc: producte, via, dosi i retirada" />
      <section className="section">
        <Field label="Mostrar els tractaments de">
          {(p) => (
            <select {...p} value={selectedHiveId} onChange={(e) => { setParams(e.target.value ? { rusc: e.target.value } : {}); setHiveId(e.target.value || selectedHiveId); }}>
              <option value="">Tots els ruscos</option>
              {hives?.map(({ hive, apiaryName }) => (
                <option key={hive.id} value={hive.id}>{hive.code} · {apiaryName ?? 'Sense apiari'}</option>
              ))}
            </select>
          )}
        </Field>
      </section>

      {notice && <p className={`status status--${notice.kind}`} role={notice.kind === 'error' ? 'alert' : 'status'}>{notice.text}</p>}

      {!edit && !deleting && (
        <section className="section" aria-labelledby="treatment-new">
          <h2 id="treatment-new">Registrar un tractament</h2>
          <Segmented legend="Àmbit d'aplicació" value={scope} options={[{ value: 'rusc', label: 'Un rusc' }, { value: 'apiari', label: "Tot l'apiari" }]} onChange={setScope} />
          {scope === 'rusc' ? (
            <Field label="Rusc tractat" hint={selectedHive ? `${selectedHive.code} seleccionat des de la fitxa` : undefined}>
              {(p) => (
                <select {...p} value={hiveId} onChange={(e) => setHiveId(e.target.value)} required>
                  <option value="">Selecciona el rusc…</option>
                  {hives?.map(({ hive, apiaryName }) => (
                    <option key={hive.id} value={hive.id}>{hive.code} · {apiaryName ?? 'Sense apiari'}</option>
                  ))}
                </select>
              )}
            </Field>
          ) : (
            <Field label="Apiari tractat" hint="S'aplicarà el mateix tractament a tots els ruscos actius, en una sola operació.">
              {(p) => (
                <select {...p} value={apiaryId} onChange={(e) => setApiaryId(e.target.value)} required>
                  <option value="">Selecciona l'apiari…</option>
                  {apiaries?.map(({ apiary }) => <option key={apiary.id} value={apiary.id}>{apiary.name}</option>)}
                </select>
              )}
            </Field>
          )}
          <form className="form" onSubmit={submit}>
            <Field label="Producte" hint="Nom comercial o substància (àcid oxàlic, VarroMed, Apivar…)">
              {(p) => <input {...p} value={form.product} onChange={(e) => setForm((f) => ({ ...f, product: e.target.value }))} required autoComplete="off" />}
            </Field>
            <Field label="Contra què">
              {(p) => (
                <select {...p} value={form.target} onChange={(e) => setForm((f) => ({ ...f, target: e.target.value as TreatmentTarget }))}>
                  {Object.entries(TARGET_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              )}
            </Field>
            <Field label="Via d'aplicació">
              {(p) => (
                <select {...p} value={form.method} onChange={(e) => setForm((f) => ({ ...f, method: e.target.value as TreatmentMethod }))}>
                  {Object.entries(METHOD_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              )}
            </Field>
            <Field label="Dosi" hint="P. ex. 5 ml per colònia, 2 g per rusc">
              {(p) => <input {...p} value={form.dose} onChange={(e) => setForm((f) => ({ ...f, dose: e.target.value }))} autoComplete="off" />}
            </Field>
            <Field label="Data d'aplicació">
              {(p) => <input {...p} type="date" value={form.appliedOn} onChange={(e) => setForm((f) => ({ ...f, appliedOn: e.target.value }))} required />}
            </Field>
            <Field label="Data de finalització" hint="Només per a tractaments prolongats (tires)">
              {(p) => <input {...p} type="date" value={form.completedOn} min={form.appliedOn} onChange={(e) => setForm((f) => ({ ...f, completedOn: e.target.value }))} />}
            </Field>
            <Field label="Dies de retirada" hint="Temps de carència abans de collir mel (0 si no aplica)">
              {(p) => <input {...p} type="number" min={0} max={365} value={form.withdrawalDays} onChange={(e) => setForm((f) => ({ ...f, withdrawalDays: e.target.value }))} />}
            </Field>
            <Field label="Observacions">
              {(p) => <textarea {...p} rows={3} value={form.notes} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} />}
            </Field>
            <div className="actions">
              <button type="submit" className="btn" disabled={busy}>{scope === 'apiari' ? "Aplicar a tot l'apiari" : 'Registrar tractament'}</button>
              {selectedHiveId && <Link to={`/ruscos/${selectedHiveId}`} className="btn btn--quiet">Tornar al rusc</Link>}
            </div>
          </form>
        </section>
      )}

      {edit && (
        <section className="section" aria-labelledby="treatment-edit">
          <h2 id="treatment-edit">Editar el tractament</h2>
          <form className="form" onSubmit={saveEdit}>
            <Field label="Producte">
              {(p) => <input {...p} value={edit.data.product} onChange={(e) => setEdit((c) => c && { ...c, data: { ...c.data, product: e.target.value } })} required autoComplete="off" />}
            </Field>
            <Field label="Contra què">
              {(p) => (
                <select {...p} value={edit.data.target} onChange={(e) => setEdit((c) => c && { ...c, data: { ...c.data, target: e.target.value as TreatmentTarget } })}>
                  {Object.entries(TARGET_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              )}
            </Field>
            <Field label="Via d'aplicació">
              {(p) => (
                <select {...p} value={edit.data.method} onChange={(e) => setEdit((c) => c && { ...c, data: { ...c.data, method: e.target.value as TreatmentMethod } })}>
                  {Object.entries(METHOD_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              )}
            </Field>
            <Field label="Dosi">
              {(p) => <input {...p} value={edit.data.dose} onChange={(e) => setEdit((c) => c && { ...c, data: { ...c.data, dose: e.target.value } })} autoComplete="off" />}
            </Field>
            <Field label="Data d'aplicació">
              {(p) => <input {...p} type="date" value={edit.data.appliedOn} onChange={(e) => setEdit((c) => c && { ...c, data: { ...c.data, appliedOn: e.target.value } })} required />}
            </Field>
            <Field label="Data de finalització">
              {(p) => <input {...p} type="date" value={edit.data.completedOn} min={edit.data.appliedOn} onChange={(e) => setEdit((c) => c && { ...c, data: { ...c.data, completedOn: e.target.value } })} />}
            </Field>
            <Field label="Dies de retirada">
              {(p) => <input {...p} type="number" min={0} max={365} value={edit.data.withdrawalDays} onChange={(e) => setEdit((c) => c && { ...c, data: { ...c.data, withdrawalDays: e.target.value } })} />}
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
        <ConfirmPanel title="Enviar el tractament a la paperera?" confirmLabel="Enviar a la paperera" busy={busy} onConfirm={onDeleteTreatment} onCancel={() => setDeleting(null)}>
          Es pot restaurar des de la paperera i conserva tot el seu historial.
        </ConfirmPanel>
      )}

      <section className="section" aria-labelledby="treatment-list">
        <h2 id="treatment-list">{selectedHiveId ? `Tractaments de ${selectedHive?.code ?? 'rusc'}` : 'Historial de tractaments'}</h2>
        {treatments === undefined || hives === undefined ? <p className="muted" role="status">Carregant…</p> : treatments.length === 0 ? (
          <p className="muted">Encara no hi ha tractaments registrats{selectedHive ? ` per al rusc ${selectedHive.code}` : ''}.</p>
        ) : (
          <ul className="module-list">
            {treatments.map((treatment) => {
              const hive = hives.find(({ hive: h }) => h.id === treatment.hiveId)?.hive;
              return (
                <li key={treatment.id}>
                  <article className="panel" style={{ padding: '1rem' }}>
                    <div className="facts">
                      <div><strong>{hive?.code ?? 'Rusc desconegut'} · {treatment.product}</strong> · <span className="tag">{TARGET_LABELS[treatment.target]}</span></div>
                      <div><span className="muted">Data:</span> {formatDay(treatment.appliedOn)}{treatment.completedOn ? ` → ${formatDay(treatment.completedOn)}` : ''}</div>
                      <div><span className="muted">Via:</span> {METHOD_LABELS[treatment.method]} · <span className="muted">Dosi:</span> {treatment.dose || '—'}</div>
                      {treatment.withdrawalDays !== null && <div><span className="muted">Retirada:</span> {treatment.withdrawalDays} dies</div>}
                      {treatment.notes && <div className="prewrap">{treatment.notes}</div>}
                    </div>
                    <div className="actions" style={{ marginTop: '0.75rem' }}>
                      <button type="button" className="btn btn--quiet" disabled={busy} onClick={() => startEdit(treatment)}>Editar</button>
                      <button type="button" className="btn btn--quiet" disabled={busy} onClick={() => { setEdit(null); setDeleting(treatment); }}>Enviar a la paperera</button>
                    </div>
                    {!selectedHiveId && hive && <p><Link to={`/tractaments?rusc=${treatment.hiveId}`}>Veure els tractaments del rusc</Link></p>}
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
