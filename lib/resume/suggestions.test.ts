import { describe, expect, it } from "vitest";

import { parseResumeContent } from "./parseResumeJson";
import { WIDOW_SUGGESTION_MESSAGE } from "./resumeRules";
import type { ResumeContent, SuggestionPass } from "./schema";
import {
  isWidowLineRects,
  resolveActiveSuggestions,
  resolveSummarySpans,
  type LineRect,
} from "./suggestions";

const baseResume = (): ResumeContent =>
  parseResumeContent({
    header: { name: "Jake Ryan", phone: "", email: "", linkedin: "", github: "" },
    summary:
      "Full-stack engineer with 4 years building web apps. Passionate self-starter and results-driven team player. Ready to deliver impact.",
    experience: [
      {
        title: "Software Engineer",
        company: "Acme",
        location: "Austin, TX",
        dates: "Jan 2023 -- Present",
        bullets: [
          "Built checkout APIs in Node.js for internal teams.",
          "Led migration from REST to GraphQL cutting p95 latency by 35% across 40k daily users.",
        ],
      },
    ],
    projects: [
      {
        name: "CacheKit",
        technologies: "Redis, TypeScript",
        dates: "2024",
        bullets: ["Created a caching wrapper for Node services."],
      },
    ],
    honors: [
      {
        title: "First Place",
        issuer: "HackTX",
        date: "2023",
        description: "",
      },
    ],
  });

function rect(top: number, left: number, width: number, height = 14): LineRect {
  return { top, bottom: top + height, left, right: left + width, width };
}

describe("isWidowLineRects", () => {
  it("returns false for a single-line Bullet", () => {
    expect(isWidowLineRects([rect(0, 0, 520)], 680)).toBe(false);
  });

  it("returns true when the second line covers less than 1/4 of the Bullet width", () => {
    expect(isWidowLineRects([rect(0, 0, 670), rect(16, 0, 120)], 680)).toBe(true);
  });

  it("returns false when the second line is at least 1/4 of the Bullet width", () => {
    expect(isWidowLineRects([rect(0, 0, 670), rect(16, 0, 170)], 680)).toBe(false);
  });

  it("merges inline fragments on the same visual line before measuring width", () => {
    // Two fragments on line 2 spanning x=0..240 (>= 170 threshold for width 680)
    expect(
      isWidowLineRects([rect(0, 0, 670), rect(16, 0, 110), rect(16, 115, 125)], 680),
    ).toBe(false);
  });
});

describe("resolveSummarySpans", () => {
  const summary =
    "Full-stack engineer with 4 years building web apps. Passionate self-starter and team player. Ready to deliver impact.";

  it("highlights the exact sentence span when the quote matches", () => {
    const quote = "Passionate self-starter and team player.";
    const spans = resolveSummarySpans(summary, [
      {
        quote,
        suggestion: {
          dismissKey: "k1",
          message: "Cut empty buzzwords and state concrete work instead.",
          source: "critique",
        },
      },
    ]);

    expect(spans).toEqual([
      {
        start: summary.indexOf(quote),
        end: summary.indexOf(quote) + quote.length,
        suggestions: [
          {
            dismissKey: "k1",
            message: "Cut empty buzzwords and state concrete work instead.",
            source: "critique",
          },
        ],
      },
    ]);
  });

  it("falls back to the whole paragraph when quote is empty (e.g. missing Who/What/Value)", () => {
    const spans = resolveSummarySpans(summary, [
      {
        quote: "",
        suggestion: {
          dismissKey: "k1",
          message: "Expand on the concrete value you bring to this employer.",
          source: "critique",
        },
      },
    ]);

    expect(spans).toHaveLength(1);
    expect(spans[0].start).toBe(0);
    expect(spans[0].end).toBe(summary.length);
  });

  it("drops unmatched non-empty quotes unless fallbackUnmatchedToParagraph is enabled for active editing", () => {
    const items = [
      {
        quote: "Sentence that is not present.",
        suggestion: { dismissKey: "k1", message: "Tighten wording.", source: "critique" as const },
      },
    ];

    expect(resolveSummarySpans(summary, items)).toEqual([]);
    expect(resolveSummarySpans(summary, items, { fallbackUnmatchedToParagraph: true })).toEqual([
      {
        start: 0,
        end: summary.length,
        suggestions: [items[0].suggestion],
      },
    ]);
  });

  it("keeps multiple Summary spans non-overlapping and merges identical quotes", () => {
    const first = "Passionate self-starter and team player.";
    const overlap = "self-starter and team player. Ready to deliver impact.";
    const spans = resolveSummarySpans(summary, [
      {
        quote: first,
        suggestion: { dismissKey: "k1", message: "Cut buzzwords.", source: "critique" },
      },
      {
        quote: first,
        suggestion: { dismissKey: "k2", message: "Replace with concrete achievements.", source: "critique" },
      },
      {
        quote: overlap,
        suggestion: { dismissKey: "k3", message: "Overlapping span should be dropped.", source: "critique" },
      },
    ]);

    expect(spans).toHaveLength(1);
    expect(spans[0].suggestions.map((s) => s.message)).toEqual([
      "Cut buzzwords.",
      "Replace with concrete achievements.",
    ]);
  });
});

describe("resolveActiveSuggestions", () => {
  it("maps unchanged Bullets, Honors, and Summary Suggestions and merges widow lines", () => {
    const resume = baseResume();
    const pass: SuggestionPass = {
      status: "ok",
      suggestions: [
        {
          target: { section: "experience", entry: 0, bullet: 0 },
          message: "Add a metric or concrete outcome for the checkout APIs.",
        },
        {
          target: { section: "honors", entry: 0 },
          message: "Add one short clause describing the competition scale or why you won.",
        },
        {
          target: { section: "summary", quote: "Passionate self-starter and results-driven team player." },
          message: "Replace filler buzzwords with concrete work that fits this role.",
        },
      ],
    };

    const view = resolveActiveSuggestions(pass, resume, resume, {
      widowBullets: [{ section: "projects", entry: 0, bullet: 0 }],
    });

    expect(view.bullets).toHaveLength(2);
    expect(view.bullets[0].target).toEqual({ section: "experience", entry: 0, bullet: 0 });
    expect(view.bullets[1]).toEqual({
      target: { section: "projects", entry: 0, bullet: 0 },
      suggestions: [
        expect.objectContaining({
          message: WIDOW_SUGGESTION_MESSAGE,
          source: "widow",
        }),
      ],
    });
    expect(view.honors).toHaveLength(1);
    expect(view.summarySpans).toHaveLength(1);
    expect(view.totalCount).toBe(4);
  });

  it("keeps a Bullet Suggestion pinned while editing, then clears it on blur after text changes", () => {
    const scored = baseResume();
    const edited: ResumeContent = {
      ...scored,
      experience: [
        {
          ...scored.experience[0],
          bullets: [
            "Built checkout APIs in Node.js handling 20k requests/day.",
            scored.experience[0].bullets[1],
          ],
        },
      ],
    };
    const pass: SuggestionPass = {
      status: "ok",
      suggestions: [
        {
          target: { section: "experience", entry: 0, bullet: 0 },
          message: "Add a metric for checkout APIs.",
        },
      ],
    };

    const whileEditing = resolveActiveSuggestions(pass, scored, edited, {
      editingTarget: { section: "experience", entry: 0, bullet: 0 },
    });
    expect(whileEditing.bullets).toHaveLength(1);
    expect(whileEditing.totalCount).toBe(1);

    const afterBlur = resolveActiveSuggestions(pass, scored, edited, {
      editingTarget: null,
    });
    expect(afterBlur.bullets).toHaveLength(0);
    expect(afterBlur.totalCount).toBe(0);
  });

  it("persists dismissals while text is unchanged and resets them once the item is edited and re-analyzed", () => {
    const resume = baseResume();
    const pass: SuggestionPass = {
      status: "ok",
      suggestions: [
        {
          target: { section: "experience", entry: 0, bullet: 0 },
          message: "Add a metric for checkout APIs.",
        },
      ],
    };

    const initial = resolveActiveSuggestions(pass, resume, resume);
    const dismissKey = initial.bullets[0].suggestions[0].dismissKey;

    const dismissed = resolveActiveSuggestions(pass, resume, resume, {
      dismissedKeys: new Set([dismissKey]),
    });
    expect(dismissed.totalCount).toBe(0);

    const reanalyzedResume: ResumeContent = {
      ...resume,
      experience: [
        {
          ...resume.experience[0],
          bullets: ["Built checkout APIs in Node.js for partners.", resume.experience[0].bullets[1]],
        },
      ],
    };
    const afterReanalyze = resolveActiveSuggestions(pass, reanalyzedResume, reanalyzedResume, {
      dismissedKeys: new Set([dismissKey]),
    });
    expect(afterReanalyze.totalCount).toBe(1);
  });

  it("keeps Professional Summary Suggestions pinned while editing and clears on blur once edited", () => {
    const scored = baseResume();
    const edited: ResumeContent = {
      ...scored,
      summary: "Full-stack engineer with 4 years building web apps. Shipped payments APIs. Ready to deliver impact.",
    };
    const pass: SuggestionPass = {
      status: "ok",
      suggestions: [
        {
          target: { section: "summary", quote: "Passionate self-starter and results-driven team player." },
          message: "Cut filler buzzwords.",
        },
      ],
    };

    const whileEditing = resolveActiveSuggestions(pass, scored, edited, {
      editingTarget: { section: "summary" },
    });
    expect(whileEditing.summarySpans).toHaveLength(1);
    expect(whileEditing.summarySpans[0]).toMatchObject({
      start: 0,
      end: edited.summary.length,
    });

    const afterBlur = resolveActiveSuggestions(pass, scored, edited, { editingTarget: null });
    expect(afterBlur.summarySpans).toHaveLength(0);
  });
});
