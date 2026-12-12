import {
  useEffect,
  useMemo,
  useRef,
  type MutableRefObject,
  type RefObject,
} from 'react';
import type { CosmographRef } from '@cosmograph/react';
import type { AtlasEdgeMeta, AtlasNodeMeta } from '../cosmograph/AtlasHelpers';
import {
  atlasConstellationKey,
  type AtlasConstellationKey,
} from '../cosmograph/FreeWillAtlas';
import type { AtlasZoomTier } from './atlasViewState';
import { nightColour, nightKind, nightSize } from './atlasNight';

interface Props {
  graphRef: RefObject<CosmographRef>;
  redrawRef: MutableRefObject<(() => void) | null>;
  nodes: ReadonlyArray<AtlasNodeMeta>;
  edges: ReadonlyArray<AtlasEdgeMeta>;
  indices: ReadonlyMap<string, number>;
  tier: AtlasZoomTier;
  mobile: boolean;
  selectedId: string | null;
  previewId: string | null;
  constellation: AtlasConstellationKey | null;
  pathIds?: readonly string[];
  onPick: (id: string) => void;
  onPreview: (index: number) => void;
  onLeave: () => void;
}

interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

function intersects(a: Box, b: Box): boolean {
  return a.left < b.right && a.right > b.left
    && a.top < b.bottom && a.bottom > b.top;
}

const LABEL_LIMITS = {
  overview: [4, 9],
  mid: [7, 16],
  close: [11, 26],
} as const;

export default function AtlasLandmarks({
  graphRef,
  redrawRef,
  nodes,
  edges,
  indices,
  tier,
  mobile,
  selectedId,
  previewId,
  constellation,
  pathIds,
  onPick,
  onPreview,
  onLeave,
}: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const lineRef = useRef<SVGPathElement>(null);
  const focusId = selectedId ?? previewId;

  const ranked = useMemo(() => {
    return nodes
      .map((node, index) => ({ node, index }))
      .filter(({ node }) => nightKind(node) !== 'passage')
      .sort((a, b) =>
        b.node.importance - a.node.importance
        || b.node.degree - a.node.degree
        || a.index - b.index);
  }, [nodes]);

  const neighbourhood = useMemo(() => {
    const ids = new Set<string>();
    const pairs: Array<readonly [number, number]> = [];

    if (pathIds?.length) {
      pathIds.forEach((id) => ids.add(id));
      for (let i = 1; i < pathIds.length; i += 1) {
        const a = indices.get(pathIds[i - 1]);
        const b = indices.get(pathIds[i]);
        if (a !== undefined && b !== undefined) pairs.push([a, b]);
      }
    } else if (focusId) {
      ids.add(focusId);
      const centre = indices.get(focusId);
      const neighbours = new Set<number>();
      if (centre !== undefined) {
        for (const edge of edges) {
          const id = edge.source === focusId
            ? edge.target
            : edge.target === focusId ? edge.source : null;
          if (!id) continue;
          const index = indices.get(id);
          if (index !== undefined && index !== centre) neighbours.add(index);
        }
        const ordered = [...neighbours]
          .sort((a, b) => nodes[b].importance - nodes[a].importance || a - b)
          .slice(0, mobile ? 8 : previewId ? 18 : 16);
        for (const index of ordered) {
          ids.add(nodes[index].id);
          pairs.push([centre, index]);
        }
      }
    }
    return { ids, pairs };
  }, [edges, focusId, indices, mobile, nodes, pathIds, previewId]);

  const candidates = useMemo(() => {
    const result = new Map<number, AtlasNodeMeta>();
    const add = (id: string) => {
      const index = indices.get(id);
      if (index !== undefined) result.set(index, nodes[index]);
    };
    if (focusId) add(focusId);
    neighbourhood.ids.forEach(add);

    const maximum = mobile ? 60 : tier === 'overview' ? 90 : 220;
    if (!neighbourhood.ids.size) {
      for (const { index, node } of ranked) {
        if (constellation && atlasConstellationKey(node) !== constellation) continue;
        result.set(index, node);
        if (result.size >= maximum) break;
      }
    }
    return [...result].map(([index, node]) => ({ index, node }));
  }, [constellation, focusId, indices, mobile, neighbourhood, nodes, ranked, tier]);

  useEffect(() => {
    const host = hostRef.current;
    const graph = graphRef.current;
    if (!host || !graph) return;

    const positions = graph.getPointPositions();
    if (!positions || positions.length < nodes.length * 2) return;

    const items = [...host.querySelectorAll<HTMLElement>('[data-landmark]')];
    const labels = items.map((item) => item.querySelector<HTMLButtonElement>('button'));
    const sizes = labels.map((label) => ({
      width: label?.offsetWidth ?? 0,
      height: label?.offsetHeight ?? 0,
    }));

    let frame: number | null = null;
    let disposed = false;

    const paint = () => {
      frame = null;
      if (disposed || graphRef.current !== graph) return;

      const width = host.clientWidth;
      const height = host.clientHeight;
      if (width < 2 || height < 2) return;

      const origin = graph.screenToSpacePosition([0, 0]);
      const corner = graph.screenToSpacePosition([width, height]);
      if (!origin || !corner) return;
      const dx = corner[0] - origin[0];
      const dy = corner[1] - origin[1];
      if (!Number.isFinite(dx) || !Number.isFinite(dy) || !dx || !dy) return;

      const project = (index: number): [number, number] => [
        (positions[index * 2] - origin[0]) * width / dx,
        (positions[index * 2 + 1] - origin[1]) * height / dy,
      ];

      const occupied: Box[] = [];
      const limit = LABEL_LIMITS[tier][mobile ? 0 : 1];
      let count = 0;
      let stars = 0;

      for (let i = 0; i < candidates.length; i += 1) {
        const { index, node } = candidates[i];
        const item = items[i];
        const label = labels[i];
        if (!item || !label) continue;
        const [x, y] = project(index);
        const visible = Number.isFinite(x) && Number.isFinite(y)
          && x > 0 && y > 0 && x < width && y < height;
        item.style.visibility = visible ? 'visible' : 'hidden';
        label.style.visibility = 'hidden';
        label.tabIndex = -1;
        if (!visible) continue;

        item.style.transform = `translate3d(${x}px,${y}px,0)`;
        const important = node.id === focusId || stars < (mobile ? 12 : 32);
        item.dataset.glow = String(important);
        stars += 1;
        if (count >= limit) continue;

        const { width: w, height: h } = sizes[i];
        if (!w || !h || w > width - 16 || h > height - 16) continue;
        const gap = Math.min(17, 7 + nightSize(node, false) * 0.4);
        const choices = [
          [x - w / 2, y - h - gap],
          [x + gap, y - h / 2],
          [x - w - gap, y - h / 2],
          [x - w / 2, y + gap],
        ];

        for (const [left, top] of choices) {
          const box = {
            left: left - 5,
            top: top - 4,
            right: left + w + 5,
            bottom: top + h + 4,
          };
          if (box.left < 4 || box.top < 4
            || box.right > width - 4 || box.bottom > height - 4
            || occupied.some((other) => intersects(box, other))) continue;

          occupied.push(box);
          label.style.transform = `translate3d(${left - x}px,${top - y}px,0)`;
          label.style.visibility = 'visible';
          label.tabIndex = 0;
          count += 1;
          break;
        }
      }

      if (lineRef.current) {
        let path = '';
        for (const [a, b] of neighbourhood.pairs) {
          const [x1, y1] = project(a);
          const [x2, y2] = project(b);
          if (![x1, y1, x2, y2].every(Number.isFinite)) continue;
          path += `M${x1},${y1}L${x2},${y2}`;
        }
        lineRef.current.setAttribute('d', path);
      }
    };

    const schedule = () => {
      if (!disposed && frame === null) frame = window.requestAnimationFrame(paint);
    };

    const measure = () => {
      labels.forEach((label, index) => {
        if (label) {
          sizes[index] = { width: label.offsetWidth, height: label.offsetHeight };
        }
      });
      schedule();
    };

    redrawRef.current = schedule;
    const observer = typeof ResizeObserver === 'undefined'
      ? null
      : new ResizeObserver(measure);
    observer?.observe(host);
    window.addEventListener('resize', measure);
    void document.fonts?.ready.then(() => {
      if (!disposed) measure();
    });
    schedule();

    return () => {
      disposed = true;
      if (frame !== null) window.cancelAnimationFrame(frame);
      observer?.disconnect();
      window.removeEventListener('resize', measure);
      if (redrawRef.current === schedule) redrawRef.current = null;
    };
  }, [candidates, focusId, graphRef, mobile, neighbourhood, nodes, redrawRef, tier]);

  return (
    <div ref={hostRef} className="atlas-landmarks">
      <svg className="atlas-focus-lines" aria-hidden="true">
        <path ref={lineRef} fill="none" />
      </svg>
      {candidates.map(({ node, index }) => (
        <div
          key={node.id}
          data-landmark=""
          data-primary={node.id === focusId}
          className="atlas-landmark"
          style={{ color: nightColour(node) }}
        >
          <i aria-hidden="true" />
          <button
            type="button"
            tabIndex={-1}
            onPointerDown={(event) => event.stopPropagation()}
            onPointerEnter={() => onPreview(index)}
            onPointerLeave={() => onLeave()}
            onClick={(event) => {
              event.stopPropagation();
              onPick(node.id);
            }}
          >
            {node.label}
          </button>
        </div>
      ))}
    </div>
  );
}
