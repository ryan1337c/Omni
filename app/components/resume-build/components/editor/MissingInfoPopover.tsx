"use client";

import { useLayoutEffect, useRef, useState } from 'react';
import type { MissingInfoIssue } from '@/lib/resume/missingInfo';

export type MissingInfoAnchor = {
  issue: MissingInfoIssue;
  rect: { top: number; bottom: number; left: number };
};

type MissingInfoPopoverProps = {
  anchor: MissingInfoAnchor;
  frameWidth: number;
};

const POPOVER_GAP = 8;
const EDGE_MARGIN = 8;

/**
 * Floating Missing Info card anchored above or below a flagged field without covering editable text.
 */
export default function MissingInfoPopover({ anchor, frameWidth }: MissingInfoPopoverProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  const [placement, setPlacement] = useState<{ top: number; left: number }>({
    top: anchor.rect.top - POPOVER_GAP,
    left: anchor.rect.left,
  });

  useLayoutEffect(() => {
    const card = cardRef.current;
    if (!card) return;
    const width = card.offsetWidth;
    const height = card.offsetHeight;

    const placeAbove = anchor.rect.top >= height + POPOVER_GAP + EDGE_MARGIN;
    const top = placeAbove ? anchor.rect.top - height - POPOVER_GAP : anchor.rect.bottom + POPOVER_GAP;
    const maxLeft = Math.max(EDGE_MARGIN, frameWidth - width - EDGE_MARGIN);
    const left = Math.min(maxLeft, Math.max(EDGE_MARGIN, anchor.rect.left));

    setPlacement({ top, left });
  }, [anchor, frameWidth]);

  const { issue } = anchor;

  return (
    <div
      ref={cardRef}
      role="status"
      aria-label={issue.title}
      onMouseDown={(event) => event.preventDefault()}
      style={{ top: placement.top, left: placement.left }}
      className="pointer-events-none absolute z-30 w-72 max-w-[min(18rem,calc(100%-1rem))] rounded-lg border border-amber-300 bg-white p-3 font-sans text-left text-xs leading-relaxed text-slate-700 shadow-lg ring-1 ring-black/5 dark:border-amber-500/40 dark:bg-slate-900 dark:text-slate-200"
    >
      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-amber-800 dark:text-amber-300">
          <span className="h-1.5 w-1.5 flex-shrink-0 rounded-full bg-amber-500" aria-hidden />
          {issue.title}
        </span>
        {issue.affectsScore && (
          <span className="rounded-full border border-amber-300/80 bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-800 dark:border-amber-500/35 dark:bg-amber-500/15 dark:text-amber-200">
            Affects Match Score
          </span>
        )}
      </div>
      <p className="text-slate-700 dark:text-slate-200">{issue.message}</p>
    </div>
  );
}
