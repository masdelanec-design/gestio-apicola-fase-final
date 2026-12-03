import { Link } from 'react-router-dom';
import { PageHeader } from '../../ui/PageHeader';
import type { AppModule } from '../../app/modules';

export function PlannedModulePage({ module }: { module: AppModule }) {
  return (
    <>
      <PageHeader title={module.label} subtitle={module.description} />
      <aside className="notice">
        <h2>Aquest mòdul encara no està disponible</h2>
        <p>S'incorporarà a la Fase {module.phase} del desenvolupament. No s'hi pot registrar res fins aleshores.</p>
        <Link to="/" className="btn">Tornar al tauler</Link>
      </aside>
    </>
  );
}
