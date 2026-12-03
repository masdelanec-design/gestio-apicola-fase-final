import { Link } from 'react-router-dom';

export function Brand() {
  return (
    <Link to="/" className="brand" aria-label="Gestió Apícola Pro, inici">
      <svg className="brand__mark" viewBox="0 0 100 100" aria-hidden="true">
        <polygon points="50,12 83,31 83,69 50,88 17,69 17,31" fill="#f2a900" />
        <polygon points="50,34 64,42 64,58 50,66 36,58 36,42" fill="none" stroke="#2b2118" strokeWidth="5" />
      </svg>
      <span>Gestió Apícola Pro</span>
    </Link>
  );
}
