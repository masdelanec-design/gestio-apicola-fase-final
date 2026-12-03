import { useLiveQuery } from 'dexie-react-hooks';
import { Link } from 'react-router-dom';
import { useCatalog } from '../../app/useCatalog';
import { useCan } from '../../app/useSession';
import { plural } from '../../domain/text';
import { Icon } from '../../ui/Icon';
import { PageHeader } from '../../ui/PageHeader';

export function ApiariesPage() {
  const catalog = useCatalog();
  const can = useCan();
  const rows = useLiveQuery(() => catalog.listApiaries(), [catalog]);
  return (
    <>
      <PageHeader title="Apiaris" subtitle={rows ? plural(rows.length, 'apiari', 'apiaris') : undefined} />
      {can('manage_inventory') && <p className="actions"><Link to="/apiaris/nou" className="btn">Nou apiari</Link></p>}
      {rows === undefined ? <p className="muted" role="status">Carregant…</p> : rows.length === 0 ? (
        <aside className="notice">
          <h2>Encara no hi ha cap apiari</h2>
          <p>Crea el primer apiari per poder-hi donar d'alta els ruscos.</p>
        </aside>
      ) : (
        <ul className="module-list">
          {rows.map(({ apiary, hives, nuclei }) => (
            <li key={apiary.id}>
              <Link to={`/apiaris/${apiary.id}`} className="module-link">
                <Icon name="apiary" />
                <span className="module-link__text">
                  {apiary.name}
                  <small>{plural(hives, 'rusc', 'ruscos')} · {plural(nuclei, 'nucli', 'nuclis')}{apiary.manager ? ` · ${apiary.manager}` : ''}</small>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
