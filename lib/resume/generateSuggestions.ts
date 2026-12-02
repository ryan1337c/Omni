import Anthropic from "@anthropic-ai/sdk";

import { scoredEntryOf } from "./entryFields";
import { TAILORED_RESUME_MODEL } from "./generateTailoredResume";
import { parseSuggestionPass } from "./parseResumeJson";
import {
  BULLET_WRITING_RULES,
  HONOR_CONTEXT_RULE,
  MAX_SUGGESTIONS_PER_ITEM,
  SUGGESTIONS_ENABLED,
  SUMMARY_WRITING_RULE,
} from "./resumeRules";
import {
  SUGGESTION_SECTIONS,
  WORK_HISTORY_SECTIONS,
  type BulletRef,
  type ResumeContent,
  type ResumeSuggestion,
  type SuggestionPass,
  type SuggestionTarget,
} from "./schema";
import { honorSnapshot } from "./suggestions";

export const SUGGESTIONS_MODEL = TAILORED_RESUME_MODEL;
export const SUGGESTIONS_MAX_TOKENS = 4096;
export const SUGGESTIONS_EFFORT = "low" as const;
/** Aligned with JEV_TIMEOUT_MS so a slow critique call never blocks delivery of a Tailored Resume. */
export const SUGGESTIONS_TIMEOUT_MS = 15_000;

export type PreviousSuggestions = {
  resume: ResumeContent;
  pass: SuggestionPass;
};

export type GenerateSuggestionsOptions = {
  client?: Anthropic;
  apiKey?: string;
  previous?: PreviousSuggestions;
  timeoutMs?: number;
};

const SUGGESTIONS_JSON_SCHEMA = {
  type: "object",
  properties: {
    suggestions: {
      type: "array",
      items: {
        type: "object",
        properties: {
          section: { type: "string", enum: [...SUGGESTION_SECTIONS] },
          entry: { type: "integer" },
          bullet: { type: "integer" },
          quote: { type: "string" },
          message: { type: "string" },
        },
        required: ["section", "entry", "bullet", "quote", "message"],
        additionalProperties: false,
      },
    },
  },
  required: ["suggestions"],
  additionalProperties: false,
} as const;

type CritiquePlan = {
  cached: ResumeSuggestion[];
  bulletsToCritique: BulletRef[];
  honorsToCritique: number[];
  critiqueSummary: boolean;
};

function bulletKey(ref: BulletRef): string {
  return `${ref.section}:${ref.entry}:${ref.bullet}`;
}

function partitionCritiqueTargets(
  resume: ResumeContent,
  previous?: PreviousSuggestions,
): CritiquePlan {
  const cached: ResumeSuggestion[] = [];
  const bulletsToCritique: BulletRef[] = [];
  const honorsToCritique: number[] = [];
  const prev = previous && previous.pass.status === "ok" ? previous : null;
  const prevSuggestions = prev ? prev.pass.suggestions : [];

  for (const section of WORK_HISTORY_SECTIONS) {
    resume[section].forEach((entry, entryIndex) => {
      const prevEntry = prev
        ? scoredEntryOf({ section, entry: entryIndex }, prev.resume, resume)
        : null;
      const prevBullets = prev && prevEntry ? prev.resume[section][prevEntry.entry].bullets : null;

      entry.bullets.forEach((bulletText, bulletIndex) => {
        if (!bulletText.trim()) return;
        const prevBulletIndex = prevBullets ? prevBullets.indexOf(bulletText) : -1;
        if (prevEntry && prevBulletIndex !== -1) {
          for (const item of prevSuggestions) {
            if (
              item.target.section === section &&
              item.target.entry === prevEntry.entry &&
              item.target.bullet === prevBulletIndex
            ) {
              cached.push({
                target: { section, entry: entryIndex, bullet: bulletIndex },
                message: item.message,
              });
            }
          }
          return;
        }
        bulletsToCritique.push({ section, entry: entryIndex, bullet: bulletIndex });
      });
    });
  }

  const prevHonorSnapshots = prev ? prev.resume.honors.map(honorSnapshot) : [];
  resume.honors.forEach((honor, entryIndex) => {
    const snap = honorSnapshot(honor);
    const prevIndex = prevHonorSnapshots.indexOf(snap);
    if (prevIndex !== -1) {
      for (const item of prevSuggestions) {
        if (item.target.section === "honors" && item.target.entry === prevIndex) {
          cached.push({ target: { section: "honors", entry: entryIndex }, message: item.message });
        }
      }
      return;
    }
    honorsToCritique.push(entryIndex);
  });

  let critiqueSummary = false;
  if (resume.summary.trim()) {
    if (prev && resume.summary === prev.resume.summary) {
      for (const item of prevSuggestions) {
        if (item.target.section === "summary") {
          cached.push(item);
        }
      }
    } else {
      critiqueSummary = true;
    }
  }

  return { cached, bulletsToCritique, honorsToCritique, critiqueSummary };
}

export function buildSuggestionsSystemPrompt(): string {
  return [
    "You are an expert resume editor reviewing a Tailored Resume against our Resume Rules.",
    "Return concise, specific, actionable coaching Suggestions as JSON matching the provided schema.",
    "",
    "## Resume Rules to check",
    "### Experience and Projects Bullets",
    ...BULLET_WRITING_RULES.map((rule) => `- ${rule}`),
    "- Highlight missing concrete specifics or metrics that only the candidate can supply (numbers, scale, latency, users served, revenue, or team size) when a bullet only gives a general outcome.",
    "",
    "### Professional Summary",
    `- ${SUMMARY_WRITING_RULE}`,
    "",
    "### Honors (Licenses, Certifications, and Awards)",
    `- ${HONOR_CONTEXT_RULE}`,
    "- If an honor's description is empty or vague, suggest adding one short clause explaining why it was won or the competition scale.",
    "",
    "## Output rules",
    `- Emit at most ${MAX_SUGGESTIONS_PER_ITEM} Suggestions per Bullet, per Honor, and for the Professional Summary as a whole.`,
    "- Only emit Suggestions for items that have a meaningful, actionable improvement. Omit items that already follow the rules well.",
    "- Critique ONLY the items marked for review in the user payload. Sibling bullets shown as context must not receive Suggestions.",
    "- Do NOT flag line length or widow lines (handled separately by layout measurement).",
    "- Do NOT list missing job-description keywords (handled separately by keyword scoring).",
    "- Keep each message to 1–2 short, concrete sentences tailored directly to that item's text. Plain text only (no Markdown).",
    "- For Experience and Projects Bullets: set `entry` and `bullet` to the exact zero-based indexes from the prompt, and `quote` to \"\".",
    "- For Honors: set `entry` to the exact zero-based index from the prompt, `bullet` to 0, and `quote` to \"\".",
    "- For Professional Summary: set `entry` to 0 and `bullet` to 0. When critiquing existing wording, set `quote` to the exact verbatim sentence (or consecutive sentences) from the summary that needs work. Use `quote: \"\"` ONLY when a required element is missing from the paragraph as a whole (such as missing Value or outside 2–4 sentences). Keep multiple Summary quotes non-overlapping.",
  ].join("\n");
}

function buildCritiqueUserPayload(resume: ResumeContent, plan: CritiquePlan): string {
  const payload: Record<string, unknown> = {};

  if (plan.critiqueSummary) {
    payload.summary = resume.summary;
  }

  for (const section of WORK_HISTORY_SECTIONS) {
    const byEntry = new Map<number, number[]>();
    for (const ref of plan.bulletsToCritique) {
      if (ref.section !== section) continue;
      byEntry.set(ref.entry, [...(byEntry.get(ref.entry) ?? []), ref.bullet]);
    }
    if (byEntry.size === 0) continue;

    payload[section] = Array.from(byEntry.entries()).map(([entryIndex, reviewBullets]) => {
      const entry = resume[section][entryIndex];
      const reviewSet = new Set(reviewBullets);
      return {
        entry: entryIndex,
        header:
          section === "experience"
            ? `${(entry as ResumeContent["experience"][number]).title} — ${(entry as ResumeContent["experience"][number]).company}`
            : (entry as ResumeContent["projects"][number]).name,
        bulletsToReview: reviewBullets.map((bullet) => ({
          bullet,
          text: entry.bullets[bullet],
        })),
        siblingContextOnly: entry.bullets
          .map((text, bullet) => ({ bullet, text }))
          .filter(({ bullet, text }) => !reviewSet.has(bullet) && text.trim().length > 0),
      };
    });
  }

  if (plan.honorsToCritique.length > 0) {
    payload.honors = plan.honorsToCritique.map((entryIndex) => ({
      entry: entryIndex,
      ...resume.honors[entryIndex],
    }));
  }

  return JSON.stringify(payload, null, 2);
}

type RawSuggestionItem = {
  section?: unknown;
  entry?: unknown;
  bullet?: unknown;
  quote?: unknown;
  message?: unknown;
};

function toTarget(item: RawSuggestionItem): SuggestionTarget | null {
  if (item.section === "summary") {
    return { section: "summary", quote: typeof item.quote === "string" ? item.quote : "" };
  }
  if (item.section === "honors" && typeof item.entry === "number") {
    return { section: "honors", entry: item.entry };
  }
  if (
    (item.section === "experience" || item.section === "projects") &&
    typeof item.entry === "number" &&
    typeof item.bullet === "number"
  ) {
    return { section: item.section, entry: item.entry, bullet: item.bullet };
  }
  return null;
}

function isRequestedTarget(target: SuggestionTarget, plan: CritiquePlan): boolean {
  if (target.section === "summary") return plan.critiqueSummary;
  if (target.section === "honors") return plan.honorsToCritique.includes(target.entry);
  const key = bulletKey(target);
  return plan.bulletsToCritique.some((ref) => bulletKey(ref) === key);
}

function extractTextContent(message: Anthropic.Message): string {
  const parts: string[] = [];
  for (const block of message.content) {
    if (block.type === "text") {
      parts.push(block.text);
    }
  }
  return parts.join("").trim();
}

/**
 * Critique a Tailored Resume against the Resume Rules.
 * When `options.previous` is supplied from an earlier pass, unchanged items keep their
 * prior Suggestions deterministically and only edited or added items are sent to Claude.
 * Never throws: degrades to `{ status: "unavailable", suggestions: [] }` on any failure.
 */
export async function generateSuggestions(
  resume: ResumeContent,
  options: GenerateSuggestionsOptions = {},
): Promise<SuggestionPass> {
  if (!SUGGESTIONS_ENABLED) {
    return { status: "ok", suggestions: [] };
  }

  const plan = partitionCritiqueTargets(resume, options.previous);
  const nothingToEvaluate =
    plan.bulletsToCritique.length === 0 &&
    plan.honorsToCritique.length === 0 &&
    !plan.critiqueSummary;

  if (nothingToEvaluate) {
    return parseSuggestionPass({ status: "ok", suggestions: plan.cached }, resume);
  }

  const timeoutMs = options.timeoutMs ?? SUGGESTIONS_TIMEOUT_MS;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const client =
      options.client ??
      (() => {
        const apiKey = options.apiKey ?? process.env.ANTHROPIC_API_KEY;
        if (!apiKey) throw new Error("ANTHROPIC_API_KEY is not set");
        return new Anthropic({ apiKey, maxRetries: 0, timeout: timeoutMs });
      })();

    const message = await client.messages.create(
      {
        model: SUGGESTIONS_MODEL,
        max_tokens: SUGGESTIONS_MAX_TOKENS,
        output_config: {
          effort: SUGGESTIONS_EFFORT,
          format: { type: "json_schema", schema: SUGGESTIONS_JSON_SCHEMA },
        },
        system: buildSuggestionsSystemPrompt(),
        messages: [
          {
            role: "user",
            content: buildCritiqueUserPayload(resume, plan),
          },
        ],
      },
      { signal: controller.signal, timeout: timeoutMs, maxRetries: 0 },
    );

    if (message.stop_reason === "max_tokens" || message.stop_reason === "refusal") {
      return { status: "unavailable", suggestions: [] };
    }

    const text = extractTextContent(message);
    if (!text) {
      return { status: "unavailable", suggestions: [] };
    }

    const parsed = JSON.parse(text) as { suggestions?: unknown };
    if (!Array.isArray(parsed.suggestions)) {
      return { status: "unavailable", suggestions: [] };
    }

    const fresh: ResumeSuggestion[] = [];
    for (const raw of parsed.suggestions as RawSuggestionItem[]) {
      if (!raw || typeof raw !== "object") continue;
      const target = toTarget(raw);
      if (!target || !isRequestedTarget(target, plan)) continue;
      if (typeof raw.message !== "string") continue;
      fresh.push({ target, message: raw.message });
    }

    return parseSuggestionPass(
      { status: "ok", suggestions: [...plan.cached, ...fresh] },
      resume,
    );
  } catch (error) {
    console.error("Suggestion critique failed:", error);
    return { status: "unavailable", suggestions: [] };
  } finally {
    clearTimeout(timeout);
  }
}
