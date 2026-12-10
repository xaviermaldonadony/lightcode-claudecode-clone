import type { ScrollBoxRenderable } from '@opentui/core';
import { useEffect, useState } from 'react';

const THUMB_HEIGHT = 2;
const THUMB_CHAR = '│';
const THUMB_COLOR = '#8a8a8a';

type ScrollIndicatorProps = {
  // The scrollbox to track; null until it mounts.
  target: ScrollBoxRenderable | null;
};

type ScrollMetrics = { top: number; content: number; viewport: number };

// A thin, short thumb that mirrors a scrollbox's position. Display only: it takes no mouse input.
// Hide the scrollbox's own bar with verticalScrollbarOptions={{ visible: false }}.
export function ScrollIndicator({ target }: ScrollIndicatorProps) {
  const [metrics, setMetrics] = useState<ScrollMetrics>({ top: 0, content: 0, viewport: 0 });

  useEffect(() => {
    if (!target) return;
    const update = () =>
      setMetrics({ top: target.scrollTop, content: target.scrollHeight, viewport: target.viewport.height });
    update();
    // Offsets move on scroll; sizes move as messages stream in or the terminal resizes.
    target.verticalScrollBar.on('change', update);
    target.viewport.on('resize', update);
    target.content.on('resize', update);
    return () => {
      target.verticalScrollBar.off('change', update);
      target.viewport.off('resize', update);
      target.content.off('resize', update);
    };
  }, [target]);

  const { top, content, viewport } = metrics;
  const range = content - viewport;
  if (range <= 0 || viewport <= THUMB_HEIGHT) return <box width={1} flexShrink={0} />;

  const offset = Math.round((top / range) * (viewport - THUMB_HEIGHT));
  return (
    <box width={1} flexShrink={0} paddingTop={offset}>
      <text fg={THUMB_COLOR}>{Array(THUMB_HEIGHT).fill(THUMB_CHAR).join('\n')}</text>
    </box>
  );
}
