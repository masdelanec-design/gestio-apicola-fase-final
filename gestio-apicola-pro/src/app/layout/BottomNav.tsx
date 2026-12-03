import { NavLink } from 'react-router-dom';
import { Icon } from '../../ui/Icon';
import { MODULES } from '../modules';

export function BottomNav() {
  const primary = MODULES.filter((m) => m.primaryNav);
  const cls = ({ isActive }: { isActive: boolean }) => `bottom-nav__item${isActive ? ' is-active' : ''}`;
  return (
    <nav className="bottom-nav" aria-label="Navegació principal">
      {primary.map((m) => (
        <NavLink key={m.id} to={m.path} end={m.path === '/'} className={cls}>
          <Icon name={m.icon} size={26} />
          <span>{m.label}</span>
        </NavLink>
      ))}
      <NavLink to="/mes" className={cls}>
        <Icon name="more" size={26} />
        <span>Més</span>
      </NavLink>
    </nav>
  );
}
