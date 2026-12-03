import { useState, type FormEvent } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Link, useSearchParams } from 'react-router-dom';
import { useCatalog } from '../../app/useCatalog';
import { useHusbandry } from '../../app/useHusbandry';
import { todayLocal, formatDay } from '../../domain/text';
import type { Harvest, HarvestProduct, QuantityUnit } from '../../domain/types';
import { describeError } from '../../domain/errors';
import { ConfirmPanel } from '../../ui/ConfirmPanel';
import { Field } from '../../ui/Field';
import { PageHeader } from '../../ui/PageHeader';

const PRODUCT_LABELS: Record<HarvestProduct, string> = {
  honey: 'Mel', wax: 'Cera', pollen: 'Pol·len', propolis: 'Pròpolis', royal_jelly: 'Gelea reial',
};
const UNIT_LABELS: Record<QuantityUnit, string> = { kg: 'kg', l: 'litres' };
const qty = (n: number, unit: QuantityUnit) => `${n.toLocaleString('ca-ES')} ${unit === 'l' ? 'l' : 'kg'}`;

interface HarvestFormState {
  product: HarvestProduct;
  quantity: string;
  unit: QuantityUnit;
  harvestedOn: string;
  notes: string;
}

const emptyForm = (): HarvestFormState => ({ product: 'honey', quantity: '', unit: 'kg', harvestedOn: todayLocal(), notes: '' });

/** Registre de collites per apiari, amb el total acumulat per producte. */
export function HarvestsPage() {
  const catalog = useCatalog();
  const service = useHusbandry();
  const [params, setParams] = useSearchParams();
  const selectedApiaryId = params.get('apiari') ?? '';
  const apiaries = useLiveQuery(() => catalog.listApiaries(), [catalog]);
  const harvests = useLiveQuery(() => service.listHarvests(selectedApiaryId || undefined), [service, selectedApiaryId]);
  const totals = useLiveQuery(() => service.harvestTotals(selectedApiaryId || undefined), [service, selectedApiaryId]);
  const selectedApiary = apiaries?.find(({ apiary }) => apiary.id === selectedApiaryId)?.apiary;

  const [form, setForm] = useState<HarvestFormState>(emptyForm);
  const [edit, setEdit] = useState<{ id: string; version: number; data: HarvestFormState } | null>(null);
  const [deleting, setDeleting] = useState<Harvest | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true); setNotice(null);
    if (!selectedApiaryId) {
      setNotice({ kind: 'error', text: 'Selecciona l\'apiari del qual s\'ha collit.' });
      setBusy(false);
      return;
    }
    try {
      await service.createHarvest({
        apiaryId: selectedApiaryId,
        product: form.product,
        quantity: Number(form.quantity.replace(',', '.')),
        unit: form.unit,
        harvestedOn: form.harvestedOn,
        notes: form.notes,
      });
      setForm(emptyForm());
      setNotice({ kind: 'ok', text: 'Collita registrada correctament.' });
    } catch (error) {
      setNotice({ kind: 'error', text: describeError(error) });
    } finally { setBusy(false); }
  }

  async function saveEdit(event: FormEvent) {
    event.preventDefault();
    if (!edit) return;
    setBusy(true); setNotice(null);
    try {
      await service.updateHarvest(edit.id, { ...edit.data, quantity: Number(edit.data.quantity.replace(',', '.')) }, edit.version);
      setEdit(null);
      setNotice({ kind: 'ok', text: 'Collita actualitzada correctament.' });
    } catch (error) {
      setNotice({ kind: 'error', text: describeError(error) });
    } finally { setBusy(false); }
  }

  async function onDeleteHarvest() {
    if (!deleting) return;
    setBusy(true); setNotice(null);
    try {
      await service.removeHarvest(deleting.id, deleting.version);
      setDeleting(null);
      setNotice({ kind: 'ok', text: 'Collita enviada a la paperera: es pot restaurar des de la paperera.' });
    } catch (error) {
      setNotice({ kind: 'error', text: describeError(error) });
    } finally { setBusy(false); }
  }

  const startEdit = (harvest: Harvest) => {
    setDeleting(null);
    setEdit({
      id: harvest.id, version: harvest.version,
      data: {
        product: harvest.product, quantity: String(harvest.quantity), unit: harvest.unit,
        harvestedOn: harvest.harvestedOn, notes: harvest.notes,
      },
    });
  };

  return (
    <>
      <PageHeader title="Collites" subtitle="Producció registrada per apiari: mel, cera, pol·len, pròpolis i gelea reial" />
      <section className="section">
        <Field label="Mostrar les collites de">
          {(p) => (
            <select {...p} value={selectedApiaryId} onChange={(e) => setParams(e.target.value ? { apiari: e.target.value } : {})}>
              <option value="">Tots els apiaris</option>
              {apiaries?.map(({ apiary }) => <option key={apiary.id} value={apiary.id}>{apiary.name}</option>)}
            </select>
          )}
        </Field>
      </section>

      {notice && <p className={`status status--${notice.kind}`} role={notice.kind === 'error' ? 'alert' : 'status'}>{notice.text}</p>}

      {totals && totals.length > 0 && (
        <section className="section panel" aria-labelledby="h-totals">
          <h2 id="h-totals">{selectedApiary ? `Total collit a ${selectedApiary.name}` : 'Total collit a l\'explotació'}</h2>
          <ul className="module-list">
            {totals.map(({ product, unit, quantity }) => (
              <li key={`${product}-${unit}`} className="row">
                <span>{PRODUCT_LABELS[product]}</span>
                <strong>{qty(quantity, unit)}</strong>
              </li>
            ))}
          </ul>
        </section>
      )}

      {!edit && !deleting && (
        <section className="section" aria-labelledby="harvest-new">
          <h2 id="harvest-new">Registrar una collita</h2>
          {selectedApiaryId ? (
            <form className="form" onSubmit={submit}>
              <p className="field__hint">Apiari: {selectedApiary?.name ?? 'Apiari desconegut'}</p>
              <Field label="Producte">
                {(p) => (
                  <select {...p} value={form.product} onChange={(e) => setForm((f) => ({ ...f, product: e.target.value as HarvestProduct }))}>
                    {Object.entries(PRODUCT_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </select>
                )}
              </Field>
              <Field label="Quantitat">
                {(p) => <input {...p} type="number" min={0} step={0.1} value={form.quantity} onChange={(e) => setForm((f) => ({ ...f, quantity: e.target.value }))} required />}
              </Field>
              <Field label="Unitat">
                {(p) => (
                  <select {...p} value={form.unit} onChange={(e) => setForm((f) => ({ ...f, unit: e.target.value as QuantityUnit }))}>
                    {Object.entries(UNIT_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </select>
                )}
              </Field>
              <Field label="Data de collita">
                {(p) => <input {...p} type="date" value={form.harvestedOn} onChange={(e) => setForm((f) => ({ ...f, harvestedOn: e.target.value }))} required />}
              </Field>
              <Field label="Observacions" hint="Quadres extrets, campanya, madurats…">
                {(p) => <textarea {...p} rows={3} value={form.notes} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} />}
              </Field>
              <div className="actions">
                <button type="submit" className="btn" disabled={busy}>Registrar collita</button>
                {selectedApiaryId && <Link to={`/apiaris/${selectedApiaryId}`} className="btn btn--quiet">Tornar a l'apiari</Link>}
              </div>
            </form>
          ) : (
            <p className="field__hint">Selecciona primer l'apiari del qual vols registrar la collita.</p>
          )}
        </section>
      )}

      {edit && (
        <section className="section" aria-labelledby="harvest-edit">
          <h2 id="harvest-edit">Editar la collita</h2>
          <form className="form" onSubmit={saveEdit}>
            <Field label="Producte">
              {(p) => (
                <select {...p} value={edit.data.product} onChange={(e) => setEdit((c) => c && { ...c, data: { ...c.data, product: e.target.value as HarvestProduct } })}>
                  {Object.entries(PRODUCT_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              )}
            </Field>
            <Field label="Quantitat">
              {(p) => <input {...p} type="number" min={0} step={0.1} value={edit.data.quantity} onChange={(e) => setEdit((c) => c && { ...c, data: { ...c.data, quantity: e.target.value } })} required />}
            </Field>
            <Field label="Unitat">
              {(p) => (
                <select {...p} value={edit.data.unit} onChange={(e) => setEdit((c) => c && { ...c, data: { ...c.data, unit: e.target.value as QuantityUnit } })}>
                  {Object.entries(UNIT_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              )}
            </Field>
            <Field label="Data de collita">
              {(p) => <input {...p} type="date" value={edit.data.harvestedOn} onChange={(e) => setEdit((c) => c && { ...c, data: { ...c.data, harvestedOn: e.target.value } })} required />}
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
        <ConfirmPanel title="Enviar la collita a la paperera?" confirmLabel="Enviar a la paperera" busy={busy} onConfirm={onDeleteHarvest} onCancel={() => setDeleting(null)}>
          Es pot restaurar des de la paperera i conserva tot el seu historial.
        </ConfirmPanel>
      )}

      <section className="section" aria-labelledby="harvest-list">
        <h2 id="harvest-list">{selectedApiaryId ? `Collites de ${selectedApiary?.name ?? 'apiari'}` : 'Historial de collites'}</h2>
        {harvests === undefined || apiaries === undefined ? <p className="muted" role="status">Carregant…</p> : harvests.length === 0 ? (
          <p className="muted">Encara no hi ha collites registrades{selectedApiary ? ` per a l'apiari ${selectedApiary.name}` : ''}.</p>
        ) : (
          <ul className="module-list">
            {harvests.map((harvest) => {
              const apiary = apiaries.find(({ apiary: a }) => a.id === harvest.apiaryId)?.apiary;
              return (
                <li key={harvest.id}>
                  <article className="panel" style={{ padding: '1rem' }}>
                    <div className="facts">
                      <div><strong>{apiary?.name ?? 'Apiari desconegut'} · {PRODUCT_LABELS[harvest.product]}</strong> · <span className="tag">{qty(harvest.quantity, harvest.unit)}</span></div>
                      <div><span className="muted">Data:</span> {formatDay(harvest.harvestedOn)}</div>
                      {harvest.notes && <div className="prewrap">{harvest.notes}</div>}
                    </div>
                    <div className="actions" style={{ marginTop: '0.75rem' }}>
                      <button type="button" className="btn btn--quiet" disabled={busy} onClick={() => startEdit(harvest)}>Editar</button>
                      <button type="button" className="btn btn--quiet" disabled={busy} onClick={() => { setEdit(null); setDeleting(harvest); }}>Enviar a la paperera</button>
                    </div>
                    {!selectedApiaryId && apiary && <p><Link to={`/collites?apiari=${harvest.apiaryId}`}>Veure les collites de l'apiari</Link></p>}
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
