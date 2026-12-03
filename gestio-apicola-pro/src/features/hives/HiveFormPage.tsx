import { useEffect, useState, type FormEvent } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useCatalog } from '../../app/useCatalog';
import { useCan } from '../../app/useSession';
import { KIND_LABELS, STATUS_LABELS, STRENGTH_LABELS, STRENGTH_ORDER } from '../../domain/colony';
import { makeCodes, todayLocal } from '../../domain/text';
import type { ColonyKind, ColonyStatus, ColonyStrength } from '../../domain/types';
import { Field } from '../../ui/Field';
import { PageHeader } from '../../ui/PageHeader';
import { Segmented } from '../../ui/Segmented';
import { StrengthHex } from '../../ui/StrengthHex';
import { fieldErrorsFrom, summaryError } from '../shared/forms';

const FIELDS = ['code', 'apiaryId', 'kind', 'strength', 'status', 'origin', 'registeredOn', 'qrCode', 'notes'];

export function HiveFormPage() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const catalog = useCatalog();
  const can = useCan();
  const navigate = useNavigate();
  const editing = id !== undefined;
  const apiaries = useLiveQuery(() => catalog.listActiveApiaries(), [catalog]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'missing'>(editing ? 'loading' : 'ready');
  const [version, setVersion] = useState<number | undefined>(undefined);
  const [multiple, setMultiple] = useState(false);
  const [form, setForm] = useState({
    code: '', prefix: '', start: '1', count: '10', apiaryId: params.get('apiari') ?? '',
    kind: 'hive' as ColonyKind, strength: 'medium' as ColonyStrength, status: 'active' as ColonyStatus,
    origin: '', registeredOn: todayLocal(), qrCode: '', notes: '',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof typeof form>(key: K) => (value: (typeof form)[K]) => setForm((f) => ({ ...f, [key]: value }));
  const text = (key: 'code' | 'prefix' | 'start' | 'count' | 'apiaryId' | 'origin' | 'registeredOn' | 'qrCode' | 'notes') =>
    (e: { target: { value: string } }) => set(key)(e.target.value);

  useEffect(() => {
    if (!id) return;
    void catalog.getHive(id).then((h) => {
      if (!h || h.deletedAt) { setStatus('missing'); return; }
      setForm((f) => ({ ...f, code: h.code, apiaryId: h.apiaryId ?? '', kind: h.kind, strength: h.strength, status: h.status, origin: h.origin, registeredOn: h.registeredOn, qrCode: h.qrCode ?? '', notes: h.notes }));
      setVersion(h.version);
      setStatus('ready');
    });
  }, [id, catalog]);

  const codes = multiple ? makeCodes(form.prefix, Number(form.start), Number(form.count)) : null;

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setBusy(true); setErrors({}); setFormError('');
    try {
      const common = {
        apiaryId: form.apiaryId || null, kind: form.kind, strength: form.strength, status: form.status,
        origin: form.origin, registeredOn: form.registeredOn, notes: form.notes,
      };
      if (multiple) {
        if (!codes) { setErrors({ code: 'Indica un número inicial vàlid i una quantitat entre 1 i 500.' }); setBusy(false); return; }
        await catalog.createHives(codes.map((code) => ({ ...common, code, qrCode: null })));
        navigate(form.apiaryId ? `/ruscos?apiari=${form.apiaryId}` : '/ruscos');
        return;
      }
      const input = { ...common, code: form.code, qrCode: form.qrCode.trim() || null };
      const saved = editing ? await catalog.updateHive(id, input, version) : await catalog.createHive(input);
      navigate(`/ruscos/${saved.id}`);
    } catch (error) {
      setErrors(fieldErrorsFrom(error));
      setFormError(summaryError(error, FIELDS));
      setBusy(false);
    }
  }

  if (!can('manage_inventory')) {
    return (
      <>
        <PageHeader title={editing ? 'Editar rusc' : 'Nou rusc'} />
        <aside className="notice">
          <h2>Aquest rol no pot gestionar els ruscos</h2>
          <p>Gestionar ruscos i apiaris correspon al propietari o a l'encarregat. Els registres de camp segueixen estant disponibles.</p>
          <div className="actions"><Link to="/ruscos" className="btn">Tornar als ruscos</Link></div>
        </aside>
      </>
    );
  }
  if (status === 'loading') return <p className="muted" role="status">Carregant…</p>;
  if (status === 'missing') return <><PageHeader title="Rusc no trobat" /><p><Link to="/ruscos" className="btn">Tornar als ruscos</Link></p></>;

  return (
    <>
      <PageHeader title={editing ? 'Editar rusc' : multiple ? 'Alta múltiple de ruscos' : 'Nou rusc'} />
      <form className="form" onSubmit={onSubmit} noValidate>
        {formError && <p className="form__alert" role="alert">{formError}</p>}
        {!editing && (
          <Segmented legend="Quants en vols donar d'alta?" value={multiple ? 'multiple' : 'single'} onChange={(v) => setMultiple(v === 'multiple')}
            options={[{ value: 'single', label: 'Un de sol' }, { value: 'multiple', label: 'Diversos' }]} />
        )}
        {multiple ? (
          <>
            <Field label="Prefix del codi" error={errors.code} hint="Ex.: «N-» o «A1-»">
              {(p) => <input {...p} value={form.prefix} onChange={text('prefix')} autoComplete="off" />}
            </Field>
            <div className="form__row">
              <Field label="Número inicial">{(p) => <input {...p} value={form.start} onChange={text('start')} inputMode="numeric" />}</Field>
              <Field label="Quantitat">{(p) => <input {...p} value={form.count} onChange={text('count')} inputMode="numeric" />}</Field>
            </div>
            <p className="muted">{codes ? `Es crearan ${codes.length} codis: ${codes[0]} … ${codes[codes.length - 1]}` : 'Revisa el número inicial i la quantitat (màxim 500).'}</p>
          </>
        ) : (
          <Field label="Codi" error={errors.code}>
            {(p) => <input {...p} value={form.code} onChange={text('code')} autoComplete="off" required />}
          </Field>
        )}
        <Field label="Apiari" error={errors.apiaryId}>
          {(p) => (
            <select {...p} value={form.apiaryId} onChange={text('apiaryId')}>
              <option value="">Sense apiari</option>
              {apiaries?.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          )}
        </Field>
        <Segmented legend="Tipus" value={form.kind} onChange={set('kind')}
          options={(Object.keys(KIND_LABELS) as ColonyKind[]).map((k) => ({ value: k, label: KIND_LABELS[k] }))} />
        <Segmented legend="Força de la colònia" value={form.strength} onChange={set('strength')}
          options={STRENGTH_ORDER.map((s) => ({ value: s, label: STRENGTH_LABELS[s], icon: <StrengthHex strength={s} size={26} /> }))} />
        <Segmented legend="Estat" value={form.status} onChange={set('status')}
          options={(Object.keys(STATUS_LABELS) as ColonyStatus[]).map((s) => ({ value: s, label: STATUS_LABELS[s] }))} />
        <Field label="Origen" error={errors.origin} hint="Ex.: divisió, captura d'eixam, compra">
          {(p) => <input {...p} value={form.origin} onChange={text('origin')} autoComplete="off" />}
        </Field>
        <Field label="Data d'alta" error={errors.registeredOn}>
          {(p) => <input {...p} type="date" value={form.registeredOn} onChange={text('registeredOn')} />}
        </Field>
        {!multiple && (
          <Field label="Codi QR (opcional)" error={errors.qrCode} hint="Valor del codi QR del rusc. La lectura amb càmera arriba a la Fase 8.">
            {(p) => <input {...p} value={form.qrCode} onChange={text('qrCode')} autoComplete="off" />}
          </Field>
        )}
        <Field label="Observacions" error={errors.notes}>
          {(p) => <textarea {...p} rows={4} value={form.notes} onChange={text('notes')} />}
        </Field>
        <div className="actions">
          <button type="submit" className="btn" disabled={busy}>{multiple ? 'Crear ruscos' : 'Desar'}</button>
          <Link to={editing ? `/ruscos/${id}` : '/ruscos'} className="btn btn--quiet">Cancel·lar</Link>
        </div>
      </form>
    </>
  );
}
