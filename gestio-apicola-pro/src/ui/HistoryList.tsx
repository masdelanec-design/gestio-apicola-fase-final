import { useState } from 'react';
import type { HistoryItem } from '../domain/history';
import type { UUID } from '../domain/types';

const dateTime = new Intl.DateTimeFormat('ca', { dateStyle: 'medium', timeStyle: 'short' });
const STEP = 50;

export function HistoryList({ items, showSubject = false, authorName }: {
  items: HistoryItem[] | undefined;
  showSubject?: boolean;
  /** Resol el nom del treballador que ha firmat el canvi (traçabilitat de la Fase 6). */
  authorName?: (authorId: UUID) => string | undefined;
}) {
  const [limit, setLimit] = useState(STEP);
  if (!items) return <p className="muted">Carregant l'historial…</p>;
  if (items.length === 0) return <p className="muted">Encara no hi ha activitat.</p>;
  return (
    <>
      <ol className="log panel">
        {items.slice(0, limit).map((item) => {
          const author = item.authorId && authorName ? authorName(item.authorId) : undefined;
          return (
            <li key={item.id}>
              <time dateTime={item.at}>{dateTime.format(new Date(item.at))}</time>
              <span>{showSubject && <strong>{item.subject}: </strong>}{item.text}{author && <> — per {author}</>}</span>
            </li>
          );
        })}
      </ol>
      {items.length > limit && (
        <p className="actions"><button type="button" className="btn btn--quiet" onClick={() => setLimit(limit + STEP)}>Mostra'n més ({items.length - limit})</button></p>
      )}
    </>
  );
}
