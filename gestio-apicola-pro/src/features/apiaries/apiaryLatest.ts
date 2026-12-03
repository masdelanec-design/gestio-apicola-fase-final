import { FEEDING_KIND_LABELS, TREATMENT_TARGET_LABELS } from '../../domain/history';
import { formatShortDay, plural } from '../../domain/text';
import type { ApiaryLatest } from '../../services/catalogService';

export interface ApiaryLatestTexts { treatment: string; feeding: string; inspection: string }

/** Ruscos afectats, només quan és més d'un (p. ex. tractament o alimentació de tot l'apiari). */
const hivesNote = (n: number) => (n > 1 ? ` · ${plural(n, 'rusc', 'ruscos')}` : '');

/** Textos de les darreres actuacions d'un apiari (llistat i fitxa). Sense dades, ho diu explícitament. */
export function apiaryLatestTexts(latest: ApiaryLatest | undefined): ApiaryLatestTexts {
  const t = latest?.treatment;
  const f = latest?.feeding;
  const i = latest?.inspection;
  return {
    treatment: t
      ? `${t.product} (${TREATMENT_TARGET_LABELS[t.target] ?? t.target}) · ${formatShortDay(t.appliedOn)}${hivesNote(t.hives)}`
      : 'Cap tractament registrat',
    feeding: f
      ? `${FEEDING_KIND_LABELS[f.kind] ?? f.kind} · ${formatShortDay(f.fedOn)}${hivesNote(f.hives)}`
      : 'Cap alimentació registrada',
    inspection: i ? formatShortDay(i.inspectedAt) : 'Cap visita registrada',
  };
}
