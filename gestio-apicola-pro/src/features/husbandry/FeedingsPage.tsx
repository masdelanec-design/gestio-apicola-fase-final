import { useState, type FormEvent } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Link, useSearchParams } from 'react-router-dom';
import { useCatalog } from '../../app/useCatalog';
import { useHusbandry } from '../../app/useHusbandry';
import { todayLocal, formatDay } from '../../domain/text';
import type { Feeding, FeedingKind, QuantityUnit } from '../../domain/types';
import { describeError } from '../../domain/errors';
import { ConfirmPanel } from '../../ui/ConfirmPanel';
import { Field } from '../../ui/Field';
import { PageHeader } from '../../ui/PageHeader';
import { Segmented } from '../../ui/Segmented';

const KIND_LABELS: Record<FeedingKind, string> = {
  syrup: 'Síropa (líquida)', fondant: 'Fondant (sòlid)', pollen_patty: 'Pasta de pol·len (proteica)', other: 'Altra',
};
const UNIT_LABELS: Record<QuantityUnit, string> = { kg: 'kg', l: 'litres' };
const qty = (n: number, unit: QuantityUnit) => `${n.toLocaleString('ca-ES')} ${unit === 'l' ? 'l' : 'kg'}`;

interface FeedingFormState {
  kind: FeedingKind;
  amount: string;
  unit: QuantityUnit;
  fedOn: string;
  notes: string;
}

const emptyForm = (): FeedingFormState => ({ kind: 'syrup', amount: '', unit: 'l', fedOn: todayLocal(), notes: '' });

/** Registre d'alimentacions per rusc, o de cop a tot un apiari. */
export function FeedingsPage() {
  const catalog = useCatalog();
  const service = useHusbandry();
  const [params, setParams] = useSearchParams();
  const selectedHiveId = params.get('rusc') ?? '';
  const hives = useLiveQuery(() => catalog.listHives(), [catalog]);
  const apiaries = useLiveQuery(() => catalog.listApiaries(), [catalog]);
  const feedings = useLiveQuery(() => service.listFeedings(selectedHiveId || undefined), [service, selectedHiveId]);
  const selectedHive = hives?.find(({ hive }) => hive.id === selectedHiveId)?.hive;

  const [scope, setScope] = useState<'rusc' | 'apiari'>('rusc');
  const [hiveId, setHiveId] = useState(selectedHiveId);
  const [apiaryId, setApiaryId] = useState('');
  const [form, setForm] = useState<FeedingFormState>(emptyForm);
  const [edit, setEdit] = useState<{ id: string; version: number; data: FeedingFormState } | null>(null);
  const [deleting, setDeleting] = useState<Feeding | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true); setNotice(null);
    const record = {
      kind: form.kind,
      amount: Number(form.amount.replace(',', '.')),
      unit: form.unit,
      fedOn: form.fedOn,
      notes: form.notes,
    };
    try {
      if (scope === 'apiari') {
        if (!apiaryId) { setNotice({ kind: 'error', text: 'Selecciona l\'apiari que vols alimentar.' }); return; }
        const created = await service.createFeedingsForApiary(apiaryId, record);
        setNotice({ kind: 'ok', text: `Alimentació registrada per a ${created.length} ruscos de l'apiari, en una sola operació.` });
      } else {
        if (!hiveId) { setNotice({ kind: 'error', text: 'Selecciona el rusc alimentat.' }); return; }
        await service.createFeeding({ ...record, hiveId });
        setNotice({ kind: 'ok', text: 'Alimentació registrada correctament.' });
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
      await service.updateFeeding(edit.id, { ...edit.data, amount: Number(edit.data.amount.replace(',', '.')) }, edit.version);
      setEdit(null);
      setNotice({ kind: 'ok', text: 'Alimentació actualitzada correctament.' });
    } catch (error) {
      setNotice({ kind: 'error', text: describeError(error) });
    } finally { setBusy(false); }
  }

  async function onDeleteFeeding() {
    if (!deleting) return;
    setBusy(true); setNotice(null);
    try {
      await service.removeFeeding(deleting.id, deleting.version);
      setDeleting(null);
      setNotice({ kind: 'ok', text: 'Alimentació enviada a la paperera: es pot restaurar des de la paperera.' });
    } catch (error) {
      setNotice({ kind: 'error', text: describeError(error) });
    } finally { setBusy(false); }
  }

  const startEdit = (feeding: Feeding) => {
    setDeleting(null);
    setEdit({
      id: feeding.id, version: feeding.version,
      data: {
        kind: feeding.kind, amount: String(feeding.amount), unit: feeding.unit,
        fedOn: feeding.fedOn, notes: feeding.notes,
      },
    });
  };

  return (
    <>
      <PageHeader title="Alimentació" subtitle="Subministraments de síropa, fondant o pasta de pol·len per rusc" />
      <section className="section">
        <Field label="Mostrar les alimentacions de">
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
        <section className="section" aria-labelledby="feeding-new">
          <h2 id="feeding-new">Registrar una alimentació</h2>
          <Segmented legend="Àmbit d'aplicació" value={scope} options={[{ value: 'rusc', label: 'Un rusc' }, { value: 'apiari', label: "Tot l'apiari" }]} onChange={setScope} />
          {scope === 'rusc' ? (
            <Field label="Rusc alimentat" hint={selectedHive ? `${selectedHive.code} seleccionat des de la fitxa` : undefined}>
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
            <Field label="Apiari alimentat" hint="S'alimentaran tots els ruscos actius amb el mateix producte, en una sola operació.">
              {(p) => (
                <select {...p} value={apiaryId} onChange={(e) => setApiaryId(e.target.value)} required>
                  <option value="">Selecciona l'apiari…</option>
                  {apiaries?.map(({ apiary }) => <option key={apiary.id} value={apiary.id}>{apiary.name}</option>)}
                </select>
              )}
            </Field>
          )}
          <form className="form" onSubmit={submit}>
            <Field label="Tipus d'aliment">
              {(p) => (
                <select {...p} value={form.kind} onChange={(e) => setForm((f) => ({ ...f, kind: e.target.value as FeedingKind }))}>
                  {Object.entries(KIND_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              )}
            </Field>
            <Field label="Quantitat" hint="P. ex. 2 per a dues unitats (kg o litres segons el tipus)">
              {(p) => <input {...p} type="number" min={0} step={0.1} value={form.amount} onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))} required />}
            </Field>
            <Field label="Unitat">
              {(p) => (
                <select {...p} value={form.unit} onChange={(e) => setForm((f) => ({ ...f, unit: e.target.value as QuantityUnit }))}>
                  {Object.entries(UNIT_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              )}
            </Field>
            <Field label="Data de l'alimentació">
              {(p) => <input {...p} type="date" value={form.fedOn} onChange={(e) => setForm((f) => ({ ...f, fedOn: e.target.value }))} required />}
            </Field>
            <Field label="Observacions">
              {(p) => <textarea {...p} rows={3} value={form.notes} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} />}
            </Field>
            <div className="actions">
              <button type="submit" className="btn" disabled={busy}>{scope === 'apiari' ? "Alimentar tot l'apiari" : 'Registrar alimentació'}</button>
              {selectedHiveId && <Link to={`/ruscos/${selectedHiveId}`} className="btn btn--quiet">Tornar al rusc</Link>}
            </div>
          </form>
        </section>
      )}

      {edit && (
        <section className="section" aria-labelledby="feeding-edit">
          <h2 id="feeding-edit">Editar l'alimentació</h2>
          <form className="form" onSubmit={saveEdit}>
            <Field label="Tipus d'aliment">
              {(p) => (
                <select {...p} value={edit.data.kind} onChange={(e) => setEdit((c) => c && { ...c, data: { ...c.data, kind: e.target.value as FeedingKind } })}>
                  {Object.entries(KIND_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              )}
            </Field>
            <Field label="Quantitat">
              {(p) => <input {...p} type="number" min={0} step={0.1} value={edit.data.amount} onChange={(e) => setEdit((c) => c && { ...c, data: { ...c.data, amount: e.target.value } })} required />}
            </Field>
            <Field label="Unitat">
              {(p) => (
                <select {...p} value={edit.data.unit} onChange={(e) => setEdit((c) => c && { ...c, data: { ...c.data, unit: e.target.value as QuantityUnit } })}>
                  {Object.entries(UNIT_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              )}
            </Field>
            <Field label="Data de l'alimentació">
              {(p) => <input {...p} type="date" value={edit.data.fedOn} onChange={(e) => setEdit((c) => c && { ...c, data: { ...c.data, fedOn: e.target.value } })} required />}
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
        <ConfirmPanel title="Enviar l'alimentació a la paperera?" confirmLabel="Enviar a la paperera" busy={busy} onConfirm={onDeleteFeeding} onCancel={() => setDeleting(null)}>
          Es pot restaurar des de la paperera i conserva tot el seu historial.
        </ConfirmPanel>
      )}

      <section className="section" aria-labelledby="feeding-list">
        <h2 id="feeding-list">{selectedHiveId ? `Alimentacions de ${selectedHive?.code ?? 'rusc'}` : 'Historial d\'alimentacions'}</h2>
        {feedings === undefined || hives === undefined ? <p className="muted" role="status">Carregant…</p> : feedings.length === 0 ? (
          <p className="muted">Encara no hi ha alimentacions registrades{selectedHive ? ` per al rusc ${selectedHive.code}` : ''}.</p>
        ) : (
          <ul className="module-list">
            {feedings.map((feeding) => {
              const hive = hives.find(({ hive: h }) => h.id === feeding.hiveId)?.hive;
              return (
                <li key={feeding.id}>
                  <article className="panel" style={{ padding: '1rem' }}>
                    <div className="facts">
                      <div><strong>{hive?.code ?? 'Rusc desconegut'} · {KIND_LABELS[feeding.kind]}</strong> · <span className="tag">{qty(feeding.amount, feeding.unit)}</span></div>
                      <div><span className="muted">Data:</span> {formatDay(feeding.fedOn)}</div>
                      {feeding.notes && <div className="prewrap">{feeding.notes}</div>}
                    </div>
                    <div className="actions" style={{ marginTop: '0.75rem' }}>
                      <button type="button" className="btn btn--quiet" disabled={busy} onClick={() => startEdit(feeding)}>Editar</button>
                      <button type="button" className="btn btn--quiet" disabled={busy} onClick={() => { setEdit(null); setDeleting(feeding); }}>Enviar a la paperera</button>
                    </div>
                    {!selectedHiveId && hive && <p><Link to={`/alimentacio?rusc=${feeding.hiveId}`}>Veure les alimentacions del rusc</Link></p>}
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
