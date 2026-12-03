import { useId, type ReactNode } from 'react';

export function ConfirmPanel({ title, children, confirmLabel, busy, onConfirm, onCancel }: {
  title: string;
  children: ReactNode;
  confirmLabel: string;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const titleId = useId();
  return (
    <aside className="notice notice--danger" role="group" aria-labelledby={titleId}>
      <h2 id={titleId}>{title}</h2>
      <p>{children}</p>
      <div className="actions">
        <button type="button" className="btn btn--danger" onClick={onConfirm} disabled={busy}>{confirmLabel}</button>
        <button type="button" className="btn btn--quiet" onClick={onCancel} disabled={busy}>Cancel·lar</button>
      </div>
    </aside>
  );
}
