/**
 * The category pictures: small isometric objects built from boxes, so all of them share one light and
 * one angle. Colours come from the `i-*` classes in `global.css`.
 */
import type { Category } from './taxonomy.ts';

/** Materials: dark, violet, white and pale violet. */
type Material = 'k' | 'v' | 'w' | 'p';
type Point = [x: number, y: number, z: number];

const COS = 0.866;
const round = (value: number) => Math.round(value * 10) / 10;
const project = ([x, y, z]: Point) => [round((x - y) * COS), round((x + y) / 2 - z)] as const;
const polygon = (name: string, ...points: Point[]) =>
  `<path class="i-${name}" d="M${points.map((point) => project(point).join(' ')).join('L')}Z"/>`;

function box(material: Material, [x, y, z]: Point, w: number, d: number, h: number): string {
  const [x2, y2, z2] = [x + w, y + d, z + h];
  return (
    polygon(`${material}1`, [x, y, z2], [x2, y, z2], [x2, y2, z2], [x, y2, z2]) +
    polygon(`${material}2`, [x, y2, z2], [x2, y2, z2], [x2, y2, z], [x, y2, z]) +
    polygon(`${material}3`, [x2, y2, z2], [x2, y, z2], [x2, y, z], [x2, y2, z])
  );
}

/** Draws flat artwork on a face. Left faces run along x, right faces run along y. */
function on(face: 'top' | 'left' | 'right', at: Point, art: string): string {
  const [x, y] = project(at);
  const axes = { top: `${COS} .5 -${COS} .5`, left: `${COS} .5 0 1`, right: `${COS} -.5 0 1` }[face];
  return `<g transform="matrix(${axes} ${x} ${y})">${art}</g>`;
}
const rect = (name: string, x: number, y: number, w: number, h: number) =>
  `<path class="i-${name}" d="M${x} ${y}h${w}v${h}h-${w}z"/>`;
const line = (name: string, d: string, width = 2) => `<path class="i-line i-${name}" stroke-width="${width}" d="${d}"/>`;

function disc(material: Material, y: number, h: number, r = 17): string {
  const flat = r / 2;
  return (
    `<path class="i-${material}2" d="M-${r} ${y}v${h}a${r} ${flat} 0 0 0 ${r * 2} 0v-${h}z"/>` +
    `<path class="i-${material}3" d="M0 ${y + flat}v${h}a${r} ${flat} 0 0 0 ${r} -${flat}v-${h}z"/>` +
    `<ellipse class="i-${material}1" cy="${y}" rx="${r}" ry="${flat}"/>`
  );
}

const ICONS: Record<Category, string> = {
  frameworks:
    box('w', [0, 0, 0], 12, 12, 12) +
    box('v', [0, 0, 12], 12, 12, 12) +
    box('k', [13, 0, 0], 12, 12, 12) +
    box('w', [0, 13, 0], 12, 12, 12),
  'coding-agents':
    box('w', [0, 0, 0], 4, 28, 22) +
    on('right', [4, 28, 22], rect('k1', 2, 2, 24, 17) + line('v', 'M9 6 5 10.5l4 4.5M19 6l4 4.5-4 4.5M15.5 5.5l-3 10')) +
    box('w', [4, 0, 0], 17, 28, 3) +
    on('top', [6, 2, 3], rect('k1', 0, 0, 9, 24)),
  assistants:
    line('k', 'M0 -14V-22', 2.5) +
    '<circle class="i-v1" cy="-23" r="3.5"/>' +
    box('w', [0, 0, 0], 22, 22, 18) +
    on('right', [22, 22, 18], rect('k1', 3, 4, 16, 9) + rect('v1', 6, 6.5, 3.5, 4) + rect('v1', 12.5, 6.5, 3.5, 4)) +
    on('left', [0, 22, 18], rect('v1', 8, 6, 6, 6)),
  skills:
    box('k', [0, 0, 0], 24, 20, 5) +
    box('w', [2, 1, 5], 22, 19, 5) +
    box('v', [0, 0, 10], 24, 20, 6) +
    on('top', [12, 10, 16], '<path class="i-w1" d="m0-7 2 5 5 2-5 2-2 5-2-5-5-2 5-2z"/>'),
  protocols:
    line('k', 'M-17 2C-17 -10 -8 -16 0 -9M17 2C17 -12 8 -16 0 -9', 2.5) +
    box('v', [-6, -6, 8], 12, 12, 8) +
    box('w', [12, -8, 0], 11, 11, 8) +
    box('w', [-8, 12, 0], 11, 11, 8) +
    box('k', [9, 9, 0], 10, 10, 7),
  browsers:
    box('w', [0, 0, 0], 4, 30, 25) +
    on(
      'right',
      [4, 30, 25],
      rect('k1', 0, 0, 30, 6) +
        rect('v1', 2, 2, 2, 2) +
        rect('p1', 5.5, 2, 2, 2) +
        rect('p1', 4, 10, 13, 2.5) +
        rect('p1', 4, 15, 9, 2.5),
    ) +
    '<path class="i-v1" d="m5 1 12 7-5.5 1.2-1.8 5.3z"/>',
  web:
    box('p', [-2, 0, 0], 4, 24, 26) +
    box('w', [4, 0, 0], 4, 24, 26) +
    on('right', [8, 24, 26], rect('k1', 3, 4, 12, 2.5) + rect('p1', 3, 9, 17, 2) + rect('p1', 3, 13, 14, 2)) +
    line('k', 'm11 8 6 6', 4) +
    '<circle class="i-w1" cx="7" cy="3" r="7"/>' +
    '<circle class="i-line i-v" cx="7" cy="3" r="7" stroke-width="3"/>',
  memory:
    box('k', [0, 0, 0], 14, 32, 3) +
    box('v', [3, 2, 3], 8, 7, 4) +
    box('v', [3, 12, 3], 8, 7, 4) +
    box('w', [3, 22, 3], 8, 7, 4) +
    on('right', [14, 32, 3], [2, 7, 12, 17, 22, 27].map((x) => rect('p1', x, 3, 3, 3.5)).join('')),
  data: disc('k', 6, 7) + disc('w', -4, 7) + disc('v', -14, 7),
  developer:
    line('k', 'M-7 -13v-6c0-4 14-4 14 0v6', 3) +
    box('v', [0, 0, 0], 16, 28, 14) +
    box('w', [-1, -1, 10], 18, 30, 4) +
    on('right', [17, 29, 14], rect('k1', 12, 1, 6, 6)),
  infrastructure:
    box('k', [0, 0, 0], 20, 20, 8) +
    box('w', [0, 0, 9], 20, 20, 8) +
    box('k', [0, 0, 18], 20, 20, 8) +
    [26, 17, 8]
      .map((z, i) => on('right', [20, 20, z], rect('v1', 3, 3, 3, 2.5) + rect(i === 1 ? 'k1' : 'p1', 9, 3, 8, 2)))
      .join(''),
  sandboxes:
    box('w', [0, 0, 0], 26, 26, 8) +
    on('top', [3, 3, 8], rect('p1', 0, 0, 20, 20)) +
    box('v', [6, 5, 8], 9, 9, 9) +
    box('k', [16, 14, 8], 5, 5, 5),
  productivity:
    box('w', [0, 0, 0], 4, 27, 25) +
    on(
      'right',
      [4, 27, 25],
      rect('v1', 0, 0, 27, 7) +
        [10, 15, 20].flatMap((y) => [3, 9, 15, 21].map((x) => rect(x === 15 && y === 15 ? 'v1' : 'p1', x, y, 3.5, 3))).join(''),
    ) +
    line('k', 'M-13 -14v-6M4 -24v-6', 2.5),
  media:
    box('k', [0, 0, 0], 5, 30, 23) +
    on('right', [5, 30, 23], `${rect('w1', 2, 2, 26, 19)}<path class="i-v1" d="M10.5 5.5v12l10-6z"/>`) +
    box('v', [10, 8, 0], 8, 8, 5),
  security:
    line('k', 'M-8 -8v-8c0-11 16-11 16 0v8', 4) +
    box('v', [0, 0, 0], 14, 22, 19) +
    on('right', [14, 22, 19], '<path class="i-k1" d="M11 5a3 3 0 0 1 1.5 5.6V15h-3v-4.4A3 3 0 0 1 11 5z"/>'),
  observability:
    box('p', [-2, -2, 0], 26, 30, 2) +
    box('v', [6, 0, 2], 8, 7, 25) +
    box('w', [6, 9, 2], 8, 7, 16) +
    box('k', [6, 18, 2], 8, 7, 9),
  models:
    on('top', [-3, -3, 0], [3, 9, 15, 21].map((n) => rect('p1', n + 1, -1, 3, 32) + rect('p1', -1, n + 1, 32, 3)).join('')) +
    box('k', [0, 0, 0], 24, 24, 5) +
    box('w', [4, 4, 5], 16, 16, 2) +
    box('v', [8, 8, 7], 8, 8, 4),
  design:
    box('w', [-2, -2, 0], 30, 30, 4) +
    on('top', [-2, -2, 4], line('k', 'M4 25C4 13 13 23 14 16') + rect('k1', 2, 23, 4, 4) + rect('k1', 12, 13, 4, 4)) +
    box('v', [14, -1, 4], 13, 13, 13),
  finance:
    box('w', [4, 6, 0], 20, 30, 3) +
    box('v', [-3, -4, 10], 20, 30, 3) +
    on('top', [-3, -4, 13], rect('k1', 3, 0, 5, 30) + rect('w1', 12, 4, 4, 7)),
  science:
    '<path class="i-w2" d="M-6 -26V-10L-17 9c-2 5 1 8 5 8h24c4 0 7-3 5-8L6 -10v-16z"/>' +
    '<path class="i-w3" d="M1 -26h5v16L17 9c2 5-1 8-5 8H1z"/>' +
    '<path class="i-v2" d="M-11.5 0-17 9c-2 5 1 8 5 8h24c4 0 7-3 5-8l-5.5-9z"/>' +
    '<path class="i-v1" d="M-11.5 0a11.5 4 0 0 0 23 0 11.5 4 0 0 0-23 0z"/>' +
    '<path class="i-k1" d="M-8 -29H8v4H-8z"/><circle class="i-w1" cx="-4" cy="9" r="2.5"/><circle class="i-w1" cx="5" cy="6" r="1.5"/>',
};

export const iconOf = (category: Category): string => ICONS[category];
