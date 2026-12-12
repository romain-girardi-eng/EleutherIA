import type { AtlasNodeMeta } from '../cosmograph/AtlasHelpers';
import { ATLAS_THEME } from '../cosmograph/atlasTheme';
import type { AtlasTab, AtlasZoomTier } from './atlasViewState';

export function atlasFlight(milliseconds: number): number {
  return typeof window !== 'undefined'
    && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ? 0
    : milliseconds;
}

export function atlasNodeColour(node: AtlasNodeMeta): string {
  const palette = ATLAS_THEME.nodes;
  switch (node.typeKey) {
    case 'person':
      return node.layer === 'modern' ? palette.scholar : palette.person;
    case 'scholar':
      return palette.scholar;
    case 'work':
      return palette.work;
    case 'passage':
      return palette.passage;
    case 'concept':
      return palette.concept;
    case 'argument':
      return palette.argument;
    case 'school':
      return palette.school;
    case 'debate':
      return palette.debate;
    default:
      return node.color || palette.fallback;
  }
}

export function atlasVisualSize(node: AtlasNodeMeta, core: boolean): number {
  const degree = Number.isFinite(node.degree) ? Math.max(0, node.degree) : 0;
  const size = 2.4 + 2.35 * Math.log2(1 + degree);
  return core ? 38 : Math.min(32, size);
}

export function atlasLabelSettings(
  tab: AtlasTab,
  tier: AtlasZoomTier,
  mobile: boolean,
  focused: boolean,
) {
  const overview = tier === 'overview';
  const authoredOverview = tab === 'atlas' && overview && !focused;
  return {
    showLabels: true,
    showTopLabels: !authoredOverview,
    showDynamicLabels: !overview,
    showClusterLabels: authoredOverview,
    showClusterLabelsLimit: mobile ? 5 : 8,
    showFocusedPointLabel: true,
    showHoveredPointLabel: true,
    showSelectedLabels: true,
    showUnselectedPointLabels: !focused && !authoredOverview,
    selectedPointLabelsLimit: mobile
      ? overview ? 3 : tier === 'mid' ? 5 : 8
      : overview ? 6 : tier === 'mid' ? 10 : 16,
    pointLabelFontSize: mobile ? 12 : tier === 'close' ? 14 : 13,
    clusterLabelFontSize: mobile ? 12 : 14,
    labelMargin: mobile ? 8 : 10,
  };
}
