/**
 * The disc on the home page. Every dot is one listed tool: each category is a slice, and the most
 * starred tools sit in the middle. The card below it names the best known tools of the chosen slice.
 */
import { logoUrl, repoName, toolPath } from '../lib/catalog.ts';
import { formatNumber } from '../lib/format.ts';

export interface Slice {
  key: string;
  label: string;
  count: number;
  large: number;
  medium: number;
  top: { repo: string; ownerId: number | null }[];
}
interface Dot {
  x: number;
  y: number;
  radius: number;
  slice: number;
}

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
const TURN = 2 * Math.PI;
const GAP = 0.042;
const REACH = 0.82;

const canvas = document.querySelector<HTMLCanvasElement>('[data-dots]');
const label = document.querySelector<HTMLElement>('[data-dots-label]');
const card = document.querySelector<HTMLElement>('[data-dots-card]');
const context = canvas?.getContext('2d');

function place(slices: Slice[]): { dots: Dot[]; middles: number[] } {
  const total = slices.reduce((sum, slice) => sum + slice.count, 0);
  // A sunflower spreads the dots evenly. Cutting it by angle gives each category its share.
  const points = Array.from({ length: total }, (_, i) => ({
    angle: (i * GOLDEN_ANGLE) % TURN,
    distance: Math.sqrt((i + 0.5) / total),
  })).sort((a, b) => a.angle - b.angle);
  const squeeze = 1 - (slices.length * GAP) / TURN;
  const turned = (angle: number, slice: number) => angle * squeeze + (slice + 0.5) * GAP - Math.PI / 2;
  const middles: number[] = [];
  let start = 0;
  const dots = slices.flatMap((slice, index) => {
    const own = points.slice(start, start + slice.count);
    start += slice.count;
    middles.push(turned(((own[0]?.angle ?? 0) + (own.at(-1)?.angle ?? 0)) / 2, index));
    return own
      .sort((a, b) => a.distance - b.distance)
      .map(({ angle, distance }, rank) => ({
        x: Math.cos(turned(angle, index)) * distance,
        y: Math.sin(turned(angle, index)) * distance,
        radius: rank < slice.large ? 0.0085 : rank < slice.medium ? 0.0058 : 0.0036,
        slice: index,
      }));
  });
  return { dots, middles };
}

if (canvas && label && card && context) {
  const slices = JSON.parse(canvas.dataset.dots ?? '[]') as Slice[];
  const { dots, middles } = place(slices);
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  let current = 0;

  const draw = () => {
    const size = canvas.clientWidth;
    const slice = slices[current];
    if (size === 0 || !slice) return;
    const scale = Math.min(devicePixelRatio, 2);
    if (canvas.width !== Math.round(size * scale)) canvas.width = canvas.height = Math.round(size * scale);
    const half = canvas.width / 2;
    const reach = half * REACH;
    const style = getComputedStyle(canvas);
    context.clearRect(0, 0, canvas.width, canvas.height);
    for (const lit of [false, true]) {
      context.fillStyle = lit ? style.accentColor : style.color;
      context.beginPath();
      for (const dot of dots) {
        if ((dot.slice === current) !== lit) continue;
        const radius = dot.radius * reach * (lit ? 1.35 : 1);
        const x = half + dot.x * reach;
        const y = half + dot.y * reach;
        context.moveTo(x + radius, y);
        context.arc(x, y, radius, 0, TURN);
      }
      context.fill();
    }

    const angle = middles[current] ?? 0;
    const below = Math.sin(angle) > 0;
    const x = half + Math.cos(angle) * reach * 1.02;
    context.strokeStyle = style.accentColor;
    context.lineWidth = 1.5 * scale;
    context.beginPath();
    context.moveTo(x, half + Math.sin(angle) * reach * 1.02);
    context.lineTo(x, below ? canvas.height - 16 * scale : 16 * scale);
    context.stroke();
    label.textContent = slice.label;
    label.hidden = false;
    const room = label.offsetWidth / 2;
    label.style.left = `${Math.min(size - room, Math.max(room, x / scale))}px`;
    label.style.top = below ? 'auto' : '0';
    label.style.bottom = below ? '0' : 'auto';
  };

  const fillCard = () => {
    const slice = slices[current];
    if (!slice) return;
    const picture = document.querySelector(`.categories [data-category="${slice.key}"] svg`)?.cloneNode(true);
    if (picture) card.querySelector('svg')?.replaceWith(picture);
    const title = card.querySelector<HTMLAnchorElement>('[data-card-title]');
    if (title) {
      title.textContent = slice.label;
      title.href = `/category/${slice.key}`;
    }
    const count = card.querySelector('[data-card-count]');
    if (count) count.textContent = formatNumber(slice.count);
    for (const [i, item] of [...card.querySelectorAll('li')].entries()) {
      const tool = slice.top[i];
      const link = item.querySelector('a');
      const name = item.querySelector('span');
      const logo = item.querySelector('img');
      item.hidden = !tool;
      if (!tool || !link || !name || !logo) continue;
      link.href = toolPath(tool.repo);
      name.textContent = repoName(tool.repo);
      logo.removeAttribute('src');
      if (tool.ownerId) logo.src = logoUrl(tool.ownerId, 56);
    }
  };

  const show = (index: number) => {
    if (index < 0 || index === current) return;
    current = index;
    draw();
    fillCard();
  };

  // It turns by itself to show that it's alive, until someone takes over. Then their choice stays.
  const timer = setInterval(() => {
    if (!calm.matches && !document.hidden && canvas.clientWidth > 0) show((current + 1) % slices.length);
  }, 3200);
  const choose = (index: number) => {
    if (index < 0) return;
    clearInterval(timer);
    show(index);
  };

  const sliceAt = (event: MouseEvent) => {
    const box = canvas.getBoundingClientRect();
    const x = (((event.clientX - box.left) / box.width) * 2 - 1) / REACH;
    const y = (((event.clientY - box.top) / box.height) * 2 - 1) / REACH;
    if (Math.hypot(x, y) > 1.02) return -1;
    let best = -1;
    let nearest = Number.POSITIVE_INFINITY;
    for (const dot of dots) {
      const distance = (dot.x - x) ** 2 + (dot.y - y) ** 2;
      if (distance < nearest) [nearest, best] = [distance, dot.slice];
    }
    return best;
  };

  canvas.addEventListener('pointermove', (event) => {
    if (event.pointerType !== 'mouse') return;
    const index = sliceAt(event);
    canvas.style.cursor = index < 0 ? '' : 'pointer';
    choose(index);
  });
  // A finger can't hover, so its first tap picks the slice and the second one opens it.
  canvas.addEventListener('click', (event) => {
    const index = sliceAt(event);
    const slice = slices[index];
    if (slice && index === current) location.assign(`/category/${slice.key}`);
    else choose(index);
  });
  for (const link of document.querySelectorAll<HTMLElement>('[data-category]')) {
    const index = slices.findIndex((slice) => slice.key === link.dataset.category);
    link.addEventListener('pointerenter', () => choose(index));
    link.addEventListener('focus', () => choose(index));
  }
  for (const type of ['pointerenter', 'focusin']) card.addEventListener(type, () => clearInterval(timer));

  new ResizeObserver(draw).observe(canvas);
  new MutationObserver(draw).observe(document.documentElement, { attributeFilter: ['data-theme'] });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', draw);
  void document.fonts.ready.then(draw);
}
