"use client";

import { useLayoutEffect, useRef, type RefObject } from "react";

import { isWorkHistory } from "@/lib/resume/keywordMatch";
import {
  isSameBulletRef,
  isWidowLineRects,
  type ActiveSuggestionsView,
  type LineRect,
} from "@/lib/resume/suggestions";
import type { BulletRef, ResumeContent } from "@/lib/resume/schema";

import {
  BULLET_SELECTOR,
  PLACEMENT_SELECTOR,
  highlightRegistry,
  paintHighlight,
  placementOf,
} from "./useResumeKeywordHighlights";

const SUGGESTION_HIGHLIGHT = "resume-suggestion";
export const HONOR_SELECTOR = "[data-honor-index]";

/** Marks an Honor line so Suggestions can highlight and anchor to it by index. */
export function honorProps(entry: number) {
  return { "data-honor-index": entry };
}

export function findBulletElement(root: HTMLElement, ref: BulletRef): HTMLElement | null {
  for (const el of root.querySelectorAll<HTMLElement>(`${PLACEMENT_SELECTOR} ${BULLET_SELECTOR}`)) {
    const placement = placementOf(el);
    const bullet = Number(el.dataset.bulletIndex);
    if (
      placement &&
      isWorkHistory(placement) &&
      Number.isInteger(bullet) &&
      isSameBulletRef({ ...placement, bullet }, ref)
    ) {
      return el;
    }
  }
  return null;
}

export function findHonorElement(root: HTMLElement, entry: number): HTMLElement | null {
  return root.querySelector<HTMLElement>(`${HONOR_SELECTOR}[data-honor-index="${entry}"]`);
}

export function findSummaryEditable(root: HTMLElement): HTMLElement | null {
  for (const el of root.querySelectorAll<HTMLElement>(PLACEMENT_SELECTOR)) {
    const placement = placementOf(el);
    if (placement?.section === "summary") {
      return el.querySelector<HTMLElement>("[contenteditable]");
    }
  }
  return null;
}

/** Build a DOM Range spanning `[start, end)` character offsets across text nodes inside `container`. */
export function createTextOffsetRange(container: HTMLElement, start: number, end: number): Range | null {
  if (end <= start) return null;
  const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
  let offset = 0;
  let startNode: Node | null = null;
  let startOffset = 0;
  let endNode: Node | null = null;
  let endOffset = 0;

  let node = walker.nextNode();
  while (node) {
    const length = node.textContent?.length ?? 0;
    if (!startNode && offset + length >= start) {
      startNode = node;
      startOffset = Math.max(0, start - offset);
    }
    if (startNode && offset + length >= end) {
      endNode = node;
      endOffset = Math.max(0, end - offset);
      break;
    }
    offset += length;
    node = walker.nextNode();
  }

  if (!startNode || !endNode) return null;
  const range = document.createRange();
  range.setStart(startNode, startOffset);
  range.setEnd(endNode, endOffset);
  return range;
}

function sameWidowList(a: readonly BulletRef[], b: readonly BulletRef[]): boolean {
  return a.length === b.length && a.every((ref, i) => isSameBulletRef(ref, b[i]));
}

function measureWidowBullets(root: HTMLElement): BulletRef[] {
  const widows: BulletRef[] = [];
  for (const bulletEl of root.querySelectorAll<HTMLElement>(`${PLACEMENT_SELECTOR} ${BULLET_SELECTOR}`)) {
    const placement = placementOf(bulletEl);
    const bullet = Number(bulletEl.dataset.bulletIndex);
    const editable = bulletEl.querySelector<HTMLElement>("[contenteditable]");
    if (!placement || !isWorkHistory(placement) || !Number.isInteger(bullet) || !editable) continue;
    if (!(editable.textContent ?? "").trim()) continue;

    const containerWidth = bulletEl.getBoundingClientRect().width;
    if (containerWidth <= 0) continue;

    const range = document.createRange();
    range.selectNodeContents(editable);
    const rects: LineRect[] = Array.from(range.getClientRects()).map((r) => ({
      top: r.top,
      bottom: r.bottom,
      left: r.left,
      right: r.right,
      width: r.width,
    }));

    if (isWidowLineRects(rects, containerWidth)) {
      widows.push({ ...placement, bullet });
    }
  }
  return widows;
}

/**
 * Measures Experience and Projects Bullets on the rendered paper to detect Widows
 * deterministically from real DOM geometry.
 */
export function useWidowBullets(
  paperRef: RefObject<HTMLElement | null>,
  resume: ResumeContent,
  scale: number,
  paperHeight: number,
  onWidowBulletsChange: (bullets: BulletRef[]) => void,
) {
  const lastWidowsRef = useRef<BulletRef[]>([]);

  useLayoutEffect(() => {
    const root = paperRef.current;
    if (!root) return;
    const measured = measureWidowBullets(root);
    if (!sameWidowList(lastWidowsRef.current, measured)) {
      lastWidowsRef.current = measured;
      onWidowBulletsChange(measured);
    }
  }, [paperRef, resume, scale, paperHeight, onWidowBulletsChange]);
}

function collectSuggestionRanges(root: HTMLElement, view: ActiveSuggestionsView): Range[] {
  const ranges: Range[] = [];

  for (const { target } of view.bullets) {
    const editable = findBulletElement(root, target)?.querySelector("[contenteditable]");
    if (!editable || !(editable.textContent ?? "").trim()) continue;
    const range = document.createRange();
    range.selectNodeContents(editable);
    ranges.push(range);
  }

  for (const { entry } of view.honors) {
    const honorEl = findHonorElement(root, entry);
    if (!honorEl) continue;
    for (const editable of honorEl.querySelectorAll("[contenteditable]")) {
      if (!(editable.textContent ?? "").trim()) continue;
      const range = document.createRange();
      range.selectNodeContents(editable);
      ranges.push(range);
    }
  }

  const summaryEl = findSummaryEditable(root);
  if (summaryEl) {
    for (const span of view.summarySpans) {
      const range = createTextOffsetRange(summaryEl, span.start, span.end);
      if (range) ranges.push(range);
    }
  }

  return ranges;
}

/**
 * Paints amber highlights on flagged Bullets, Honors, and Professional Summary spans
 * via the CSS Custom Highlight API without mutating editable text nodes.
 */
export function useResumeSuggestionHighlights(
  paperRef: RefObject<HTMLElement | null>,
  activeSuggestions: ActiveSuggestionsView,
  enabled: boolean,
  resume: ResumeContent,
) {
  useLayoutEffect(() => {
    const registry = highlightRegistry();
    if (!registry) return;

    const clear = () => registry.delete(SUGGESTION_HIGHLIGHT);
    const root = paperRef.current;
    if (!root || !enabled || activeSuggestions.totalCount === 0) {
      clear();
      return clear;
    }

    paintHighlight(registry, SUGGESTION_HIGHLIGHT, collectSuggestionRanges(root, activeSuggestions), 0);
    return clear;
  }, [paperRef, activeSuggestions, enabled, resume]);
}
