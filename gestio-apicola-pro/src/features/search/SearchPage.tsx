import { useLiveQuery } from 'dexie-react-hooks';
import { Link, useSearchParams } from 'react-router-dom';
import { useCatalog } from '../../app/useCatalog';
import { KIND_LABELS, STRENGTH_LABELS } from '../../domain/colony';
import { FEEDING_KIND_LABELS, QUEEN_STATUS_LABELS, TREATMENT_TARGET_LABELS } from '../../domain/history';
import { WORKER_ROLE_LABELS } from '../../domain/permissions';
import { formatDay } from '../../domain/text';
import { SEARCH_LIMIT } from '../../services/catalogService';
import { Icon } from '../../ui/Icon';
import { PageHeader } from '../../ui/PageHeader';
import { StrengthHex } from '../../ui/StrengthHex';

export function SearchPage() {
  const [params] = useSearchParams();
  const query = params.get('q') ?? '';
  const catalog = useCatalog();
  const results = useLiveQuery(() => catalog.search(query), [query, catalog]);
  const anyResult = results && (results.apiaries.length > 0 || results.hives.length > 0
    || results.queens.length > 0 || results.treatments.length > 0 || results.feedings.length > 0 || results.workers.length > 0);

  return (
    <>
      <PageHeader title="Cerca" subtitle={query.trim() ? `Resultats per a «${query.trim()}»` : 'Escriu què vols trobar a la barra de cerca.'} />
      {query.trim() && results === undefined && <p className="muted" role="status">Cercant…</p>}
      {results && !anyResult && query.trim() && <p className="muted">Cap resultat. Prova amb una altra paraula.</p>}
      {results && results.apiaries.length > 0 && (
        <section className="section" aria-labelledby="h-r-apiaries">
          <h2 id="h-r-apiaries">Apiaris ({results.apiaries.length})</h2>
          <ul className="module-list">
            {results.apiaries.map((a) => (
              <li key={a.id}>
                <Link to={`/apiaris/${a.id}`} className="module-link"><Icon name="apiary" /><span className="module-link__text">{a.name}<small>{a.manager || 'Sense responsable'}</small></span></Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      {results && results.hives.length > 0 && (
        <section className="section" aria-labelledby="h-r-hives">
          <h2 id="h-r-hives">Ruscos ({results.hives.length}{results.hives.length >= SEARCH_LIMIT ? '+' : ''})</h2>
          <ul className="module-list">
            {results.hives.map(({ hive, apiaryName }) => (
              <li key={hive.id}>
                <Link to={`/ruscos/${hive.id}`} className="module-link">
                  <StrengthHex strength={hive.strength} size={32} />
                  <span className="module-link__text">{hive.code}<small>{KIND_LABELS[hive.kind]} · {apiaryName ?? 'Sense apiari'}</small></span>
                  <span className="tag">{STRENGTH_LABELS[hive.strength]}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      {results && results.queens.length > 0 && (
        <section className="section" aria-labelledby="h-r-queens">
          <h2 id="h-r-queens">Reines ({results.queens.length}{results.queens.length >= SEARCH_LIMIT ? '+' : ''})</h2>
          <ul className="module-list">
            {results.queens.map(({ queen, hiveCode }) => (
              <li key={queen.id}>
                <Link to={`/reines?rusc=${queen.hiveId}`} className="module-link">
                  <Icon name="queens" />
                  <span className="module-link__text">{queen.identifier || 'Sense marcatge'}<small>{hiveCode ?? 'Rusc desconegut'} · {QUEEN_STATUS_LABELS[queen.status] ?? queen.status}</small></span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      {results && results.treatments.length > 0 && (
        <section className="section" aria-labelledby="h-r-treatments">
          <h2 id="h-r-treatments">Tractaments ({results.treatments.length}{results.treatments.length >= SEARCH_LIMIT ? '+' : ''})</h2>
          <ul className="module-list">
            {results.treatments.map(({ treatment, hiveCode }) => (
              <li key={treatment.id}>
                <Link to={`/tractaments?rusc=${treatment.hiveId}`} className="module-link">
                  <Icon name="treatments" />
                  <span className="module-link__text">{treatment.product}<small>{hiveCode ?? 'Rusc desconegut'} · {TREATMENT_TARGET_LABELS[treatment.target] ?? treatment.target} · {formatDay(treatment.appliedOn)}</small></span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      {results && results.feedings.length > 0 && (
        <section className="section" aria-labelledby="h-r-feedings">
          <h2 id="h-r-feedings">Alimentacions ({results.feedings.length}{results.feedings.length >= SEARCH_LIMIT ? '+' : ''})</h2>
          <ul className="module-list">
            {results.feedings.map(({ feeding, hiveCode }) => (
              <li key={feeding.id}>
                <Link to={`/alimentacio?rusc=${feeding.hiveId}`} className="module-link">
                  <Icon name="feeding" />
                  <span className="module-link__text">{FEEDING_KIND_LABELS[feeding.kind] ?? feeding.kind}<small>{hiveCode ?? 'Rusc desconegut'} · {feeding.amount} {feeding.unit} · {formatDay(feeding.fedOn)}</small></span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      {results && results.workers.length > 0 && (
        <section className="section" aria-labelledby="h-r-workers">
          <h2 id="h-r-workers">Treballadors ({results.workers.length}{results.workers.length >= SEARCH_LIMIT ? '+' : ''})</h2>
          <ul className="module-list">
            {results.workers.map((worker) => (
              <li key={worker.id}>
                <Link to="/treballadors" className="module-link">
                  <Icon name="workers" />
                  <span className="module-link__text">{worker.name}<small>{WORKER_ROLE_LABELS[worker.role]}{worker.phone ? ` · ${worker.phone}` : ''}</small></span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
