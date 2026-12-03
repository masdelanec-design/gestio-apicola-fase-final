import { NavLink } from 'react-router-dom';
import { Icon } from '../../ui/Icon';
import { isImplemented, type AppModule } from '../modules';

export function NavItem({ module }: { module: AppModule }) {
  return (
    <NavLink to={module.path} end={module.path === '/'} className={({ isActive }) => `nav-item${isActive ? ' is-active' : ''}`}>
      <Icon name={module.icon} />
      <span>{module.label}</span>
      {!isImplemented(module) && <span className="nav-item__phase">Fase {module.phase}</span>}
    </NavLink>
  );
}
