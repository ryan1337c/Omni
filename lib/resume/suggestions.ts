import { scoredEntryOf } from "./entryFields";
import {
  MAX_SUGGESTIONS_PER_ITEM,
  WIDOW_LINE_MAX_RATIO,
  WIDOW_SUGGESTION_MESSAGE,
} from "./resumeRules";
import {
  WORK_HISTORY_SECTIONS,
  type BulletRef,
  type HonorEntry,
  type ResumeContent,
  type ResumeSuggestion,
  type SuggestionPass,
} from "./schema";

export type LineRect = {
  top: number;
  bottom: number;
  left: number;
  right: number;
  width: number;
};

export type ActiveSuggestion = {
  /** Tied to item scope, evaluated text, and message so editing resets prior dismissals. */
  dismissKey: string;
  message: string;
  source: "critique" | "widow";
};

export type SummarySuggestionSpan = {
  start: number;
  end: number;
  suggestions: ActiveSuggestion[];
};

export type SuggestionItemTarget =
  | BulletRef
  | { section: "summary" }
  | { section: "honors"; entry: number };

export type ActiveSuggestionsView = {
  bullets: { target: BulletRef; suggestions: ActiveSuggestion[] }[];
  honors: { entry: number; suggestions: ActiveSuggestion[] }[];
  summarySpans: SummarySuggestionSpan[];
  totalCount: number;
};

export type ResolveActiveSuggestionsOptions = {
  widowBullets?: readonly BulletRef[];
  dismissedKeys?: ReadonlySet<string>;
  editingTarget?: SuggestionItemTarget | null;
};

/** Canonical text representation of an Honor so edits to any field invalidate cached Suggestions. */
export function honorSnapshot(honor: HonorEntry): string {
  return JSON.stringify([honor.title, honor.issuer, honor.date, honor.description]);
}

export function suggestionDismissKey(scope: string, itemText: string, message: string): string {
  return `${scope}\0${itemText}\0${message.toLowerCase()}`;
}

/**
 * Detect whether a Bullet's rendered client rects end in a widow line
 * (2+ visual lines where the final line is narrower than 1/4 of the Bullet container).
 */
export function isWidowLineRects(rects: readonly LineRect[], containerWidth: number): boolean {
  if (containerWidth <= 0) return false;
  const visible = rects.filter((rect) => rect.width > 0);
  if (visible.length < 2) return false;

  const lines: { midY: number; height: number; left: number; right: number }[] = [];
  for (const rect of visible) {
    const height = Math.max(1, rect.bottom - rect.top);
    const midY = (rect.top + rect.bottom) / 2;
    const match = lines.find(
      (line) => Math.abs(line.midY - midY) < Math.max(4, Math.min(line.height, height) * 0.5),
    );
    if (match) {
      match.left = Math.min(match.left, rect.left);
      match.right = Math.max(match.right, rect.right);
      match.height = Math.max(match.height, height);
    } else {
      lines.push({ midY, height, left: rect.left, right: rect.right });
    }
  }

  if (lines.length < 2) return false;
  lines.sort((a, b) => a.midY - b.midY);
  const last = lines[lines.length - 1];
  const lastWidth = last.right - last.left;
  return lastWidth > 0 && lastWidth < containerWidth * WIDOW_LINE_MAX_RATIO;
}

type QuotedSummarySuggestion = {
  quote: string;
  suggestion: ActiveSuggestion;
};

export function isSameBulletRef(a: BulletRef, b: BulletRef): boolean {
  return a.section === b.section && a.entry === b.entry && a.bullet === b.bullet;
}

/**
 * Resolve Professional Summary Suggestions into non-overlapping character spans.
 * Exact quotes highlight those sentence(s); `quote: ""` targets the whole paragraph.
 * Unmatched non-empty quotes are dropped unless `fallbackUnmatchedToParagraph` is true
 * (used only while the user is actively editing that sentence).
 */
export function resolveSummarySpans(
  summary: string,
  items: readonly QuotedSummarySuggestion[],
  options: { fallbackUnmatchedToParagraph?: boolean } = {},
): SummarySuggestionSpan[] {
  if (!summary.trim() || items.length === 0) return [];

  const spans: SummarySuggestionSpan[] = [];
  let totalSuggestions = 0;

  for (const { quote, suggestion } of items) {
    if (totalSuggestions >= MAX_SUGGESTIONS_PER_ITEM) break;

    let start: number;
    let end: number;
    if (!quote) {
      start = 0;
      end = summary.length;
    } else {
      const index = summary.indexOf(quote);
      if (index >= 0) {
        start = index;
        end = index + quote.length;
      } else if (options.fallbackUnmatchedToParagraph) {
        start = 0;
        end = summary.length;
      } else {
        continue;
      }
    }

    const identical = spans.find((span) => span.start === start && span.end === end);
    if (identical) {
      identical.suggestions.push(suggestion);
      totalSuggestions += 1;
      continue;
    }

    const overlaps = spans.some((span) => start < span.end && end > span.start);
    if (overlaps) continue;

    spans.push({ start, end, suggestions: [suggestion] });
    totalSuggestions += 1;
  }

  return spans.sort((a, b) => a.start - b.start);
}

function isEditingBullet(editingTarget: SuggestionItemTarget | null | undefined, ref: BulletRef): boolean {
  return (
    editingTarget !== null &&
    editingTarget !== undefined &&
    (editingTarget.section === "experience" || editingTarget.section === "projects") &&
    isSameBulletRef(editingTarget, ref)
  );
}

function isEditingHonor(editingTarget: SuggestionItemTarget | null | undefined, entry: number): boolean {
  return (
    editingTarget !== null &&
    editingTarget !== undefined &&
    editingTarget.section === "honors" &&
    editingTarget.entry === entry
  );
}

function findMatchedIndex<T>(
  scoredItems: readonly T[],
  liveKey: string,
  liveIndex: number,
  isEditing: boolean,
  keyOf: (item: T) => string,
): number | null {
  if (scoredItems[liveIndex] !== undefined && keyOf(scoredItems[liveIndex]) === liveKey) {
    return liveIndex;
  }
  const exactIndex = scoredItems.findIndex((item) => keyOf(item) === liveKey);
  if (exactIndex !== -1) return exactIndex;
  if (isEditing && liveIndex < scoredItems.length) return liveIndex;
  return null;
}

function isWidow(widowBullets: readonly BulletRef[], ref: BulletRef): boolean {
  return widowBullets.some((widow) => isSameBulletRef(widow, ref));
}

function suggestionsForScoredBullet(
  suggestions: readonly ResumeSuggestion[],
  section: BulletRef["section"],
  entry: number,
  bullet: number,
): ResumeSuggestion[] {
  return suggestions.filter(
    (item) =>
      item.target.section === section &&
      item.target.entry === entry &&
      item.target.bullet === bullet,
  );
}

/**
 * Project a SuggestionPass (evaluated against `scoredResume`) onto `liveResume`, merging
 * DOM-detected widow lines, respecting session dismissals, and pinning the actively
 * edited item's Suggestions until focus leaves.
 */
export function resolveActiveSuggestions(
  pass: SuggestionPass,
  scoredResume: ResumeContent,
  liveResume: ResumeContent,
  options: ResolveActiveSuggestionsOptions = {},
): ActiveSuggestionsView {
  const widowBullets = options.widowBullets ?? [];
  const dismissedKeys = options.dismissedKeys ?? new Set<string>();
  const editingTarget = options.editingTarget ?? null;
  const critiqueSuggestions = pass.status === "ok" ? pass.suggestions : [];

  const bullets: ActiveSuggestionsView["bullets"] = [];
  const honors: ActiveSuggestionsView["honors"] = [];
  let totalCount = 0;

  for (const section of WORK_HISTORY_SECTIONS) {
    liveResume[section].forEach((liveEntry, entryIndex) => {
      const scoredEntry = scoredEntryOf({ section, entry: entryIndex }, scoredResume, liveResume);
      const scoredBullets = scoredEntry ? scoredResume[section][scoredEntry.entry].bullets : null;

      liveEntry.bullets.forEach((liveText, bulletIndex) => {
        if (!liveText.trim()) return;
        const target: BulletRef = { section, entry: entryIndex, bullet: bulletIndex };
        const editing = isEditingBullet(editingTarget, target);
        const active: ActiveSuggestion[] = [];

        if (scoredEntry && scoredBullets) {
          const scoredBulletIndex = findMatchedIndex(
            scoredBullets,
            liveText,
            bulletIndex,
            editing,
            (text) => text,
          );
          if (scoredBulletIndex !== null) {
            const scoredText = scoredBullets[scoredBulletIndex];
            for (const item of suggestionsForScoredBullet(
              critiqueSuggestions,
              section,
              scoredEntry.entry,
              scoredBulletIndex,
            )) {
              if (active.length >= MAX_SUGGESTIONS_PER_ITEM) break;
              const dismissKey = suggestionDismissKey(section, scoredText, item.message);
              if (dismissedKeys.has(dismissKey)) continue;
              active.push({ dismissKey, message: item.message, source: "critique" });
            }
          }
        }

        if (active.length < MAX_SUGGESTIONS_PER_ITEM && isWidow(widowBullets, target)) {
          const dismissKey = suggestionDismissKey(`${section}:widow`, liveText, WIDOW_SUGGESTION_MESSAGE);
          if (!dismissedKeys.has(dismissKey)) {
            active.push({ dismissKey, message: WIDOW_SUGGESTION_MESSAGE, source: "widow" });
          }
        }

        if (active.length > 0) {
          bullets.push({ target, suggestions: active });
          totalCount += active.length;
        }
      });
    });
  }

  liveResume.honors.forEach((liveHonor, entryIndex) => {
    const editing = isEditingHonor(editingTarget, entryIndex);
    const scoredIndex = findMatchedIndex(
      scoredResume.honors,
      honorSnapshot(liveHonor),
      entryIndex,
      editing,
      honorSnapshot,
    );
    if (scoredIndex === null) return;

    const scoredKey = honorSnapshot(scoredResume.honors[scoredIndex]);
    const active: ActiveSuggestion[] = [];
    for (const item of critiqueSuggestions) {
      if (item.target.section !== "honors" || item.target.entry !== scoredIndex) continue;
      if (active.length >= MAX_SUGGESTIONS_PER_ITEM) break;
      const dismissKey = suggestionDismissKey("honors", scoredKey, item.message);
      if (dismissedKeys.has(dismissKey)) continue;
      active.push({ dismissKey, message: item.message, source: "critique" });
    }

    if (active.length > 0) {
      honors.push({ entry: entryIndex, suggestions: active });
      totalCount += active.length;
    }
  });

  const summaryUnchanged = liveResume.summary === scoredResume.summary;
  const editingSummary = editingTarget?.section === "summary";
  let summarySpans: SummarySuggestionSpan[] = [];
  if (liveResume.summary.trim() && (summaryUnchanged || editingSummary)) {
    const summaryItems: QuotedSummarySuggestion[] = [];
    for (const item of critiqueSuggestions) {
      if (item.target.section !== "summary") continue;
      const dismissKey = suggestionDismissKey("summary", scoredResume.summary, item.message);
      if (dismissedKeys.has(dismissKey)) continue;
      summaryItems.push({
        quote: item.target.quote,
        suggestion: { dismissKey, message: item.message, source: "critique" },
      });
    }
    summarySpans = resolveSummarySpans(liveResume.summary, summaryItems, {
      fallbackUnmatchedToParagraph: editingSummary,
    });
    totalCount += summarySpans.reduce((sum, span) => sum + span.suggestions.length, 0);
  }

  return { bullets, honors, summarySpans, totalCount };
}
