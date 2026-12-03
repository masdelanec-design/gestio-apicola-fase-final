import { useId, isValidElement, cloneElement, type ReactNode, type ReactElement } from 'react';

interface ControlProps { id: string; 'aria-describedby'?: string; 'aria-invalid'?: boolean }
/** Etiqueta + control + ajuda o error, associats també quan el control es passa directament. */
export function Field({ label, error, hint, children }: {
  label: string; error?: string; hint?: string; children: ((props: ControlProps) => ReactNode) | ReactNode;
}) {
  const id = useId(); const messageId = `${id}-msg`; const message = error ?? hint;
  const props: ControlProps = { id, 'aria-describedby': message ? messageId : undefined, 'aria-invalid': error ? true : undefined };
  const control = typeof children === 'function'
    ? children(props)
    : isValidElement(children) ? cloneElement(children as ReactElement<ControlProps>, props) : children;
  return <div className="field"><label htmlFor={id}>{label}</label>{control}{message && <p id={messageId} className={error ? 'field__error' : 'field__hint'}>{message}</p>}</div>;
}
