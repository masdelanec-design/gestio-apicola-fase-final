import { describe, expect, it } from 'vitest';
import { PERMISSION_LABELS, WORKER_ROLE_DESCRIPTIONS, WORKER_ROLE_LABELS, WORKER_ROLES, roleCan, type Permission } from './permissions';

const PERMISSIONS: Permission[] = ['manage_workers', 'manage_inventory', 'field_write', 'data_safety'];

describe('rols i permisos (Fase 6)', () => {
  it('cada rol té etiqueta i descripció, i hi ha exactament tres rols', () => {
    expect(WORKER_ROLES).toEqual(['owner', 'manager', 'field']);
    for (const role of WORKER_ROLES) {
      expect(WORKER_ROLE_LABELS[role].length).toBeGreaterThan(0);
      expect(WORKER_ROLE_DESCRIPTIONS[role].length).toBeGreaterThan(0);
    }
    for (const permission of PERMISSIONS) expect(PERMISSION_LABELS[permission].length).toBeGreaterThan(0);
  });

  it('el propietari ho pot fer tot; l\'encarregat tot excepte gestionar treballadors; el treballador de camp només registra', () => {
    expect(PERMISSIONS.filter((p) => roleCan('owner', p))).toEqual(PERMISSIONS);
    expect(PERMISSIONS.filter((p) => roleCan('manager', p))).toEqual(['manage_inventory', 'field_write', 'data_safety']);
    expect(PERMISSIONS.filter((p) => roleCan('field', p))).toEqual(['field_write']);
  });
});
