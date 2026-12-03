import { ValidationError, describeError } from '../../domain/errors';

/** Primer error de cada camp, per mostrar-lo sota el camp corresponent. */
export function fieldErrorsFrom(error: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (error instanceof ValidationError) for (const e of error.errors) out[e.field] ??= e.message;
  return out;
}

/** Missatge general del formulari: només detalla l'error si no es pot mostrar sota cap camp. */
export function summaryError(error: unknown, knownFields: readonly string[]): string {
  if (!(error instanceof ValidationError)) return describeError(error);
  const hidden = error.errors.filter((e) => !knownFields.includes(e.field));
  return hidden.length ? hidden.map((e) => e.message).join(' ') : 'Revisa els camps marcats.';
}
