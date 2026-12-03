import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSession } from '../useSession';
import { useOnlineStatus } from '../useOnlineStatus';
import { Brand } from './Brand';

export function TopBar() {
  const online = useOnlineStatus();
  const navigate = useNavigate();
  const { worker } = useSession();
  const [query, setQuery] = useState('');

  function onSearch(event: FormEvent) {
    event.preventDefault();
    if (query.trim()) navigate(`/cerca?q=${encodeURIComponent(query.trim())}`);
  }

  return (
    <header className="topbar">
      <Brand />
      <span className={`pill${online ? '' : ' pill--offline'}`} role="status">
        <span className="pill__dot" aria-hidden="true" />
        {online ? 'En línia' : 'Sense connexió'}
      </span>
      {worker && (
        <button type="button" className="pill" onClick={() => navigate('/treballadors')} title="Usuari actiu: canvia-ho al mòdul Treballadors">
          {worker.name}
        </button>
      )}
      <form className="search" role="search" onSubmit={onSearch}>
        <input type="search" aria-label="Cerca global" placeholder="Cerca apiaris i ruscos" value={query} onChange={(e) => setQuery(e.target.value)} autoComplete="off" />
        <button type="submit" className="btn">Cerca</button>
      </form>
    </header>
  );
}
