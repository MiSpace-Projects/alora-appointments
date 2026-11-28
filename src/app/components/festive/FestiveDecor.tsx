'use client';

import { useEffect } from 'react';
import {
  DESKTOP_BAUBLES,
  lightString,
  MOBILE_BAUBLES,
  type Bauble,
  type Bulb,
} from './decorGeometry';
import styles from './festive.module.css';

export const FESTIVE_DECOR_KEY = 'alora-festive-decor';
const DISMISS_AFTER_PX = 24;
const LEAVE_MS = 700;

const DESKTOP_LIGHTS = lightString(1200, 3, 34, 56);
const MOBILE_LIGHTS = lightString(400, 2, 16, 40);

function Lights({
  wires,
  bulbs,
  width,
  height,
  className,
}: {
  wires: string[];
  bulbs: Bulb[];
  width: number;
  height: number;
  className: string;
}) {
  return (
    <svg viewBox={`0 0 ${width} ${height}`} className={className} focusable="false">
      <defs>
        <filter id={`${className}-glow`} x="-100%" y="-100%" width="300%" height="300%">
          <feGaussianBlur stdDeviation="5" />
        </filter>
      </defs>
      {wires.map((d) => (
        <path key={d} d={d} className={styles.wire} />
      ))}
      {bulbs.map((bulb) => (
        <g
          key={`${bulb.x}-${bulb.y}`}
          transform={`translate(${bulb.x} ${bulb.y + 3}) rotate(${bulb.angle})`}
        >
          <circle
            r="15"
            cy="9"
            fill={bulb.color}
            className={styles.glow}
            filter={`url(#${className}-glow)`}
          />
          <rect x="-3.5" y="-3" width="7" height="6" rx="1" className={styles.socket} />
          <ellipse cy="9" rx="6" ry="9" fill={bulb.color} />
        </g>
      ))}
    </svg>
  );
}

function Baubles({
  baubles,
  width,
  height,
  className,
}: {
  baubles: Bauble[];
  width: number;
  height: number;
  className: string;
}) {
  return (
    <svg viewBox={`0 0 ${width} ${height}`} className={className} focusable="false">
      <defs>
        <radialGradient id={`${className}-shine`} cx="35%" cy="35%" r="65%">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.55" />
          <stop offset="0.55" stopColor="#ffffff" stopOpacity="0" />
        </radialGradient>
      </defs>
      {baubles.map((bauble) => (
        <g key={bauble.x} transform={`translate(${bauble.x} 0)`}>
          <g className={styles.sway}>
            <line x1="0" y1="0" x2="0" y2={bauble.length} className={styles.string} />
            <rect
              x={-bauble.radius * 0.3}
              y={bauble.length - 4}
              width={bauble.radius * 0.6}
              height={bauble.radius * 0.35}
              rx="2"
              fill="#C9A227"
            />
            <circle
              cy={bauble.length + bauble.radius}
              r={bauble.radius}
              fill={bauble.color}
              className={bauble.color === '#F4EFE8' ? styles.paleBauble : undefined}
            />
            <circle
              cy={bauble.length + bauble.radius}
              r={bauble.radius}
              fill={`url(#${className}-shine)`}
            />
          </g>
        </g>
      ))}
    </svg>
  );
}

export function FestiveDecor() {
  useEffect(() => {
    const root = document.documentElement;
    if (root.dataset.festiveDecor === 'off') return;
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let timer: number | undefined;

    const onScroll = () => {
      if (window.scrollY < DISMISS_AFTER_PX) return;
      window.removeEventListener('scroll', onScroll);
      try {
        sessionStorage.setItem(FESTIVE_DECOR_KEY, 'off');
      } catch {}
      if (reduceMotion) {
        root.dataset.festiveDecor = 'off';
        return;
      }
      root.dataset.festiveDecor = 'leaving';
      timer = window.setTimeout(() => {
        root.dataset.festiveDecor = 'off';
      }, LEAVE_MS);
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (timer) window.clearTimeout(timer);
    };
  }, []);

  return (
    <div className={styles.decor} aria-hidden="true">
      <Lights {...DESKTOP_LIGHTS} width={1200} height={90} className={styles.lightsDesktop} />
      <Lights {...MOBILE_LIGHTS} width={400} height={56} className={styles.lightsMobile} />
      <Baubles
        baubles={DESKTOP_BAUBLES}
        width={600}
        height={340}
        className={styles.baublesDesktop}
      />
      <Baubles baubles={MOBILE_BAUBLES} width={400} height={110} className={styles.baublesMobile} />
    </div>
  );
}
