import type { ScrollBoxRenderable } from '@opentui/core';
import { useState, type ReactNode } from 'react';
import { ScrollIndicator } from './scroll-indicator';

type ChatLayoutProps = {
  // The transcript: messages, errors, anything that should scroll.
  children: ReactNode;
  // Pinned below the transcript: status line and input.
  footer: ReactNode;
};

// Left-aligned and capped at 104 columns so long lines stay readable on wide terminals.
// The scrollbox takes the remaining height; the footer never shrinks.
// The parent must have a height (e.g. flexGrow={1}) for flexGrow to work.
export function ChatLayout({ children, footer }: ChatLayoutProps) {
  const [scrollbox, setScrollbox] = useState<ScrollBoxRenderable | null>(null);

  return (
    <box flexDirection='column' flexGrow={1} width='100%' maxWidth={104} gap={1}>
      <box flexDirection='row' flexGrow={1} gap={1}>
        <scrollbox
          ref={setScrollbox}
          stickyScroll
          stickyStart='bottom'
          flexGrow={1}
          verticalScrollbarOptions={{ visible: false }}
        >
          <box flexDirection='column' gap={1}>
            {children}
          </box>
        </scrollbox>
        <ScrollIndicator target={scrollbox} />
      </box>
      <box flexDirection='column' flexShrink={0}>
        {footer}
      </box>
    </box>
  );
}
