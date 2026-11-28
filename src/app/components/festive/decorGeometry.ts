export interface Bulb {
  x: number;
  y: number;
  angle: number;
  color: string;
}

export interface Bauble {
  x: number;
  length: number;
  radius: number;
  color: string;
}

const BULB_COLORS = ['#A8231C', '#D4C5B0', '#F4EFE8', '#C9A227'];

export function lightString(width: number, drapes: number, sag: number, spacing: number) {
  const segment = width / drapes;
  const wires: string[] = [];
  const bulbs: Bulb[] = [];
  for (let d = 0; d < drapes; d += 1) {
    const x0 = d * segment;
    const x1 = x0 + segment;
    const cx = (x0 + x1) / 2;
    wires.push(`M${x0} 4 Q${cx} ${4 + sag * 2} ${x1} 4`);
    const count = Math.max(2, Math.round(segment / spacing));
    for (let i = 1; i < count; i += 1) {
      const t = i / count;
      const x = (1 - t) * (1 - t) * x0 + 2 * (1 - t) * t * cx + t * t * x1;
      const y = (1 - t) * (1 - t) * 4 + 2 * (1 - t) * t * (4 + sag * 2) + t * t * 4;
      bulbs.push({
        x: Math.round(x * 10) / 10,
        y: Math.round(y * 10) / 10,
        angle: Math.round((t - 0.5) * 50),
        color: BULB_COLORS[bulbs.length % BULB_COLORS.length],
      });
    }
  }
  return { wires, bulbs };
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
