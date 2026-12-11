import scale from './assets/scale.svg';
import mount from './assets/mount.svg';
import outer from './assets/outer.svg';
import middle from './assets/middle.svg';
import inner from './assets/inner.svg';
import face from './assets/face.svg';
import mineral from './assets/carl-mineral-core-SG3OPISY.jpg';
import { COLLAR_VIEWBOX } from './commandDeckRing';

export const coreMineral = mineral;
const layers = [
  ['scale', 'deck-ring-scale', scale],
  ['mount', 'deck-ring-collar deck-ring-collar--mount', mount],
  ['outer', 'deck-ring-holo deck-ring-holo--outer', outer],
  ['middle', 'deck-ring-holo deck-ring-holo--middle', middle],
  ['inner', 'deck-ring-holo deck-ring-holo--inner', inner],
  ['face', 'deck-ring-collar deck-ring-collar--face', face],
];
let serial = 0;
function scopeSvg(svg, prefix, collar) {
  const scoped = svg
    .replace(/\bid="([^"]+)"/g, (_, id) => `id="${prefix}${id}"`)
    .replace(/\bhref="#([^"]+)"/g, (_, id) => `href="#${prefix}${id}"`)
    .replace(/url\(#([^)]+)\)/g, (_, id) => `url(#${prefix}${id})`);
  return collar ? scoped.replace(/viewBox="[^"]+"/, `viewBox="${COLLAR_VIEWBOX}"`) : scoped;
}

export function dialArtwork() {
  const instance = ++serial;
  return layers.map(([id, cls, svg]) => {
    const prefix = `bfw-dial-${instance}-${id}-`;
    return `<div class="deck-ring-vector ${cls}" data-ring-part="${id}" data-svg-prefix="${prefix}" aria-hidden="true">${scopeSvg(svg, prefix, id === 'mount' || id === 'face')}</div>`;
  }).join('');
}

const SCALE_TICKS = Array.from({ length: 31 }, (_, index) => {
  const radians = (index - 15) * Math.PI / 135;
  const innerRadius = index % 5 === 0 ? 185 : 190;
  return {
    x1: 72 + 194 * Math.sin(radians),
    y1: 197 - 194 * Math.cos(radians),
    x2: 72 + innerRadius * Math.sin(radians),
    y2: 197 - innerRadius * Math.cos(radians),
    major: index % 5 === 0,
  };
});

export function alignmentScale() {
  return '<svg class="deck-ring-index" viewBox="0 0 144 24" data-aligned="false" aria-hidden="true">' +
    SCALE_TICKS.map(({major, ...coordinates}, index) =>
      '<line ' + Object.entries(coordinates).map(([key, value]) => `${key}="${value}"`).join(' ') +
      (major ? ' data-major="true"' : '') + (index === 15 ? ' data-center="true"' : '') + '/>'
    ).join('') + '</svg>';
}

// The built-in settings card takes the original upper-right mount.
export const defaultCard = Object.freeze({
  id: 'dial-settings',
  title: {zh:'设置', en:'Settings', ja:'設定'},
  description: {zh:'盘心图片与背景', en:'Core image & backdrop', ja:'中心画像と背景'},
});
export const cardOutline = 'M17 1H106Q111 1 115 5L124 14H158Q164 14 168 18L177 27Q179 30 179 35V87Q179 91 175 95L169 99Q166 101 162 101H16Q11 101 7 97L4 94Q1 91 1 86V18Q1 13 5 9L11 3Q14 1 17 1Z';
const icons = {
  settings: '<path d="M3 6h7m4 0h7M3 12h11m4 0h3M3 18h3m4 0h11M10 4v4m4 2v4M6 16v4"/>',
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5m5-5v12"/>',
  reset: '<path d="M3 12a9 9 0 1 1 9 9 9.75 9.75 0 0 1-6.74-2.74L3 15m0 6v-6h6"/>',
  close: '<path d="m6 6 12 12m0-12L6 18"/>',
  card: '<path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H19a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H6.5a1 1 0 0 1 0-5H20M8 11h8M8 7h6"/>',
  arrow: '<path d="m9 18 6-6-6-6"/>',
};
export const symbol = (name, size = 16, cls = '', stroke = 1.55) =>
  `<svg class="${cls}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]}</svg>`;

export const entryEtch = `<svg class="deck-entry-etch" viewBox="0 0 22 10" aria-hidden="true">
  <path class="deck-entry-etch-marks" d="M3 8l3-6m2 6 3-6m2 6 3-6m2 6 3-6" />
  <g class="deck-entry-register">
    <path d="M2.5 6.4h3.4m2 0h1.1m1.65 0H12.25" vector-effect="non-scaling-stroke" />
    <circle cx="15.7" cy="6.4" r="2.15" vector-effect="non-scaling-stroke" />
  </g>
</svg>`;
