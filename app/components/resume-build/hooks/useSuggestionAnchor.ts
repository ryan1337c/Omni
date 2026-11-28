"use client";

import { useCallback, useEffect, useRef, useState, type RefObject } from "react";

import { isWorkHistory } from "@/lib/resume/keywordMatch";
import {
  isSameBulletRef,
  type ActiveSuggestion,
  type ActiveSuggestionsView,
  type SuggestionItemTarget,
} from "@/lib/resume/suggestions";
import type { BulletRef, ResumeContent } from "@/lib/resume/schema";

import { BULLET_SELECTOR, placementOf } from "./useResumeKeywordHighlights";
import {
  HONOR_SELECTOR,
  createTextOffsetRange,
  findBulletElement,
  findHonorElement,
  findSummaryEditable,
} from "./useResumeSuggestionHighlights";

/** Grace window so pointer travel from highlighted text onto the popover does not dismiss it. */
const HOVER_CLOSE_DELAY_MS = 180;

export type SuggestionAnchorRect = {
  top: number;
  bottom: number;
  left: number;
  right: number;
};

export type ActiveSuggestionAnchor = {
  id: string;
  suggestions: ActiveSuggestion[];
  rect: SuggestionAnchorRect;
  pinned: boolean;
};

type AnchorTarget =
  | { kind: "bullet"; ref: BulletRef }
  | { kind: "honor"; entry: number }
  | { kind: "summary"; spanIndex: number };

function anchorId(target: AnchorTarget): string {
  if (target.kind === "bullet") {
    return `bullet:${target.ref.section}:${target.ref.entry}:${target.ref.bullet}`;
  }
  if (target.kind === "honor") return `honor:${target.entry}`;
  return `summary:${target.spanIndex}`;
}

function relativeRect(box: DOMRect, frame: DOMRect): SuggestionAnchorRect {
  return {
    top: box.top - frame.top,
    bottom: box.bottom - frame.top,
    left: box.left - frame.left,
    right: box.right - frame.left,
  };
}

function lookupAnchorSuggestions(
  target: AnchorTarget,
  view: ActiveSuggestionsView,
): ActiveSuggestion[] | null {
  if (target.kind === "bullet") {
    return view.bullets.find(({ target: ref }) => isSameBulletRef(ref, target.ref))?.suggestions ?? null;
  }
  if (target.kind === "honor") {
    return view.honors.find(({ entry }) => entry === target.entry)?.suggestions ?? null;
  }
  const span = view.summarySpans[target.spanIndex] ?? view.summarySpans[0];
  return span?.suggestions ?? null;
}

function measureAnchorRect(
  target: AnchorTarget,
  paper: HTMLElement,
  frame: HTMLElement,
  view: ActiveSuggestionsView,
): SuggestionAnchorRect | null {
  const frameBox = frame.getBoundingClientRect();

  if (target.kind === "bullet") {
    const editable = findBulletElement(paper, target.ref)?.querySelector<HTMLElement>("[contenteditable]");
    return editable ? relativeRect(editable.getBoundingClientRect(), frameBox) : null;
  }
  if (target.kind === "honor") {
    const honorEl = findHonorElement(paper, target.entry);
    return honorEl ? relativeRect(honorEl.getBoundingClientRect(), frameBox) : null;
  }
  const span = view.summarySpans[target.spanIndex] ?? view.summarySpans[0];
  const summaryEl = findSummaryEditable(paper);
  if (!span || !summaryEl) return null;
  const range = createTextOffsetRange(summaryEl, span.start, span.end);
  const box = range ? range.getBoundingClientRect() : summaryEl.getBoundingClientRect();
  return relativeRect(box, frameBox);
}

function editingTargetFromElement(element: HTMLElement | null): SuggestionItemTarget | null {
  if (!element) return null;
  const bulletEl = element.closest<HTMLElement>(BULLET_SELECTOR);
  if (bulletEl) {
    const placement = placementOf(bulletEl);
    const bullet = Number(bulletEl.dataset.bulletIndex);
    if (placement && isWorkHistory(placement) && Number.isInteger(bullet)) {
      return { ...placement, bullet };
    }
  }

  const honorEl = element.closest<HTMLElement>(HONOR_SELECTOR);
  if (honorEl) {
    const entry = Number(honorEl.dataset.honorIndex);
    if (Number.isInteger(entry)) return { section: "honors", entry };
  }

  const placement = placementOf(element);
  if (placement?.section === "summary") return { section: "summary" };

  return null;
}

function caretOffsetIn(container: HTMLElement): number | null {
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0) return null;
  const range = selection.getRangeAt(0);
  if (!container.contains(range.startContainer)) return null;
  const prefix = document.createRange();
  prefix.selectNodeContents(container);
  prefix.setEnd(range.startContainer, range.startOffset);
  return prefix.toString().length;
}

function summarySpanAtPoint(
  summaryEl: HTMLElement,
  spans: ActiveSuggestionsView["summarySpans"],
  clientX: number,
  clientY: number,
): number {
  for (let i = 0; i < spans.length; i++) {
    const range = createTextOffsetRange(summaryEl, spans[i].start, spans[i].end);
    if (!range) continue;
    for (const rect of Array.from(range.getClientRects())) {
      if (clientX >= rect.left && clientX <= rect.right && clientY >= rect.top && clientY <= rect.bottom) {
        return i;
      }
    }
  }
  return -1;
}

function summarySpanAtOffset(spans: ActiveSuggestionsView["summarySpans"], offset: number): number {
  const exact = spans.findIndex((span) => offset >= span.start && offset <= span.end);
  if (exact !== -1) return exact;
  return spans.length === 1 ? 0 : -1;
}

function anchorTargetFromPointer(
  element: HTMLElement | null,
  clientX: number,
  clientY: number,
  paper: HTMLElement,
  view: ActiveSuggestionsView,
): AnchorTarget | null {
  const editTarget = editingTargetFromElement(element);
  if (!editTarget) return null;
  if (editTarget.section === "summary") {
    const summaryEl = findSummaryEditable(paper);
    if (!summaryEl) return null;
    const spanIndex = summarySpanAtPoint(summaryEl, view.summarySpans, clientX, clientY);
    return spanIndex >= 0 ? { kind: "summary", spanIndex } : null;
  }
  const candidate: AnchorTarget =
    editTarget.section === "honors"
      ? { kind: "honor", entry: editTarget.entry }
      : { kind: "bullet", ref: editTarget };
  return lookupAnchorSuggestions(candidate, view) ? candidate : null;
}

function sameEditingTarget(a: SuggestionItemTarget | null, b: SuggestionItemTarget | null): boolean {
  if (a === b) return true;
  if (!a || !b || a.section !== b.section) return false;
  if (a.section === "summary" && b.section === "summary") return true;
  if (a.section === "honors" && b.section === "honors") return a.entry === b.entry;
  if (
    (a.section === "experience" || a.section === "projects") &&
    (b.section === "experience" || b.section === "projects")
  ) {
    return isSameBulletRef(a, b);
  }
  return false;
}

/**
 * Coordinates hover reveal and focus pinning for Suggestion popovers on `JakeResumePaper`.
 * Focus pins the active target until blur or Escape without letting hover steal its anchor.
 */
export function useSuggestionAnchor(
  frameRef: RefObject<HTMLElement | null>,
  paperRef: RefObject<HTMLElement | null>,
  activeSuggestions: ActiveSuggestionsView,
  enabled: boolean,
  resume: ResumeContent,
  scale: number,
  onEditingTargetChange: (target: SuggestionItemTarget | null) => void,
) {
  const [hoveredTarget, setHoveredTarget] = useState<AnchorTarget | null>(null);
  const [pinnedTarget, setPinnedTarget] = useState<AnchorTarget | null>(null);
  const [escapedId, setEscapedId] = useState<string | null>(null);
  const [measuredRect, setMeasuredRect] = useState<{ id: string; rect: SuggestionAnchorRect } | null>(null);

  const editingTargetRef = useRef<SuggestionItemTarget | null>(null);
  const pinnedTargetRef = useRef<AnchorTarget | null>(null);
  const escapedIdRef = useRef<string | null>(null);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pointerOverPopoverRef = useRef(false);
  const viewRef = useRef(activeSuggestions);

  useEffect(() => {
    viewRef.current = activeSuggestions;
  }, [activeSuggestions]);

  useEffect(() => {
    pinnedTargetRef.current = pinnedTarget;
    escapedIdRef.current = escapedId;
  }, [pinnedTarget, escapedId]);

  const setEditingTarget = useCallback(
    (next: SuggestionItemTarget | null) => {
      if (sameEditingTarget(editingTargetRef.current, next)) return;
      editingTargetRef.current = next;
      onEditingTargetChange(next);
    },
    [onEditingTargetChange],
  );

  const cancelCloseTimer = useCallback(() => {
    if (closeTimerRef.current !== null) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  const scheduleHoverClose = useCallback(() => {
    cancelCloseTimer();
    closeTimerRef.current = setTimeout(() => {
      if (!pointerOverPopoverRef.current) {
        setHoveredTarget(null);
      }
    }, HOVER_CLOSE_DELAY_MS);
  }, [cancelCloseTimer]);

  const measureAndStore = useCallback(
    (target: AnchorTarget | null) => {
      const paper = paperRef.current;
      const frame = frameRef.current;
      if (!target || !paper || !frame) {
        setMeasuredRect(null);
        return;
      }
      const rect = measureAnchorRect(target, paper, frame, viewRef.current);
      setMeasuredRect(rect ? { id: anchorId(target), rect } : null);
    },
    [paperRef, frameRef],
  );

  useEffect(() => {
    if (!enabled) {
      cancelCloseTimer();
      setEditingTarget(null);
      return;
    }
    const paper = paperRef.current;
    if (!paper) return;

    const pinFromFocus = (targetEl: HTMLElement | null) => {
      const editTarget = editingTargetFromElement(targetEl);
      setEditingTarget(editTarget);
      setEscapedId(null);

      if (!editTarget) {
        setPinnedTarget(null);
        return;
      }
      let next: AnchorTarget | null;
      if (editTarget.section === "honors") {
        next = { kind: "honor", entry: editTarget.entry };
      } else if (editTarget.section === "summary") {
        const summaryEl = findSummaryEditable(paper);
        const offset = summaryEl ? caretOffsetIn(summaryEl) : null;
        const spanIndex =
          offset !== null
            ? summarySpanAtOffset(viewRef.current.summarySpans, offset)
            : viewRef.current.summarySpans.length > 0
              ? 0
              : -1;
        next = spanIndex >= 0 ? { kind: "summary", spanIndex } : null;
      } else {
        next = { kind: "bullet", ref: editTarget };
      }
      setPinnedTarget(next);
      measureAndStore(next);
    };

    const onPointerMove = (event: PointerEvent) => {
      const candidate = anchorTargetFromPointer(
        event.target as HTMLElement | null,
        event.clientX,
        event.clientY,
        paper,
        viewRef.current,
      );
      if (candidate) {
        cancelCloseTimer();
        setHoveredTarget(candidate);
        const pinned = pinnedTargetRef.current;
        const hasActivePin =
          pinned !== null &&
          anchorId(pinned) !== escapedIdRef.current &&
          lookupAnchorSuggestions(pinned, viewRef.current) !== null;
        if (!hasActivePin) {
          measureAndStore(candidate);
        }
        return;
      }
      if (!pointerOverPopoverRef.current) {
        scheduleHoverClose();
      }
    };

    const onPointerLeave = () => {
      if (!pointerOverPopoverRef.current) {
        scheduleHoverClose();
      }
    };

    const onFocusIn = (event: FocusEvent) => {
      pinFromFocus(event.target as HTMLElement | null);
    };

    const onFocusOut = (event: FocusEvent) => {
      const next = event.relatedTarget as HTMLElement | null;
      if (next && paper.contains(next)) {
        pinFromFocus(next);
        return;
      }
      setEditingTarget(null);
      setPinnedTarget(null);
      setEscapedId(null);
    };

    const onSelectionChange = () => {
      if (editingTargetRef.current?.section !== "summary") return;
      const summaryEl = findSummaryEditable(paper);
      if (!summaryEl) return;
      const offset = caretOffsetIn(summaryEl);
      if (offset === null) return;
      const spanIndex = summarySpanAtOffset(viewRef.current.summarySpans, offset);
      const next: AnchorTarget | null = spanIndex >= 0 ? { kind: "summary", spanIndex } : null;
      setPinnedTarget(next);
      measureAndStore(next);
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (pinnedTargetRef.current) {
        setEscapedId(anchorId(pinnedTargetRef.current));
      }
      setHoveredTarget(null);
    };

    paper.addEventListener("pointermove", onPointerMove);
    paper.addEventListener("pointerleave", onPointerLeave);
    paper.addEventListener("focusin", onFocusIn);
    paper.addEventListener("focusout", onFocusOut);
    document.addEventListener("selectionchange", onSelectionChange);
    document.addEventListener("keydown", onKeyDown);

    return () => {
      cancelCloseTimer();
      setEditingTarget(null);
      paper.removeEventListener("pointermove", onPointerMove);
      paper.removeEventListener("pointerleave", onPointerLeave);
      paper.removeEventListener("focusin", onFocusIn);
      paper.removeEventListener("focusout", onFocusOut);
      document.removeEventListener("selectionchange", onSelectionChange);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [enabled, paperRef, cancelCloseTimer, scheduleHoverClose, setEditingTarget, measureAndStore]);

  const pinnedValid =
    enabled &&
    pinnedTarget &&
    anchorId(pinnedTarget) !== escapedId &&
    lookupAnchorSuggestions(pinnedTarget, activeSuggestions)
      ? pinnedTarget
      : null;
  const chosen = enabled ? (pinnedValid ?? hoveredTarget) : null;

  // Keep the anchor rect in sync when typing wraps a line or the paper scales.
  useEffect(() => {
    if (!chosen) return;
    const frameId = requestAnimationFrame(() => measureAndStore(chosen));
    return () => cancelAnimationFrame(frameId);
  }, [chosen, resume, scale, activeSuggestions, measureAndStore]);

  let activeAnchor: ActiveSuggestionAnchor | null = null;
  if (chosen && measuredRect && measuredRect.id === anchorId(chosen)) {
    const suggestions = lookupAnchorSuggestions(chosen, activeSuggestions);
    if (suggestions && suggestions.length > 0) {
      activeAnchor = {
        id: measuredRect.id,
        suggestions,
        rect: measuredRect.rect,
        pinned: Boolean(pinnedValid),
      };
    }
  }

  const onPopoverPointerEnter = useCallback(() => {
    pointerOverPopoverRef.current = true;
    cancelCloseTimer();
  }, [cancelCloseTimer]);

  const onPopoverPointerLeave = useCallback(() => {
    pointerOverPopoverRef.current = false;
    scheduleHoverClose();
  }, [scheduleHoverClose]);

  return {
    activeAnchor,
    popoverHandlers: {
      onPointerEnter: onPopoverPointerEnter,
      onPointerLeave: onPopoverPointerLeave,
    },
  };
}
