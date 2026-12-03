import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useCatalog } from '../../app/useCatalog';
import { useCan } from '../../app/useSession';
import { KIND_LABELS, STATUS_LABELS, STRENGTH_LABELS, STRENGTH_ORDER } from '../../domain/colony';
import { QUEEN_COLOR_LABELS } from '../../domain/types';
import { fold, plural } from '../../domain/text';
import { isQrScannerSupported } from '../../platform/scanner';
import { Field } from '../../ui/Field';
import { Icon } from '../../ui/Icon';
import { PageHeader } from '../../ui/PageHeader';
import { QueenColorDot } from '../../ui/QueenColorDot';
import { StrengthHex } from '../../ui/StrengthHex';
import { QrScanPanel } from './QrScanPanel';
import { hiveDivisionTexts } from './hiveDivisions';

const PAGE_SIZE = 50;

export function HivesPage() {
  const catalog = useCatalog();
  const can = useCan();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const rows = useLiveQuery(() => catalog.listHives(), [catalog]);
  const apiaries = useLiveQuery(() => catalog.listActiveApiaries(), [catalog]);
  const queensByHive = useLiveQuery(() => catalog.activeQueensByHive(), [catalog]);
  const divisionsByHive = useLiveQuery(() => catalog.divisionsByHive(), [catalog]);
  const [filters, setFilters] = useState({ q: '', apiary: params.get('apiari') ?? '', kind: '', strength: '', status: 'active' });
  const [page, setPage] = useState(0);
  const [scanning, setScanning] = useState(false);
  const [qrNotice, setQrNotice] = useState('');
  const set = (key: keyof typeof filters) => (value: string) => { setFilters((f) => ({ ...f, [key]: value })); setPage(0); };

  /** Quan la càmera llegeix un codi: busca el rusc que el té assignat i obre la seva fitxa. */
  async function onQrCode(code: string) {
    setScanning(false);
    const hive = await catalog.findHiveByQrCode(code);
    if (hive) navigate(`/ruscos/${hive.id}`);
    else setQrNotice(`Cap rusc té assignat el codi QR «${code}». S'assigna en crear o editar un rusc.`);
  }

  const filtered = useMemo(() => {
    if (!rows) return [];
    const text = fold(filters.q.trim());
    return rows.filter(({ hive }) =>
      (!filters.apiary || (filters.apiary === 'none' ? hive.apiaryId === null : hive.apiaryId === filters.apiary)) &&
      (!filters.kind || hive.kind === filters.kind) &&
      (!filters.strength || hive.strength === filters.strength) &&
      (!filters.status || hive.status === filters.status) &&
      (!text || fold(`${hive.code} ${hive.origin} ${hive.qrCode ?? ''}`).includes(text)));
  }, [rows, filters]);

  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const current = Math.min(page, pages - 1);
  const visible = filtered.slice(current * PAGE_SIZE, (current + 1) * PAGE_SIZE);

  return (
    <>
      <PageHeader title="Ruscos" subtitle={rows ? `${plural(filtered.length, 'resultat', 'resultats')} de ${rows.length}` : undefined} />
      {(can('manage_inventory') || can('field_write')) && (
        <p className="actions">
          {can('manage_inventory') && <Link to={`/ruscos/nou${filters.apiary && filters.apiary !== 'none' ? `?apiari=${filters.apiary}` : ''}`} className="btn">Nou rusc</Link>}
          {isQrScannerSupported() && !scanning && (
            <button type="button" className="btn btn--quiet" onClick={() => { setScanning(true); setQrNotice(''); }}>Llegir el codi QR</button>
          )}
        </p>
      )}
      {qrNotice && <p className="status" role="status">{qrNotice}</p>}
      {scanning && <QrScanPanel onCode={(code) => void onQrCode(code)} onClose={() => setScanning(false)} />}

      <div className="filters">
        <Field label="Codi, origen o QR">{(p) => <input {...p} type="search" value={filters.q} onChange={(e) => set('q')(e.target.value)} autoComplete="off" />}</Field>
        <Field label="Apiari">
          {(p) => (
            <select {...p} value={filters.apiary} onChange={(e) => set('apiary')(e.target.value)}>
              <option value="">Tots</option>
              <option value="none">Sense apiari</option>
              {apiaries?.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          )}
        </Field>
        <Field label="Tipus">
          {(p) => (
            <select {...p} value={filters.kind} onChange={(e) => set('kind')(e.target.value)}>
              <option value="">Tots</option>
              {Object.entries(KIND_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          )}
        </Field>
        <Field label="Força">
          {(p) => (
            <select {...p} value={filters.strength} onChange={(e) => set('strength')(e.target.value)}>
              <option value="">Totes</option>
              {STRENGTH_ORDER.map((s) => <option key={s} value={s}>{STRENGTH_LABELS[s]}</option>)}
            </select>
          )}
        </Field>
        <Field label="Estat">
          {(p) => (
            <select {...p} value={filters.status} onChange={(e) => set('status')(e.target.value)}>
              <option value="">Tots</option>
              {Object.entries(STATUS_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          )}
        </Field>
      </div>

      {rows === undefined ? <p className="muted" role="status">Carregant…</p> : filtered.length === 0 ? (
        <p className="muted">{rows.length === 0 ? 'Encara no hi ha cap rusc. Crea\'n un o fes una alta múltiple.' : 'Cap rusc coincideix amb els filtres.'}</p>
      ) : (
        <>
          <ul className="module-list">
            {visible.map(({ hive, apiaryName }) => (
              <li key={hive.id}>
                <Link to={`/ruscos/${hive.id}`} className="module-link">
                  <StrengthHex strength={hive.strength} size={32} />
                  {queensByHive && (() => {
                    const q = queensByHive.get(hive.id);
                    return q && q.color !== 'none' ? <QueenColorDot color={q.color} label={QUEEN_COLOR_LABELS[q.color]} size={16} /> : null;
                  })()}
                  <span className="module-link__text">
                    {hive.code}
                    <small>
                      {KIND_LABELS[hive.kind]} · {apiaryName ?? 'Sense apiari'}{hive.status !== 'active' ? ` · ${STATUS_LABELS[hive.status]}` : ''}
                      {hiveDivisionTexts(divisionsByHive?.get(hive.id)).map((text) => (
                        <span key={text} className="hive-division"> · <Icon name="breeding" size={14} /> {text}</span>
                      ))}
                    </small>
                    {hive.notes.trim() && (
                      <small className="hive-notes" title={hive.notes.trim()}>
                        <span className="hive-notes__label">Observacions:</span> {hive.notes.trim()}
                      </small>
                    )}
                  </span>
                  <span className="tag">{STRENGTH_LABELS[hive.strength]}</span>
                </Link>
              </li>
            ))}
          </ul>
          {pages > 1 && (
            <nav className="pager" aria-label="Pàgines">
              <button type="button" className="btn btn--quiet" onClick={() => setPage(current - 1)} disabled={current === 0}>Anterior</button>
              <span>Pàgina {current + 1} de {pages}</span>
              <button type="button" className="btn btn--quiet" onClick={() => setPage(current + 1)} disabled={current >= pages - 1}>Següent</button>
            </nav>
          )}
        </>
      )}
    </>
  );
}
