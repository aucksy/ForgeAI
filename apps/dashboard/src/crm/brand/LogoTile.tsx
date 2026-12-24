/**
 * The gym's logo on its small tile: only the drawing part of GymLogo.tsx (F484). It loads nothing and knows no gym, so
 * the member's receipt page (src/receipt) draws the same logo as the panel without the panel's server client. PURE.
 */

import type { HeaderLogo } from './headerLogo';

export function LogoTile({
  logo,
  size,
  testId,
  borderColor,
  onFail,
}: {
  logo: HeaderLogo;
  size: number;
  testId: string;
  borderColor: string;
  /** The picture did not load: the caller then draws nothing (the gym's name stays alone). */
  onFail: () => void;
}) {
  const pad = 3;
  return (
    <span
      data-testid={testId}
      style={{
        flexShrink: 0,
        display: 'inline-grid',
        placeItems: 'center',
        height: size,
        minWidth: size,
        maxWidth: size * 2.2,
        padding: `0 ${pad}px`,
        boxSizing: 'border-box',
        borderRadius: 6,
        background: logo.tile,
        border: `1px solid ${borderColor}`,
      }}
    >
      <img
        src={logo.src}
        alt={logo.alt}
        onError={onFail}
        style={{
          display: 'block',
          height: size - 2 * pad - 2,
          width: 'auto',
          maxWidth: size * 2.2 - 2 * pad - 2,
          objectFit: 'contain',
        }}
      />
    </span>
  );
}
