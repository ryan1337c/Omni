"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { FiX } from "react-icons/fi";

import type { ActiveSuggestionAnchor } from "../../hooks/useSuggestionAnchor";

type SuggestionPopoverProps = {
  anchor: ActiveSuggestionAnchor;
  frameWidth: number;
  onDismiss: (dismissKey: string) => void;
  onPointerEnter: () => void;
  onPointerLeave: () => void;
};

const POPOVER_GAP = 8;
const EDGE_MARGIN = 8;

/**
 * Floating Suggestion card anchored above or below a highlighted Bullet, Honor, or
 * Professional Summary span without covering the editable text.
 */
export default function SuggestionPopover({
  anchor,
  frameWidth,
  onDismiss,
  onPointerEnter,
  onPointerLeave,
}: SuggestionPopoverProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  const [placement, setPlacement] = useState<{ top: number; left: number; placeAbove: boolean }>({
    top: anchor.rect.top - POPOVER_GAP,
    left: anchor.rect.left,
    placeAbove: true,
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

    setPlacement({ top, left, placeAbove });
  }, [anchor, frameWidth]);

  const heading = anchor.suggestions.length > 1 ? "Suggestions" : "Suggestion";
  const dismissLabel = anchor.suggestions.length > 1 ? "Dismiss suggestions" : "Dismiss suggestion";

  const dismissAll = () => {
    for (const suggestion of anchor.suggestions) {
      onDismiss(suggestion.dismissKey);
    }
  };

  return (
    <div
      ref={cardRef}
      role="status"
      aria-label={heading}
      onMouseDown={(event) => event.preventDefault()}
      onPointerEnter={onPointerEnter}
      onPointerLeave={onPointerLeave}
      style={{ top: placement.top, left: placement.left }}
      className="absolute z-30 w-80 max-w-[min(20rem,calc(100%-1rem))] rounded-lg border border-amber-300 bg-white p-3 font-sans text-left text-xs leading-relaxed text-slate-700 shadow-lg ring-1 ring-black/5 dark:border-amber-500/40 dark:bg-slate-900 dark:text-slate-200"
    >
      <div className="mb-2 flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="inline-flex min-w-0 items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-amber-800 dark:text-amber-300">
          <span className="h-1.5 w-1.5 flex-shrink-0 rounded-full bg-amber-500" aria-hidden />
          {heading}
        </span>
        <div className="ml-auto flex flex-shrink-0 items-center gap-1.5">
          {anchor.pinned && (
            <span className="text-[10px] font-medium text-slate-400 dark:text-slate-500">Esc to hide</span>
          )}
          <button
            type="button"
            onClick={dismissAll}
            title={dismissLabel}
            aria-label={dismissLabel}
            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-slate-500 transition-colors hover:bg-amber-50 hover:text-amber-900 dark:text-slate-400 dark:hover:bg-amber-500/15 dark:hover:text-amber-200"
          >
            <FiX className="h-3 w-3" aria-hidden />
            Dismiss
          </button>
        </div>
      </div>

      <ul className="space-y-2">
        {anchor.suggestions.map((suggestion) => (
          <li
            key={suggestion.dismissKey}
            className="border-t border-slate-100 pt-2 first:border-t-0 first:pt-0 dark:border-slate-800"
          >
            <p className="text-slate-700 dark:text-slate-200">{suggestion.message}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}
