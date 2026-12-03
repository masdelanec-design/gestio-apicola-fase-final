import { useEffect, useState, type FormEvent } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useCatalog } from '../../app/useCatalog';
import { useCan } from '../../app/useSession';
import { describeError } from '../../domain/errors';
import { formatCoordinate, parseCoordinate, todayLocal } from '../../domain/text';
import { canUseGeolocation, getCurrentPosition } from '../../platform/geolocation';
import { Field } from '../../ui/Field';
import { PageHeader } from '../../ui/PageHeader';
import { fieldErrorsFrom, summaryError } from '../shared/forms';

const FIELDS = ['name', 'latitude', 'longitude', 'manager', 'responsibleWorkerId', 'registeredOn', 'notes'];
/** Valor especial del selector de responsable: conserva el text lliure antic, fora dels perfils. */
const LEGACY_TEXT = '@text';

export function ApiaryFormPage() {
  const { id } = useParams();
  const catalog = useCatalog();
  const can = useCan();
  const navigate = useNavigate();
  const editing = id !== undefined;
  const workers = useLiveQuery(() => catalog.listWorkers(), [catalog]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'missing'>(editing ? 'loading' : 'ready');
  const [version, setVersion] = useState<number | undefined>(undefined);
  const [form, setForm] = useState({ name: '', latitude: '', longitude: '', manager: '', responsible: '', registeredOn: todayLocal(), notes: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const [locating, setLocating] = useState(false);
  const [geoNote, setGeoNote] = useState('');
  const [geoError, setGeoError] = useState('');
  const set = (key: keyof typeof form) => (value: string) => setForm((f) => ({ ...f, [key]: value }));

  /** Captura la ubicació amb el GPS del dispositiu i omple els dos camps (Fase 8). */
  function onLocate() {
    setLocating(true); setGeoNote(''); setGeoError('');
    getCurrentPosition()
      .then((fix) => {
        setForm((f) => ({ ...f, latitude: String(fix.latitude), longitude: String(fix.longitude) }));
        setGeoNote(`Ubicació capturada (precisió de ±${Math.round(fix.accuracy)} m). Comproveu-la i deseu.`);
      })
      .catch((e) => setGeoError(describeError(e)))
      .finally(() => setLocating(false));
  }

  useEffect(() => {
    if (!id) return;
    void catalog.getApiary(id).then((a) => {
      if (!a || a.deletedAt) { setStatus('missing'); return; }
      setForm({
        name: a.name, latitude: formatCoordinate(a.latitude), longitude: formatCoordinate(a.longitude), manager: a.manager,
        responsible: a.responsibleWorkerId ?? (a.manager ? LEGACY_TEXT : ''), registeredOn: a.registeredOn, notes: a.notes,
      });
      setVersion(a.version);
      setStatus('ready');
    });
  }, [id, catalog]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setBusy(true); setErrors({}); setFormError('');
    try {
      const chosen = workers?.find((worker) => worker.id === form.responsible) ?? null;
      const input = {
        name: form.name, latitude: parseCoordinate(form.latitude), longitude: parseCoordinate(form.longitude),
        // El nom del responsable s'omple amb el del treballador enllaçat; el text antic només es conserva si es tria així.
        manager: chosen ? chosen.name : form.responsible === LEGACY_TEXT ? form.manager : '',
        responsibleWorkerId: chosen?.id ?? null,
        registeredOn: form.registeredOn, notes: form.notes,
      };
      const saved = editing ? await catalog.updateApiary(id, input, version) : await catalog.createApiary(input);
      navigate(`/apiaris/${saved.id}`);
    } catch (error) {
      setErrors(fieldErrorsFrom(error));
      setFormError(summaryError(error, FIELDS));
      setBusy(false);
    }
  }

  if (!can('manage_inventory')) {
    return (
      <>
        <PageHeader title={editing ? 'Editar apiari' : 'Nou apiari'} />
        <aside className="notice">
          <h2>Aquest rol no pot gestionar els apiaris</h2>
          <p>Gestionar apiaris i ruscos correspon al propietari o a l'encarregat. Els registres de camp segueixen estant disponibles.</p>
          <div className="actions"><Link to="/apiaris" className="btn">Tornar als apiaris</Link></div>
        </aside>
      </>
    );
  }
  if (status === 'loading') return <p className="muted" role="status">Carregant…</p>;
  if (status === 'missing') return <><PageHeader title="Apiari no trobat" /><p><Link to="/apiaris" className="btn">Tornar als apiaris</Link></p></>;

  return (
    <>
      <PageHeader title={editing ? 'Editar apiari' : 'Nou apiari'} />
      <form className="form" onSubmit={onSubmit} noValidate>
        {formError && <p className="form__alert" role="alert">{formError}</p>}
        <Field label="Nom" error={errors.name}>
          {(p) => <input {...p} value={form.name} onChange={(e) => set('name')(e.target.value)} autoComplete="off" required />}
        </Field>
        <div className="form__row">
          <Field label="Latitud" error={errors.latitude} hint="Opcional. Ex.: 41,3851">
            {(p) => <input {...p} value={form.latitude} onChange={(e) => set('latitude')(e.target.value)} inputMode="decimal" autoComplete="off" />}
          </Field>
          <Field label="Longitud" error={errors.longitude} hint="Opcional. Ex.: 2,1734">
            {(p) => <input {...p} value={form.longitude} onChange={(e) => set('longitude')(e.target.value)} inputMode="decimal" autoComplete="off" />}
          </Field>
        </div>
        {canUseGeolocation() && (
          <div className="actions">
            <button type="button" className="btn btn--quiet" onClick={onLocate} disabled={locating || busy}>
              {locating ? 'Cercant el GPS…' : 'Capturar la ubicació amb el GPS'}
            </button>
          </div>
        )}
        {geoNote && <p className="status status--ok" role="status">{geoNote}</p>}
        {geoError && <p className="status status--error" role="alert">{geoError}</p>}
        <Field label="Treballador responsable" error={errors.responsibleWorkerId} hint="Els perfils es defineixen al mòdul «Treballadors»; el nom del responsable s'omple amb el seu.">
          {(p) => (
            <select {...p} value={form.responsible} onChange={(e) => set('responsible')(e.target.value)}>
              <option value="">Cap responsable</option>
              {workers?.map((worker) => <option key={worker.id} value={worker.id}>{worker.name}</option>)}
              {form.responsible === LEGACY_TEXT && <option value={LEGACY_TEXT}>«{form.manager}» (fora dels perfils)</option>}
            </select>
          )}
        </Field>
        <Field label="Data d'alta" error={errors.registeredOn}>
          {(p) => <input {...p} type="date" value={form.registeredOn} onChange={(e) => set('registeredOn')(e.target.value)} />}
        </Field>
        <Field label="Observacions" error={errors.notes}>
          {(p) => <textarea {...p} rows={4} value={form.notes} onChange={(e) => set('notes')(e.target.value)} />}
        </Field>
        <div className="actions">
          <button type="submit" className="btn" disabled={busy}>Desar</button>
          <Link to={editing ? `/apiaris/${id}` : '/apiaris'} className="btn btn--quiet">Cancel·lar</Link>
        </div>
      </form>
    </>
  );
}
