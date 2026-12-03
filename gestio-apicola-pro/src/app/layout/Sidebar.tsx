import { GROUP_LABELS, MODULES, type ModuleGroup } from '../modules';
import { NavItem } from './NavItem';
import { Brand } from './Brand';

const GROUPS: ModuleGroup[] = ['main', 'operations', 'management'];

export function Sidebar() {
  const settings = MODULES.filter((m) => m.group === 'system');
  return (
    <aside className="sidebar">
      <Brand />
      <nav aria-label="Mòduls" className="sidebar__nav">
        {GROUPS.map((group) => (
          <div key={group} className="nav-group">
            <p className="nav-group__title">{GROUP_LABELS[group]}</p>
            {MODULES.filter((m) => m.group === group).map((m) => <NavItem key={m.id} module={m} />)}
          </div>
        ))}
      </nav>
      <div className="sidebar__footer">
        {settings.map((m) => <NavItem key={m.id} module={m} />)}
      </div>
    </aside>
  );
}
