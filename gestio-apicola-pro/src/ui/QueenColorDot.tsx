import { QUEEN_COLOR_LABELS, normalizeQueenColor, type QueenColor } from '../domain/types';

/** Valors hex reals dels colors de marcatge de la reina (any apícola). */
export const QUEEN_COLOR_HEX: Record<QueenColor, string> = {
  white: '#FFFFFF',
  yellow: '#FFFF00',
  red: '#FF0000',
  green: '#008000',
  blue: '#0000FF',
  none: '#9aa0a6',
};

export interface QueenColorDotProps {
  /** Color real de la reina (del registre). `none` no mostra cap indicador. */
  color: QueenColor;
  /** Etiqueta textual opcional (p. ex. el marcatge de la reina). */
  label?: string;
  /** Mida del cercle, en píxels. */
  size?: number;
  /** Mostra el nom del color com a text (obligatori per accessibilitat quan no hi ha `label`). */
  showColorName?: boolean;
}

/**
 * Indicador visual del color de la reina: un cercle de color amb contorn perquè els colors clars
 * siguin visibles sobre qualsevol fons. Mai no s'usa només el color: sempre acompanya el nom
 * (explícit o com a atribut accessible) per no dependre només de la cromaticitat.
 */
export function QueenColorDot({ color: rawColor, label, size = 18, showColorName = false }: QueenColorDotProps) {
  const color = normalizeQueenColor(rawColor);
  if (color === 'none') {
    return label ? <span className="queen-color"><span className="queen-color__label">{label}</span></span> : null;
  }
  const hex = QUEEN_COLOR_HEX[color];
  const colorName = QUEEN_COLOR_LABELS[color];
  const isLight = color === 'white' || color === 'yellow';
  return (
    <span className="queen-color">
      <span
        className={`queen-color__dot${isLight ? ' queen-color__dot--light' : ''}`}
        style={{ width: size, height: size, background: hex }}
        role="img"
        aria-label={`Reina de color ${colorName.toLowerCase()}`}
        title={`Reina de color ${colorName.toLowerCase()}`}
      />
      {label && <span className="queen-color__label">{label}</span>}
      {!label && showColorName && <span className="queen-color__label">{colorName}</span>}
    </span>
  );
}
