import type { SVGProps } from 'react';

export const FESTIVE_RED = '#A8231C';

export function HatShapes() {
  return (
    <>
      <path
        fill={FESTIVE_RED}
        d="M-80 -6 C-72 -96 -30 -168 52 -176 C112 -182 150 -140 150 -88 C150 -70 144 -58 136 -52 C128 -96 104 -116 80 -110 C58 -104 58 -70 72 -36 C78 -22 82 -12 80 -6 Z"
      />
      <path
        fill="#7C1914"
        d="M136 -52 C128 -96 104 -116 80 -110 C100 -128 132 -118 146 -92 C150 -80 146 -62 136 -52 Z"
      />
      <rect x="-96" y="-22" width="192" height="48" rx="24" fill="#F4EFE8" />
      <circle cx="138" cy="-40" r="30" fill="#F4EFE8" />
    </>
  );
}

export function FestiveHat(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="-110 -200 280 236" aria-hidden="true" focusable="false" {...props}>
      <g transform="rotate(-12)">
        <HatShapes />
      </g>
    </svg>
  );
}
