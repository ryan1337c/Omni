import { isValidWorkHistoryDate, MIN_WORK_HISTORY_WEIGHT } from "./keywordMatch";
import type {
  EducationEntry,
  ExperienceEntry,
  HonorEntry,
  ProjectEntry,
  ResumeContent,
  ResumeHeader,
  SkillEntry,
} from "./schema";

export type MissingInfoKind = "missing-date" | "invalid-date" | "unfilled-blank";

export type MissingInfoIssue = {
  /** Stable key identifying the editable field on the resume paper. */
  fieldKey: string;
  kind: MissingInfoKind;
  title: string;
  message: string;
  /** True when this issue lowers the Match Score (e.g., a missing or unreadable Work History date). */
  affectsScore: boolean;
};

export type MissingInfoFieldTarget =
  | { section: "header"; field: keyof ResumeHeader }
  | { section: "summary" }
  | { section: "education"; index: number; field: Exclude<keyof EducationEntry, "bullets"> }
  | { section: "experience"; index: number; field: Exclude<keyof ExperienceEntry, "bullets"> }
  | { section: "projects"; index: number; field: Exclude<keyof ProjectEntry, "bullets"> }
  | { section: "education" | "experience" | "projects"; index: number; bulletIndex: number }
  | { section: "skills"; index: number; field: keyof SkillEntry }
  | { section: "honors"; index: number; field: keyof HonorEntry };

export function missingInfoFieldKey(target: MissingInfoFieldTarget): string {
  switch (target.section) {
    case "header":
      return `header:${target.field}`;
    case "summary":
      return "summary";
    case "skills":
    case "honors":
      return `${target.section}:${target.index}:${target.field}`;
    case "education":
    case "experience":
    case "projects":
      return "bulletIndex" in target
        ? `${target.section}:${target.index}:bullet:${target.bulletIndex}`
        : `${target.section}:${target.index}:${target.field}`;
  }
}

/** Matches bracketed blanks like `[University Name]` or `[X%]` while ignoring `[1]`, `[]`, and `arr[idx]`. */
const UNFILLED_BLANK_PATTERN = /(?<![A-Za-z0-9_])\[[^[\]]*[A-Za-z][^[\]]*\]/;

const FALLBACK_WEIGHT_PERCENT = `${Math.round(MIN_WORK_HISTORY_WEIGHT * 100)}%`;

export function hasUnfilledBlank(text: string): boolean {
  return UNFILLED_BLANK_PATTERN.test(text);
}

const HEADER_FIELDS: readonly (keyof ResumeHeader)[] = ["name", "phone", "email", "linkedin", "github"];
const EDUCATION_FIELDS: readonly Exclude<keyof EducationEntry, "bullets">[] = [
  "institution",
  "location",
  "degree",
  "dates",
];
const EXPERIENCE_FIELDS: readonly Exclude<keyof ExperienceEntry, "bullets">[] = [
  "title",
  "company",
  "location",
];
const PROJECT_FIELDS: readonly Exclude<keyof ProjectEntry, "bullets">[] = ["name", "technologies"];
const SKILL_FIELDS: readonly (keyof SkillEntry)[] = ["category", "items"];
const HONOR_FIELDS: readonly (keyof HonorEntry)[] = ["title", "issuer", "date", "description"];

function unfilledBlankIssue(fieldKey: string, affectsScore: boolean): MissingInfoIssue {
  return {
    fieldKey,
    kind: "unfilled-blank",
    title: "Unfilled blank",
    message: affectsScore
      ? `Replace this bracketed blank with a real date (e.g., "Jan 2024 – Present" or "Jan 2026"). Unreadable dates lower this entry's Match Score weight to ${FALLBACK_WEIGHT_PERCENT}. Re-analyze after fixing.`
      : "Replace this bracketed blank with your real details before downloading your PDF.",
    affectsScore,
  };
}

function checkWorkHistoryDate(fieldKey: string, dates: string): MissingInfoIssue | null {
  const trimmed = dates.trim();
  if (!trimmed) {
    return {
      fieldKey,
      kind: "missing-date",
      title: "Missing date",
      message: `Add a date (e.g., "Jan 2024 – Present" or "Jan 2026"). Missing dates lower this entry's Match Score weight to ${FALLBACK_WEIGHT_PERCENT}. Re-analyze after fixing.`,
      affectsScore: true,
    };
  }
  if (hasUnfilledBlank(trimmed)) {
    return unfilledBlankIssue(fieldKey, true);
  }
  if (!isValidWorkHistoryDate(trimmed)) {
    return {
      fieldKey,
      kind: "invalid-date",
      title: "Unreadable date",
      message: `Use a standard format like "Jan 2024 – Present", "2023 – 2025", or "Jan 2026". Unreadable dates lower this entry's Match Score weight to ${FALLBACK_WEIGHT_PERCENT}. Re-analyze after fixing.`,
      affectsScore: true,
    };
  }
  return null;
}

function pushBulletBlanks(
  issues: MissingInfoIssue[],
  section: "education" | "experience" | "projects",
  index: number,
  bullets: readonly string[],
) {
  bullets.forEach((bullet, bulletIndex) => {
    if (hasUnfilledBlank(bullet)) {
      issues.push(unfilledBlankIssue(missingInfoFieldKey({ section, index, bulletIndex }), false));
    }
  });
}

export function findMissingInfo(resume: ResumeContent): MissingInfoIssue[] {
  const issues: MissingInfoIssue[] = [];

  for (const field of HEADER_FIELDS) {
    if (hasUnfilledBlank(resume.header[field])) {
      issues.push(unfilledBlankIssue(missingInfoFieldKey({ section: "header", field }), false));
    }
  }

  if (hasUnfilledBlank(resume.summary)) {
    issues.push(unfilledBlankIssue(missingInfoFieldKey({ section: "summary" }), false));
  }

  resume.education.forEach((entry, index) => {
    for (const field of EDUCATION_FIELDS) {
      if (hasUnfilledBlank(entry[field])) {
        issues.push(unfilledBlankIssue(missingInfoFieldKey({ section: "education", index, field }), false));
      }
    }
    pushBulletBlanks(issues, "education", index, entry.bullets);
  });

  resume.experience.forEach((entry, index) => {
    for (const field of EXPERIENCE_FIELDS) {
      if (hasUnfilledBlank(entry[field])) {
        issues.push(unfilledBlankIssue(missingInfoFieldKey({ section: "experience", index, field }), false));
      }
    }
    const dateIssue = checkWorkHistoryDate(
      missingInfoFieldKey({ section: "experience", index, field: "dates" }),
      entry.dates,
    );
    if (dateIssue) issues.push(dateIssue);
    pushBulletBlanks(issues, "experience", index, entry.bullets);
  });

  resume.projects.forEach((entry, index) => {
    for (const field of PROJECT_FIELDS) {
      if (hasUnfilledBlank(entry[field])) {
        issues.push(unfilledBlankIssue(missingInfoFieldKey({ section: "projects", index, field }), false));
      }
    }
    const dateIssue = checkWorkHistoryDate(
      missingInfoFieldKey({ section: "projects", index, field: "dates" }),
      entry.dates,
    );
    if (dateIssue) issues.push(dateIssue);
    pushBulletBlanks(issues, "projects", index, entry.bullets);
  });

  resume.skills.forEach((entry, index) => {
    for (const field of SKILL_FIELDS) {
      if (hasUnfilledBlank(entry[field])) {
        issues.push(unfilledBlankIssue(missingInfoFieldKey({ section: "skills", index, field }), false));
      }
    }
  });

  resume.honors.forEach((entry, index) => {
    for (const field of HONOR_FIELDS) {
      if (hasUnfilledBlank(entry[field])) {
        issues.push(unfilledBlankIssue(missingInfoFieldKey({ section: "honors", index, field }), false));
      }
    }
  });

  return issues;
}
