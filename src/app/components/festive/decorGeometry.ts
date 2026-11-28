export interface Bauble {
  x: number;
  length: number;
  radius: number;
  color: string;
}

export const DESKTOP_BAUBLES: Bauble[] = [
  { x: 40, length: 110, radius: 22, color: '#A8231C' },
  { x: 120, length: 200, radius: 30, color: '#D4C5B0' },
  { x: 200, length: 80, radius: 18, color: '#F4EFE8' },
  { x: 290, length: 250, radius: 36, color: '#A8231C' },
  { x: 380, length: 150, radius: 24, color: '#5E493C' },
  { x: 460, length: 220, radius: 28, color: '#D4C5B0' },
  { x: 540, length: 100, radius: 20, color: '#A8231C' },
];

export const MOBILE_BAUBLES: Bauble[] = [
  { x: 18, length: 34, radius: 11, color: '#A8231C' },
  { x: 52, length: 64, radius: 14, color: '#D4C5B0' },
  { x: 348, length: 58, radius: 14, color: '#A8231C' },
  { x: 382, length: 30, radius: 11, color: '#D4C5B0' },
];
