import type { IconName } from '../ui/Icon';

/**
 * Registre únic de mòduls: d'aquí surten la navegació (lateral i inferior), la pàgina «Més» i les rutes.
 * Per afegir un mòdul nou: una entrada aquí + el seu component a `features/` + la ruta a `App.tsx`.
 */
export type ModuleGroup = 'main' | 'operations' | 'management' | 'system';

export interface AppModule {
  id: string;
  path: string;
  label: string;
  description: string;
  icon: IconName;
  group: ModuleGroup;
  /** Fase del pla de desenvolupament en què el mòdul queda operatiu. */
  phase: number;
  /** Surt a la barra inferior del mòbil (la resta es troben a «Més»). */
  primaryNav: boolean;
}

/** Última fase completada (10: aplicació Android). Un mòdul és utilitzable quan `phase <= CURRENT_PHASE`. */
export const CURRENT_PHASE = 10;
export const isImplemented = (m: AppModule): boolean => m.phase <= CURRENT_PHASE;

export const GROUP_LABELS: Record<ModuleGroup, string> = {
  main: 'Principal',
  operations: 'Treball al camp',
  management: 'Gestió',
  system: 'Aplicació',
};

export const MODULES: readonly AppModule[] = [
  { id: 'dashboard', path: '/', label: 'Tauler', description: 'Resum de l\'explotació', icon: 'dashboard', group: 'main', phase: 1, primaryNav: true },
  { id: 'apiaries', path: '/apiaris', label: 'Apiaris', description: 'Ubicacions, responsables i historial', icon: 'apiary', group: 'main', phase: 3, primaryNav: true },
  { id: 'hives', path: '/ruscos', label: 'Ruscos', description: 'Fitxa individual de cada colònia', icon: 'hive', group: 'main', phase: 3, primaryNav: true },
  { id: 'inspections', path: '/revisions', label: 'Revisions', description: 'Visites generals i treballs de cada apiari', icon: 'inspections', group: 'main', phase: 4, primaryNav: true },
  { id: 'incidents', path: '/incidencies', label: 'Incidències', description: 'Problemes generals de cada apiari i el seu entorn', icon: 'incidents', group: 'operations', phase: 4, primaryNav: false },
  { id: 'queens', path: '/reines', label: 'Reines', description: 'Marcatge, línia genètica i substitucions', icon: 'queens', group: 'operations', phase: 5.1, primaryNav: false },
  { id: 'treatments', path: '/tractaments', label: 'Tractaments', description: 'Varroa i altres tractaments sanitaris', icon: 'treatments', group: 'operations', phase: 5.2, primaryNav: false },
  { id: 'feeding', path: '/alimentacio', label: 'Alimentació', description: 'Líquida, sòlida i proteica', icon: 'feeding', group: 'operations', phase: 5.2, primaryNav: false },
  { id: 'breeding', path: '/reproduccio', label: 'Reproducció i nuclis', description: 'Divisions i noves colònies', icon: 'breeding', group: 'operations', phase: 5.2, primaryNav: false },
  { id: 'harvests', path: '/collites', label: 'Collites', description: 'Producció de mel per apiari', icon: 'harvests', group: 'operations', phase: 5.2, primaryNav: false },
  { id: 'workers', path: '/treballadors', label: 'Treballadors', description: 'Perfils, permisos i traçabilitat', icon: 'workers', group: 'management', phase: 6, primaryNav: false },
  { id: 'exchange', path: '/intercanvi', label: 'Còpies i intercanvi', description: 'Còpia completa i canvis entre dispositius', icon: 'exchange', group: 'management', phase: 7, primaryNav: false },
  { id: 'map', path: '/mapa', label: 'Mapa', description: 'Apiaris sobre el mapa i navegació', icon: 'map', group: 'management', phase: 8, primaryNav: false },
  { id: 'reports', path: '/informes', label: 'Informes', description: 'Estadístiques i exportació a PDF i Excel', icon: 'reports', group: 'management', phase: 9, primaryNav: false },
  { id: 'trash', path: '/paperera', label: 'Paperera', description: 'Registres eliminats que es poden restaurar', icon: 'trash', group: 'system', phase: 3, primaryNav: false },
  { id: 'settings', path: '/configuracio', label: 'Configuració', description: 'Dispositiu, emmagatzematge i mode sense connexió', icon: 'settings', group: 'system', phase: 1, primaryNav: false },
];
