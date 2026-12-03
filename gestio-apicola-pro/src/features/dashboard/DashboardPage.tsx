import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Link } from 'react-router-dom';
import { STRENGTH_LABELS, STRENGTH_ORDER } from '../../domain/colony';
import { db } from '../../data/db';
import { useCatalog } from '../../app/useCatalog';
import { getDashboardStats, type DashboardStats } from '../../services/dashboardService';
import { Field } from '../../ui/Field';
import { PageHeader } from '../../ui/PageHeader';
import { StrengthHex } from '../../ui/StrengthHex';

const fmt = new Intl.NumberFormat('ca');
const longDate = new Intl.DateTimeFormat('ca', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function DashboardPage() {
  // useLiveQuery: el tauler es refresca sol quan canvien les dades de la base de dades local.
  const catalog = useCatalog();
  const [apiaryId, setApiaryId] = useState('');
  const apiaries = useLiveQuery(() => catalog.listActiveApiaries(), [catalog]);
  const stats = useLiveQuery(() => getDashboardStats(db, apiaryId || null), [apiaryId]);
  return (
    <>
      <PageHeader title="Tauler" subtitle={capitalize(longDate.format(new Date()))} />
      {apiaries && apiaries.length > 0 && (
        <div className="filters">
          <Field label="Apiari">
            {(p) => (
              <select {...p} value={apiaryId} onChange={(e) => setApiaryId(e.target.value)}>
                <option value="">Tots els apiaris</option>
                {apiaries.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
            )}
          </Field>
        </div>
      )}
      {stats === undefined ? <p className="muted" role="status">Carregant les dades del dispositiu…</p> : <DashboardBody stats={stats} filtered={apiaryId !== ''} />}
    </>
  );
}

function DashboardBody({ stats, filtered }: { stats: DashboardStats; filtered: boolean }) {
  const total = stats.hives + stats.nuclei;
  return (
    <>
      <section className="section" aria-labelledby="h-farm">
        <h2 id="h-farm">Explotació</h2>
        <dl className="ledger">
          <div><dt>Ruscos</dt><dd>{fmt.format(stats.hives)}</dd></div>
          <div><dt>Nuclis</dt><dd>{fmt.format(stats.nuclei)}</dd></div>
          <div><dt>Apiaris</dt><dd>{fmt.format(stats.apiaries)}</dd></div>
        </dl>
      </section>

      <section className="section" aria-labelledby="h-strength">
        <h2 id="h-strength">Força de les colònies</h2>
        <ul className="strength-grid">
          {STRENGTH_ORDER.map((strength) => (
            <li key={strength} className="strength-cell">
              <StrengthHex strength={strength} />
              <div>
                <span className="strength-cell__label">{STRENGTH_LABELS[strength]}</span>
                <span className="strength-cell__count">{fmt.format(stats.byStrength[strength])}</span>
              </div>
            </li>
          ))}
        </ul>
      </section>

      {!filtered && total === 0 && stats.apiaries === 0 && (
        <aside className="notice">
          <h2>Encara no hi ha apiaris ni ruscos</h2>
          <p>Crea el primer apiari i dona d'alta els ruscos. Les dades es guarden en aquest dispositiu.</p>
          <div className="actions">
            <Link to="/apiaris/nou" className="btn">Crear un apiari</Link>
            <Link to="/configuracio" className="btn btn--quiet">Revisar l'emmagatzematge</Link>
          </div>
        </aside>
      )}
    </>
  );
}
