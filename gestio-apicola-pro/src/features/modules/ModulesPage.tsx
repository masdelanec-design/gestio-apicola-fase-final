import { Link } from 'react-router-dom';
import { Icon } from '../../ui/Icon';
import { PageHeader } from '../../ui/PageHeader';
import { GROUP_LABELS, MODULES, isImplemented, type ModuleGroup } from '../../app/modules';

const GROUPS: ModuleGroup[] = ['main', 'operations', 'management', 'system'];

export function ModulesPage() {
  return (
    <>
      <PageHeader title="Més" subtitle="Tots els mòduls de l'aplicació." />
      {GROUPS.map((group) => (
        <section className="section" key={group} aria-labelledby={`h-${group}`}>
          <h2 id={`h-${group}`}>{GROUP_LABELS[group]}</h2>
          <ul className="module-list">
            {MODULES.filter((m) => m.group === group).map((m) => (
              <li key={m.id}>
                <Link to={m.path} className="module-link">
                  <Icon name={m.icon} />
                  <span className="module-link__text">{m.label}<small>{m.description}</small></span>
                  {!isImplemented(m) && <span className="tag">Fase {m.phase}</span>}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}
