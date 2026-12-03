import { useId } from 'react';
import type { ColonyStrength } from '../domain/types';

/** Cel·la de ruscle: com més plena, més forta la colònia. La forma (no només el color) codifica l'estat. */
const LEVEL: Record<ColonyStrength, number> = { strong: 1, medium: 0.6, weak: 0.3, under_review: 0 };
const HEX = '12,1.5 21.5,6.75 21.5,17.25 12,22.5 2.5,17.25 2.5,6.75';

export function StrengthHex({ strength, size = 40 }: { strength: ColonyStrength; size?: number }) {
  const clipId = `hex-${useId().replace(/:/g, '')}`;
  const level = LEVEL[strength];
  return (
    <svg className={`hex hex--${strength}`} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <defs>
        <clipPath id={clipId}><polygon points={HEX} /></clipPath>
      </defs>
      {level > 0 && (
        <rect className="hex__fill" x="0" y={24 - 24 * level} width="24" height={24 * level} clipPath={`url(#${clipId})`} />
      )}
      <polygon className="hex__outline" points={HEX} strokeDasharray={strength === 'under_review' ? '3 2.4' : undefined} />
    </svg>
  );
}
