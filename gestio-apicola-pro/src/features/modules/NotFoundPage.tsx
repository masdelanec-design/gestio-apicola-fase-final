import { Link } from 'react-router-dom';
import { PageHeader } from '../../ui/PageHeader';

export function NotFoundPage() {
  return (
    <>
      <PageHeader title="Pàgina no trobada" />
      <aside className="notice">
        <h2>Aquesta adreça no existeix</h2>
        <p>Pot ser un enllaç antic. Torna al tauler per continuar.</p>
        <Link to="/" className="btn">Tornar al tauler</Link>
      </aside>
    </>
  );
}
