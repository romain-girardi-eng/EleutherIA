import type { AtlasNodeMeta } from '../cosmograph/AtlasHelpers';

export const NIGHT_COLOURS = {
  person: '#ffb987',
  scholar: '#f49ac2',
  work: '#ffdc85',
  passage: '#85aac9',
  concept: '#62e4ed',
  argument: '#b8a0ff',
  school: '#77e5ae',
  debate: '#ff8e97',
  other: '#aabbd4',
} as const;

export type NightKind = keyof typeof NIGHT_COLOURS;

export function nightKind(node: AtlasNodeMeta): NightKind {
  if (node.layer === 'modern' && node.typeKey === 'person') return 'scholar';
  return Object.prototype.hasOwnProperty.call(NIGHT_COLOURS, node.typeKey)
    ? node.typeKey as NightKind
    : 'other';
}

export function nightColour(node: AtlasNodeMeta): string {
  return NIGHT_COLOURS[nightKind(node)];
}

export function nightSize(node: AtlasNodeMeta, core: boolean): number {
  const kind = nightKind(node);
  const degree = Number.isFinite(node.degree) ? Math.max(0, node.degree) : 0;
  const weight = Math.log2(1 + degree);

  if (kind === 'passage') return Math.min(1.65, 0.65 + weight * 0.12);

  const prominent = kind === 'person'
    || kind === 'work'
    || kind === 'concept'
    || kind === 'scholar';

  const base = prominent ? 2.8 : 1.15;
  const scale = prominent ? 1.65 : 0.85;
  return Math.min(27, Math.max(core ? 17 : base, base + weight * scale));
}
