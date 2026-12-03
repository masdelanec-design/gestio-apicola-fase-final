import { useState } from 'react';
import type { EntityName } from '../domain/types';
import { ENTITY_LABELS, OPERATION_LABELS, type HistoryItem } from '../domain/history';
import type { UUID } from '../domain/types';
import { Icon, type IconName } from './Icon';

const dateTime = new Intl.DateTimeFormat('ca', { dateStyle: 'medium', timeStyle: 'short' });
const dateOnly = new Intl.DateTimeFormat('ca', { dateStyle: 'medium' });

/** Data AAAA-MM-DD en hora local (sense desplaçaments de zona horària). */
function formatDay(day: string): string {
  const [y, m, d] = day.split('-').map(Number);
  return y && m && d ? dateOnly.format(new Date(y, m - 1, d)) : day;
}

/** Element de la línia temporal: l'historial, opcionalment amb la data de realització i un resum (v0.12.0). */
export type TimelineItem = HistoryItem & { performedOn?: string | null; detail?: string };
const STEP = 50;

/** Icona pròpia de cada tipus d'activitat, per distingir-les visualment a la línia temporal. */
const ENTITY_ICON: Record<EntityName, IconName> = {
  hive: 'hive',
  queen: 'queens',
  treatment: 'treatments',
  feeding: 'feeding',
  reproduction: 'breeding',
  photo: 'photo',
  apiary: 'apiary',
  harvest: 'harvests',
  worker: 'workers',
};

export interface ActivityTimelineProps {
  items: TimelineItem[] | undefined;
  /** Mostra el subjecte («Rusc R-12: …») quan l'historial no és ja d'un sol registre. */
  showSubject?: boolean;
  /** Resol el nom del treballador que va firmar el canvi (traçabilitat de la Fase 6). */
  authorName?: (authorId: UUID) => string | undefined;
  /** Text quan no hi ha cap activitat. */
  emptyMessage?: string;
}

/**
 * Línia temporal d'activitat d'un rusc: cada esdeveniment amb la seua data, el tipus (icona + etiqueta)
 * i la descripció. Ordenada de més recent a més antiga. No duplica activitats ni en mostra d'altres ruscos.
 */
export function ActivityTimeline({ items, showSubject = false, authorName, emptyMessage }: ActivityTimelineProps) {
  const [limit, setLimit] = useState(STEP);
  if (!items) return <p className="muted">Carregant l'activitat…</p>;
  if (items.length === 0) return <p className="muted">{emptyMessage ?? 'Encara no hi ha activitats registrades.'}</p>;
  return (
    <>
      <ol className="timeline">
        {items.slice(0, limit).map((item) => {
          const author = item.authorId && authorName ? authorName(item.authorId) : undefined;
          const typeLabel = item.operation === 'create'
            ? ENTITY_LABELS[item.entity]
            : `${ENTITY_LABELS[item.entity]} · ${OPERATION_LABELS[item.operation]}`;
          return (
            <li key={item.id} className="timeline__item">
              <span className="timeline__icon" aria-hidden="true"><Icon name={ENTITY_ICON[item.entity]} size={18} /></span>
              <span className="timeline__body">
                <span className="timeline__head">
                  {item.performedOn
                    ? <time dateTime={item.performedOn} title={`Registrat: ${dateTime.format(new Date(item.at))}`}>{formatDay(item.performedOn)}</time>
                    : <time dateTime={item.at}>{dateTime.format(new Date(item.at))}</time>}
                  <span className="tag">{typeLabel}</span>
                </span>
                <span className="timeline__text">
                  {showSubject && <strong>{item.subject}: </strong>}
                  {item.text}
                  {author && <> — per {author}</>}
                </span>
                {item.detail && <span className="timeline__detail muted">{item.detail}</span>}
              </span>
            </li>
          );
        })}
      </ol>
      {items.length > limit && (
        <p className="actions">
          <button type="button" className="btn btn--quiet" onClick={() => setLimit(limit + STEP)}>
            Mostra'n més ({items.length - limit})
          </button>
        </p>
      )}
    </>
  );
}
