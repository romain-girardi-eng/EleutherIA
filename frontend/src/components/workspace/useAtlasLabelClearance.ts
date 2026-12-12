import { useLayoutEffect, type RefObject } from 'react';
import type { AtlasZoomTier } from './atlasViewState';

interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

function overlaps(a: Box, b: Box, gap: number): boolean {
  return a.left < b.right + gap
    && a.right > b.left - gap
    && a.top < b.bottom + gap
    && a.bottom > b.top - gap;
}

/**
 * Final screen-space clearance for the bounded landmark layer.
 * AtlasLandmarks retains ownership of ranking, projection and visibility.
 * Only rendered landmark elements are measured, never the point table.
 */
export function useAtlasLabelClearance(
  hostRef: RefObject<HTMLDivElement | null>,
  enabled: boolean,
  mobile: boolean,
  tier: AtlasZoomTier,
): void {
  useLayoutEffect(() => {
    const host = hostRef.current;
    if (!enabled || !host || typeof MutationObserver === 'undefined') return;

    let frame: number | null = null;
    let disposed = false;

    const limit = mobile
      ? tier === 'overview' ? 3 : tier === 'mid' ? 5 : 8
      : Infinity;

    const observer = new MutationObserver(schedule);
    const observe = () => observer.observe(host, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ['style', 'data-primary', 'data-glow'],
    });

    function schedule() {
      if (disposed || frame !== null) return;
      frame = window.requestAnimationFrame(place);
    }

    function place() {
      frame = null;
      if (disposed || !host) return;

      observer.disconnect();
      try {
        const field = host.getBoundingClientRect();
        if (!field.width || !field.height) return;

        const buttons = Array.from(
          host.querySelectorAll<HTMLButtonElement>('.atlas-landmark > button'),
        );

        // Clear our previous correction before measuring the original
        // position chosen by the landmark renderer.
        for (const button of buttons) {
          button.style.removeProperty('translate');
          button.removeAttribute('data-clearance-hidden');
        }

        const inset = mobile ? 9 : 12;
        const bounds: Box = {
          left: field.left + inset,
          right: field.right - inset,
          top: field.top + inset,
          bottom: field.bottom - (mobile ? 25 : 22),
        };

        const anchors: Box[] = [];
        const candidates = buttons.flatMap((button) => {
          const marker = button.parentElement;
          if (!marker) return [];
          const primary = marker.dataset.primary === 'true';
          const focused = document.activeElement === button;
          const anchor = marker.getBoundingClientRect();
          const radius = primary ? 12 : mobile ? 8 : 6;

          if (getComputedStyle(marker).visibility !== 'hidden') {
            anchors.push({
              left: anchor.left - radius,
              right: anchor.left + radius,
              top: anchor.top - radius,
              bottom: anchor.top + radius,
            });
          }

          if (getComputedStyle(button).visibility === 'hidden') return [];
          const rect = button.getBoundingClientRect();
          if (!rect.width || !rect.height) return [];
          return [{
            button,
            rect,
            anchor,
            primary,
            focused,
            rank: focused ? 3 : primary ? 2 : marker.dataset.glow === 'true' ? 1 : 0,
          }];
        });

        candidates.sort((a, b) => b.rank - a.rank);
        const occupied: Box[] = [];

        for (const { button, rect, anchor, primary, focused } of candidates) {
          const { width, height } = rect;
          const gap = mobile ? 13 : 12;
          const x = anchor.left;
          const y = anchor.top;

          if ((!primary && !focused && occupied.length >= limit)
            || width > bounds.right - bounds.left
            || height > bounds.bottom - bounds.top) {
            if (!focused) button.dataset.clearanceHidden = 'true';
            continue;
          }

          const choices: Array<readonly [number, number]> = [
            [rect.left, rect.top],
            [x - width / 2, y - gap - height],
            [x + gap, y - height / 2],
            [x - gap - width, y - height / 2],
            [x - width / 2, y + gap],
          ];
          let chosen: Box | undefined;

          for (const [left, top] of choices) {
            const boundedLeft = Math.max(bounds.left, Math.min(left, bounds.right - width));
            const boundedTop = Math.max(bounds.top, Math.min(top, bounds.bottom - height));
            const box: Box = {
              left: boundedLeft,
              top: boundedTop,
              right: boundedLeft + width,
              bottom: boundedTop + height,
            };

            if (occupied.some((other) => overlaps(box, other, mobile ? 7 : 5))) continue;
            if (anchors.some((point) => overlaps(box, point, 2))) continue;
            chosen = box;
            break;
          }

          if (!chosen && (primary || focused)) {
            const left = Math.max(bounds.left, Math.min(rect.left, bounds.right - width));
            const top = Math.max(bounds.top, Math.min(rect.top, bounds.bottom - height));
            chosen = { left, top, right: left + width, bottom: top + height };
          }

          if (!chosen) {
            button.dataset.clearanceHidden = 'true';
            continue;
          }

          occupied.push(chosen);
          const dx = Math.round(chosen.left - rect.left);
          const dy = Math.round(chosen.top - rect.top);
          if (dx || dy) button.style.setProperty('translate', `${dx}px ${dy}px`);
        }
      } finally {
        if (!disposed) observe();
      }
    }

    const resize = typeof ResizeObserver === 'undefined'
      ? null
      : new ResizeObserver(schedule);
    resize?.observe(host);
    observe();
    host.addEventListener('focusin', schedule);
    host.addEventListener('focusout', schedule);
    schedule();

    return () => {
      disposed = true;
      observer.disconnect();
      resize?.disconnect();
      host.removeEventListener('focusin', schedule);
      host.removeEventListener('focusout', schedule);
      if (frame !== null) window.cancelAnimationFrame(frame);
      host.querySelectorAll<HTMLButtonElement>('.atlas-landmark > button').forEach((button) => {
        button.style.removeProperty('translate');
        button.removeAttribute('data-clearance-hidden');
      });
    };
  }, [enabled, hostRef, mobile, tier]);
}
