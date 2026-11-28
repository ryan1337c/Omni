import { AuthServices } from "@/lib/authServices";
import { parseKeywordScoring, parseSuggestionPass } from "@/lib/resume/parseResumeJson";
import type {
  JdKeyword,
  ReanalyzeResult,
  ResumeContent,
  SuggestionPass,
} from "@/lib/resume/schema";

import type { ResumeRequestInput } from "./types";

const authServices = new AuthServices();

export async function generateResumeRequest({
  file,
  jobTitle,
  jobDescription,
}: ResumeRequestInput) {
  const formData = new FormData();
  formData.append("resumeFile", file);
  formData.append("jobDescription", jobDescription);
  formData.append("jobTitle", jobTitle);

  const session = await authServices.getSession();
  const result = await fetch("/api/generateResume", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${session.access_token}`,
    },
    body: formData,
  });

  const data = await result.json();
  return { result, data };
}

export type ReanalyzeOptions = {
  previousResume?: ResumeContent;
  previousSuggestions?: SuggestionPass;
};

/**
 * What `useKeywordScoring` depends on. The hook never talks to Jev or Claude itself (DIP):
 * any function with this shape — the real request, or a stand-in — can supply a pass.
 */
export type ScoreResume = (
  resume: ResumeContent,
  keywords: JdKeyword[],
  options?: ReanalyzeOptions,
) => Promise<ReanalyzeResult>;

function readErrorMessage(data: unknown): string | null {
  if (data === null || typeof data !== "object" || !("error" in data)) return null;
  const error = (data as { error?: unknown }).error;
  return typeof error === "string" && error ? error : null;
}

/**
 * Re-score an edited resume against the keywords from tailoring and refresh Suggestions
 * for modified or added items. Charges no credits.
 */
export async function scoreResumeRequest(
  resume: ResumeContent,
  keywords: JdKeyword[],
  options: ReanalyzeOptions = {},
): Promise<ReanalyzeResult> {
  const session = await authServices.getSession();
  const result = await fetch("/api/scoreResume", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${session.access_token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      resume,
      keywords,
      previousResume: options.previousResume,
      previousSuggestions: options.previousSuggestions,
    }),
  });

  const data: unknown = await result.json().catch(() => null);
  if (!result.ok) {
    throw new Error(readErrorMessage(data) ?? "Something went wrong");
  }

  if (data === null || typeof data !== "object" || Array.isArray(data)) {
    throw new Error("Something went wrong");
  }
  const record = data as { scoring?: unknown; suggestions?: unknown };

  try {
    const scoring = parseKeywordScoring(record.scoring, keywords);
    let suggestions: SuggestionPass;
    try {
      suggestions = parseSuggestionPass(record.suggestions, resume);
    } catch {
      suggestions = { status: "unavailable", suggestions: [] };
    }
    return { scoring, suggestions };
  } catch {
    throw new Error("Something went wrong");
  }
}

/**
 * Compile the edited resume to a PDF. Returns the raw response: a PDF body on success,
 * or a JSON `{ error }` body otherwise. Charges no credits.
 */
export async function renderResumeRequest(resume: ResumeContent) {
  const session = await authServices.getSession();
  return fetch("/api/renderResume", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${session.access_token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ resume }),
  });
}
