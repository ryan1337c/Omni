import type { NextApiRequest, NextApiResponse } from "next";
import { requireUser } from "@/lib/requireUser";
import {
    generateSuggestions,
    InvalidResumeJsonError,
    parseKeywords,
    parseResumeContent,
    parseSuggestionPass,
    scoreKeywords,
    type JdKeyword,
    type PreviousSuggestions,
    type ReanalyzeResult,
    type ResumeContent,
} from "@/lib/resume";

type ErrorBody = {
    error?: string;
};

export const config = {
    api: {
        bodyParser: {
            sizeLimit: "256kb",
        },
    },
    // Jev times out at 15s and Suggestion critique runs in parallel; stay above both.
    maxDuration: 30,
};

type ScoreResumeRequest = {
    resume: ResumeContent;
    keywords: JdKeyword[];
    previous?: PreviousSuggestions;
};

function parsePreviousSuggestions(
    previousResume: unknown,
    previousSuggestions: unknown,
): PreviousSuggestions | undefined {
    if (!previousResume || !previousSuggestions) return undefined;
    try {
        const resume = parseResumeContent(previousResume);
        const pass = parseSuggestionPass(previousSuggestions, resume);
        return pass.status === "ok" ? { resume, pass } : undefined;
    } catch {
        return undefined;
    }
}

function parseScoreResumeRequest(body: unknown): ScoreResumeRequest {
    const record =
        body !== null && typeof body === "object" && !Array.isArray(body)
            ? (body as {
                  resume?: unknown;
                  keywords?: unknown;
                  previousResume?: unknown;
                  previousSuggestions?: unknown;
              })
            : {};

    return {
        resume: parseResumeContent(record.resume),
        keywords: parseKeywords(record.keywords),
        previous: parsePreviousSuggestions(record.previousResume, record.previousSuggestions),
    };
}

/**
 * Re-score an edited resume and refresh Suggestions for any modified or added items.
 * No credits: initial tailoring already paid, and unchanged items stay cached.
 */
export default async function handler(
    req: NextApiRequest,
    res: NextApiResponse<ErrorBody | ReanalyzeResult>,
) {
    if (req.method !== "POST") {
        return res.status(405).json({ error: "Method not allowed" });
    }

    const auth = await requireUser(req);
    if (!auth.ok) {
        return res.status(auth.status).json({ error: auth.error });
    }

    try {
        const { resume, keywords, previous } = parseScoreResumeRequest(req.body);
        const [scoring, suggestions] = await Promise.all([
            scoreKeywords(keywords, resume),
            generateSuggestions(resume, { previous }),
        ]);
        return res.status(200).json({ scoring, suggestions });
    } catch (error: unknown) {
        if (error instanceof InvalidResumeJsonError) {
            return res.status(400).json({ error: error.message });
        }

        console.error("Score resume error:", error);
        return res.status(500).json({ error: "An internal server error occurred." });
    }
}
