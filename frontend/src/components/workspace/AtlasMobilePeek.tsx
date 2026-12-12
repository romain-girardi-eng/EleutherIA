import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowRight, ChevronDown, ChevronUp, X } from 'lucide-react';
import type { AtlasEdgeMeta, AtlasNodeMeta } from '../cosmograph/AtlasHelpers';
import { useGraphVocabulary } from '../cosmograph/graphVocabulary';
import { nightColour } from './atlasNight';

interface Props {
  node?: AtlasNodeMeta;
  raw: unknown;
  detail: unknown;
  nodes: ReadonlyMap<string, AtlasNodeMeta>;
  edges: ReadonlyArray<AtlasEdgeMeta>;
  expanded: boolean;
  onExpand: () => void;
  onClose: () => void;
  onRead: () => void;
  onPick: (id: string) => void;
}

function descriptionOf(value: unknown, depth = 0): string {
  if (!value || typeof value !== 'object' || depth > 3) return '';
  const record = value as Record<string, unknown>;
  for (const key of ['description', 'summary', 'abstract', 'definition', 'bio']) {
    const field = record[key];
    if (typeof field === 'string' && field.trim()) {
      return field.trim().replace(/\s*\u2014\s*/g, ', ');
    }
  }
  for (const key of ['data', 'detail', 'node', 'properties', 'metadata']) {
    const text = descriptionOf(record[key], depth + 1);
    if (text) return text;
  }
  return '';
}

export default function AtlasMobilePeek({
  node,
  raw,
  detail,
  nodes,
  edges,
  expanded,
  onExpand,
  onClose,
  onRead,
  onPick,
}: Props) {
  const { t } = useTranslation();
  const vocabulary = useGraphVocabulary();

  const connections = useMemo(() => {
    if (!node) return [];
    const result: Array<{
      id: string;
      target: AtlasNodeMeta;
      relation: string;
      incoming: boolean;
    }> = [];
    const seen = new Set<string>();
    for (const edge of edges) {
      const incoming = edge.target === node.id;
      if (!incoming && edge.source !== node.id) continue;
      const other = incoming ? edge.source : edge.target;
      const target = nodes.get(other);
      if (!target || target.id === node.id) continue;
      const key = `${other}:${edge.relation}:${incoming}`;
      if (seen.has(key)) continue;
      seen.add(key);
      result.push({ id: key, target, relation: edge.relation, incoming });
    }
    return result.sort((a, b) =>
      b.target.importance - a.target.importance
      || a.target.label.localeCompare(b.target.label));
  }, [edges, node, nodes]);

  if (!node) return null;
  const description = descriptionOf(detail) || descriptionOf(raw);
  const metadata = [
    vocabulary.kind(node.typeKey),
    node.periodLabel !== 'Unspecified' ? vocabulary.period(node.periodLabel) : '',
    node.schoolLabel !== 'Unattached' ? vocabulary.school(node.schoolLabel) : '',
  ].filter(Boolean).join(' · ');

  const visible = connections.slice(0, expanded ? 60 : 8);

  return (
    <section
      className="atlas-peek"
      data-expanded={expanded}
      aria-labelledby="atlas-peek-title"
    >
      <div className="atlas-peek-heading">
        <button
          type="button"
          className="atlas-peek-expand"
          onClick={onExpand}
          aria-expanded={expanded}
          aria-controls="atlas-peek-body"
          aria-label={expanded
            ? t('cosmograph.night.collapse', { defaultValue: 'Show more of the map' })
            : t('cosmograph.night.expand', { defaultValue: 'Expand details' })}
        >
          {expanded
            ? <ChevronDown className="h-5 w-5" aria-hidden="true" />
            : <ChevronUp className="h-5 w-5" aria-hidden="true" />}
        </button>
        <div className="min-w-0 flex-1">
          <h2 id="atlas-peek-title">
            <i aria-hidden="true" style={{ color: nightColour(node) }} />
            {node.label}
          </h2>
          <p>{metadata}</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={t('common.close', 'Close')}
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>
      <div id="atlas-peek-body" className="atlas-peek-body" key={node.id}>
        {description && <p className="atlas-peek-description">{description}</p>}
        <button type="button" className="atlas-peek-read" onClick={onRead}>
          {t('cosmograph.night.read', { defaultValue: 'Read full entry' })}
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </button>
        {connections.length > 0 && (
          <>
            <h3>
              {t('cosmograph.night.connections', { defaultValue: 'Connections' })}
              <span>{vocabulary.count(connections.length)}</span>
            </h3>
            <ul>
              {visible.map(({ id, target, incoming, relation }) => (
                <li key={id}>
                  <button type="button" onClick={() => onPick(target.id)}>
                    <i aria-hidden="true" style={{ color: nightColour(target) }} />
                    <span className="min-w-0 flex-1">
                      <strong>{target.label}</strong>
                      <small>
                        {incoming ? '← ' : '→ '}
                        {vocabulary.relation(relation)}
                      </small>
                    </span>
                    <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
            {connections.length > visible.length && (
              <button
                type="button"
                className="atlas-peek-read"
                onClick={expanded ? onRead : onExpand}
              >
                {t('cosmograph.night.more', { defaultValue: 'See more connections' })}
              </button>
            )}
          </>
        )}
      </div>
    </section>
  );
}
