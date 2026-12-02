/**
 * Shared Resume Rules contract consumed by tailoring, Suggestion critique, and
 * DOM widow-line detection so every check enforces the same standards.
 */

/** Off so tailoring does not make a second model call for Suggestions. */
export const SUGGESTIONS_ENABLED = false;

export const MAX_SUGGESTIONS_PER_ITEM = 2;
export const MAX_SUGGESTION_MESSAGE_LENGTH = 300;
/** A hanging final line narrower than 1/4 of the Bullet width is a widow. */
export const WIDOW_LINE_MAX_RATIO = 0.25;

export const WIDOW_SUGGESTION_MESSAGE =
  "This bullet wraps onto a short hanging line (a widow). Trim a few words so it fits cleanly on one line.";

export const BULLET_CORE_RULES = [
  "Format every experience and project bullet as: Action verb + what you did + method or tools + result or purpose.",
  "Lead each experience and project bullet with a strong, accurate action verb that reflects the candidate's true level of ownership (whether they led, contributed, or assisted). Never inflate ownership.",
  "Include concrete specifics (such as who was served, what was handled, and at what scale).",
  "Cut unsupported filler claims such as \"results-driven\", \"excellent\", or \"team player\" unless the bullet proves them.",
  "Give each experience and project bullet one primary accomplishment and avoid repeating the same accomplishment across bullets.",
] as const;

export const BULLET_METRICS_RULE =
  "Back accomplishments with concrete numbers or metrics when available; otherwise give a clear qualitative result or purpose.";

export const BULLET_WRITING_RULES = [...BULLET_CORE_RULES, BULLET_METRICS_RULE] as const;

export const SUMMARY_WRITING_RULE =
  "Write the summary as one paragraph of 2 to 4 sentences following Who, What, Value: who the candidate is (role, experience, specialty), what they have done that matters for this job, and the value they would bring to this employer. Cut empty buzzwords.";

export const HONOR_CONTEXT_RULE =
  "For each honor, set `description` to one short clause explaining why it was won or the scale of the competition.";

export const WIDOW_LINE_RULE =
  "Prefer each experience and project bullet to be one line (roughly 100 characters). Use a second line only if one line cannot cover the work adequately. However, if the resulting second line is only a single word or a short hanging phrase that covers less than 1/4 of the line length (a widow), shorten the bullet so it fits on one line.";
