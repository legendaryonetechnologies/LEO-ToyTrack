import type { ToyCategory } from '../types/domain';

const PALETTES: Record<ToyCategory, { bg: string; a: string; b: string; c: string; icon: string }> = {
  'Building Sets': { bg: '#e0f2fe', a: '#0284c7', b: '#facc15', c: '#fb7185', icon: 'blocks' },
  'Board & Card Games': { bg: '#fff1f2', a: '#f43f5e', b: '#0ea5e9', c: '#facc15', icon: 'board' },
  'STEM & Kits': { bg: '#fef9c3', a: '#0369a1', b: '#f43f5e', c: '#eab308', icon: 'gear' },
  Puzzles: { bg: '#e0f2fe', a: '#fb7185', b: '#0284c7', c: '#fde047', icon: 'puzzle' },
  'Wooden Play': { bg: '#fefce8', a: '#ca8a04', b: '#0ea5e9', c: '#fb7185', icon: 'train' },
  'Pretend Play': { bg: '#ffe4e6', a: '#e11d48', b: '#facc15', c: '#0284c7', icon: 'store' },
  'Outdoor & Active': { bg: '#e0f2fe', a: '#0ea5e9', b: '#facc15', c: '#f43f5e', icon: 'ring' },
};

export function generateToySvgDataUrl(category: ToyCategory, code: string): string {
  const p = PALETTES[category] ?? PALETTES['Building Sets'];
  const label = code.slice(-4);
  let shape = '';

  switch (p.icon) {
    case 'blocks':
      shape = `
        <rect x="44" y="68" width="44" height="30" rx="6" fill="${p.a}"/>
        <rect x="52" y="60" width="12" height="8" rx="3" fill="${p.a}"/>
        <rect x="68" y="60" width="12" height="8" rx="3" fill="${p.a}"/>
        <rect x="92" y="68" width="44" height="30" rx="6" fill="${p.b}"/>
        <rect x="100" y="60" width="12" height="8" rx="3" fill="${p.b}"/>
        <rect x="116" y="60" width="12" height="8" rx="3" fill="${p.b}"/>
        <rect x="68" y="34" width="44" height="30" rx="6" fill="${p.c}"/>
        <rect x="76" y="26" width="12" height="8" rx="3" fill="${p.c}"/>
        <rect x="92" y="26" width="12" height="8" rx="3" fill="${p.c}"/>`;
      break;
    case 'board':
      shape = `
        <rect x="42" y="28" width="96" height="68" rx="10" fill="${p.a}" opacity="0.16" stroke="${p.a}" stroke-width="3"/>
        <rect x="56" y="42" width="20" height="20" rx="4" fill="${p.a}"/>
        <rect x="80" y="42" width="20" height="20" rx="4" fill="${p.b}"/>
        <rect x="104" y="42" width="20" height="20" rx="4" fill="${p.c}"/>
        <rect x="56" y="66" width="20" height="20" rx="4" fill="${p.c}"/>
        <rect x="80" y="66" width="20" height="20" rx="4" fill="${p.a}"/>
        <rect x="104" y="66" width="20" height="20" rx="4" fill="${p.b}"/>`;
      break;
    case 'gear':
      shape = `
        <circle cx="76" cy="60" r="22" fill="none" stroke="${p.a}" stroke-width="8" stroke-dasharray="10 6"/>
        <circle cx="76" cy="60" r="9" fill="${p.b}"/>
        <circle cx="114" cy="48" r="14" fill="none" stroke="${p.c}" stroke-width="6" stroke-dasharray="7 5"/>
        <circle cx="114" cy="48" r="5" fill="${p.a}"/>
        <rect x="50" y="88" width="80" height="8" rx="4" fill="${p.a}" opacity="0.25"/>`;
      break;
    case 'puzzle':
      shape = `
        <rect x="48" y="28" width="42" height="42" rx="6" fill="${p.a}"/>
        <circle cx="90" cy="49" r="9" fill="${p.a}"/>
        <rect x="92" y="28" width="40" height="42" rx="6" fill="${p.c}"/>
        <rect x="48" y="72" width="42" height="30" rx="6" fill="${p.b}"/>
        <rect x="92" y="72" width="40" height="30" rx="6" fill="${p.a}" opacity="0.65"/>`;
      break;
    case 'train':
      shape = `
        <rect x="42" y="54" width="52" height="32" rx="6" fill="${p.a}"/>
        <rect x="50" y="38" width="28" height="18" rx="4" fill="${p.c}"/>
        <rect x="100" y="60" width="38" height="26" rx="6" fill="${p.b}"/>
        <circle cx="56" cy="88" r="10" fill="#1e293b"/>
        <circle cx="80" cy="88" r="10" fill="#1e293b"/>
        <circle cx="118" cy="88" r="10" fill="#1e293b"/>`;
      break;
    case 'store':
      shape = `
        <rect x="46" y="48" width="88" height="50" rx="6" fill="${p.a}" opacity="0.18" stroke="${p.a}" stroke-width="3"/>
        <path d="M40 50 L50 30 H130 L140 50 Z" fill="${p.a}"/>
        <rect x="60" y="64" width="28" height="34" rx="3" fill="${p.b}"/>
        <rect x="96" y="64" width="24" height="20" rx="3" fill="${p.c}"/>`;
      break;
    default:
      shape = `
        <circle cx="90" cy="60" r="30" fill="none" stroke="${p.a}" stroke-width="10"/>
        <circle cx="90" cy="60" r="16" fill="none" stroke="${p.b}" stroke-width="8"/>
        <circle cx="90" cy="60" r="6" fill="${p.c}"/>`;
      break;
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 120" width="180" height="120">
    <rect width="180" height="120" rx="14" fill="${p.bg}"/>
    <circle cx="24" cy="22" r="16" fill="${p.b}" opacity="0.25"/>
    <circle cx="158" cy="98" r="20" fill="${p.c}" opacity="0.22"/>
    ${shape}
    <text x="166" y="18" text-anchor="end" font-family="system-ui,sans-serif" font-size="10" font-weight="700" fill="#334155">${label}</text>
  </svg>`;

  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}
