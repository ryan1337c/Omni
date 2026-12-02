import type Anthropic from "@anthropic-ai/sdk";
import { describe, expect, it, vi } from "vitest";

import { generateSuggestions } from "./generateSuggestions";
import { parseResumeContent } from "./parseResumeJson";
import { SUGGESTIONS_ENABLED } from "./resumeRules";
import type { ResumeContent, SuggestionPass } from "./schema";

function sampleResume(): ResumeContent {
  return parseResumeContent({
    header: { name: "Jake Ryan", phone: "", email: "", linkedin: "", github: "" },
    summary:
      "Software engineer with 3 years of backend experience. Passionate team player who loves coding.",
    experience: [
      {
        title: "Software Engineer",
        company: "Acme",
        location: "Austin, TX",
        dates: "Jan 2023 -- Present",
        bullets: [
          "Built checkout APIs in Node.js for internal teams.",
          "Migrated billing database to PostgreSQL, cutting query latency by 40% across 50k users.",
        ],
      },
    ],
    projects: [
      {
        name: "CacheKit",
        technologies: "Redis, TypeScript",
        dates: "2024",
        bullets: ["Built a Redis caching helper."],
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
}

function fakeAnthropicClient(
  payload: unknown,
  overrides: { stop_reason?: string; throwError?: Error } = {},
) {
  const create = vi.fn(async () => {
    if (overrides.throwError) throw overrides.throwError;
    return {
      stop_reason: overrides.stop_reason ?? "end_turn",
      content: [{ type: "text", text: JSON.stringify(payload) }],
    };
  });
  return {
    client: { messages: { create } } as unknown as Anthropic,
    create,
  };
}

describe.skipIf(!SUGGESTIONS_ENABLED)("generateSuggestions", () => {
  it("parses structured Suggestions across Experience, Projects, Summary, and Honors", async () => {
    const resume = sampleResume();
    const { client, create } = fakeAnthropicClient({
      suggestions: [
        {
          section: "experience",
          entry: 0,
          bullet: 0,
          quote: "",
          message: "Add a concrete metric or scale (such as requests handled or latency saved).",
        },
        {
          section: "summary",
          entry: 0,
          bullet: 0,
          quote: "Passionate team player who loves coding.",
          message: "Cut filler buzzwords and state the value you bring to this employer.",
        },
        {
          section: "honors",
          entry: 0,
          bullet: 0,
          quote: "",
          message: "Add one short clause describing why you won or the scale of HackTX.",
        },
      ],
    });

    const pass = await generateSuggestions(resume, { client });

    expect(create).toHaveBeenCalledTimes(1);
    expect(pass).toEqual({
      status: "ok",
      suggestions: [
        {
          target: { section: "experience", entry: 0, bullet: 0 },
          message: "Add a concrete metric or scale (such as requests handled or latency saved).",
        },
        {
          target: { section: "summary", quote: "Passionate team player who loves coding." },
          message: "Cut filler buzzwords and state the value you bring to this employer.",
        },
        {
          target: { section: "honors", entry: 0 },
          message: "Add one short clause describing why you won or the scale of HackTX.",
        },
      ],
    });
  });

  it("preserves Suggestions on unchanged items across Re-analyze and only evaluates edited items", async () => {
    const previousResume = sampleResume();
    const previousPass: SuggestionPass = {
      status: "ok",
      suggestions: [
        {
          target: { section: "experience", entry: 0, bullet: 0 },
          message: "Existing bullet suggestion that should stay unchanged.",
        },
        {
          target: { section: "honors", entry: 0 },
          message: "Existing honor suggestion that should stay unchanged.",
        },
        {
          target: { section: "summary", quote: "Passionate team player who loves coding." },
          message: "Old summary suggestion.",
        },
      ],
    };

    const editedResume: ResumeContent = {
      ...previousResume,
      summary: "Software engineer with 3 years of backend experience.",
    };

    // Even if the model tries to emit a Suggestion for an untouched Bullet, it must be ignored
    // so untouched items stay strictly deterministic.
    const { client, create } = fakeAnthropicClient({
      suggestions: [
        {
          section: "experience",
          entry: 0,
          bullet: 0,
          quote: "",
          message: "Drifted suggestion that must not overwrite cached item.",
        },
        {
          section: "summary",
          entry: 0,
          bullet: 0,
          quote: "",
          message: "Expand to 2-4 sentences covering Who, What, and Value.",
        },
      ],
    });

    const pass = await generateSuggestions(editedResume, {
      client,
      previous: { resume: previousResume, pass: previousPass },
    });

    expect(create).toHaveBeenCalledTimes(1);
    expect(pass).toEqual({
      status: "ok",
      suggestions: [
        {
          target: { section: "experience", entry: 0, bullet: 0 },
          message: "Existing bullet suggestion that should stay unchanged.",
        },
        {
          target: { section: "honors", entry: 0 },
          message: "Existing honor suggestion that should stay unchanged.",
        },
        {
          target: { section: "summary", quote: "" },
          message: "Expand to 2-4 sentences covering Who, What, and Value.",
        },
      ],
    });
  });

  it("skips the model call completely when Re-analyze sees no changed items", async () => {
    const resume = sampleResume();
    const previousPass: SuggestionPass = {
      status: "ok",
      suggestions: [
        {
          target: { section: "honors", entry: 0 },
          message: "Add competition context.",
        },
      ],
    };
    const { client, create } = fakeAnthropicClient({ suggestions: [] });

    const pass = await generateSuggestions(resume, {
      client,
      previous: { resume, pass: previousPass },
    });

    expect(create).not.toHaveBeenCalled();
    expect(pass).toEqual(previousPass);
  });

  it("re-indexes cached Bullet Suggestions when Bullets are reordered within an Entry", async () => {
    const previousResume = sampleResume();
    const previousPass: SuggestionPass = {
      status: "ok",
      suggestions: [
        {
          target: { section: "experience", entry: 0, bullet: 0 },
          message: "Add a concrete metric.",
        },
      ],
    };
    const reorderedResume: ResumeContent = {
      ...previousResume,
      experience: [
        {
          ...previousResume.experience[0],
          bullets: [previousResume.experience[0].bullets[1], previousResume.experience[0].bullets[0]],
        },
      ],
    };
    const { client, create } = fakeAnthropicClient({ suggestions: [] });

    const pass = await generateSuggestions(reorderedResume, {
      client,
      previous: { resume: previousResume, pass: previousPass },
    });

    expect(create).not.toHaveBeenCalled();
    expect(pass.suggestions).toEqual([
      {
        target: { section: "experience", entry: 0, bullet: 1 },
        message: "Add a concrete metric.",
      },
    ]);
  });

  it("degrades gracefully to unavailable on API errors or truncated output", async () => {
    const resume = sampleResume();
    const failing = fakeAnthropicClient(null, { throwError: new Error("API down") });
    const truncated = fakeAnthropicClient({ suggestions: [] }, { stop_reason: "max_tokens" });

    expect(await generateSuggestions(resume, { client: failing.client })).toEqual({
      status: "unavailable",
      suggestions: [],
    });
    expect(await generateSuggestions(resume, { client: truncated.client })).toEqual({
      status: "unavailable",
      suggestions: [],
    });
  });

  it("aborts and degrades to unavailable when the critique request exceeds timeoutMs", async () => {
    const resume = sampleResume();
    const create = vi.fn(
      (_params: unknown, opts?: { signal?: AbortSignal }) =>
        new Promise((_resolve, reject) => {
          opts?.signal?.addEventListener("abort", () => reject(new Error("aborted")));
        }),
    );
    const client = { messages: { create } } as unknown as Anthropic;

    const pass = await generateSuggestions(resume, { client, timeoutMs: 10 });

    expect(pass).toEqual({ status: "unavailable", suggestions: [] });
  });
});
