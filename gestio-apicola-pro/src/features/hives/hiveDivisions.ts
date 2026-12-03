import { formatShortDay } from '../../domain/text';
import type { HiveDivisions } from '../../services/catalogService';

/**
 * Textos curts de les divisions d'un rusc per al llistat: «Dividit el 15 d’abr. 2026 → N-1» si se n'han fet
 * divisions i «Prové de la divisió de R-1 (15 d’abr. 2026)» si ha rebut quadres d'una divisió.
 */
/** «el 15 d’abr. 2026», però «l’1 de juny 2026» i «l’11 de juny 2026» (apostrofació catalana). */
const onDay = (day: string) => {
  const text = formatShortDay(day);
  return /^(1|11)\s/.test(text) ? `l’${text}` : `el ${text}`;
};

export function hiveDivisionTexts(info: HiveDivisions | undefined): string[] {
  if (!info) return [];
  const texts: string[] = [];
  if (info.asSource) {
    const { count, lastOn, lastDestinationCode } = info.asSource;
    const to = lastDestinationCode ? ` → ${lastDestinationCode}` : '';
    texts.push(count > 1
      ? `Dividit ${count} vegades, l’última ${onDay(lastOn)}${to}`
      : `Dividit ${onDay(lastOn)}${to}`);
  }
  if (info.asDestination) {
    const { performedOn, sourceCode } = info.asDestination;
    texts.push(`Prové de la divisió${sourceCode ? ` de ${sourceCode}` : ''} (${formatShortDay(performedOn)})`);
  }
  return texts;
}
