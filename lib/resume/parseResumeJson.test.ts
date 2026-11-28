import { describe, expect, it } from "vitest";

import {
  InvalidResumeJsonError,
  parseKeywords,
  parseResumeContent,
  parseSuggestionPass,
} from "./parseResumeJson";

const header = { name: "Jake Ryan", phone: "", email: "", linkedin: "", github: "" };

describe("parseResumeContent", () => {
  it("uses the default section order when the payload has none", () => {
    const resume = parseResumeContent({ header });

    expect(resume.sectionOrder).toEqual([
      "summary",
      "education",
      "experience",
      "projects",
      "skills",
      "honors",
    ]);
  });

  it("keeps a saved order, dropping unknown and repeated ids and appending missing ones", () => {
    const resume = parseResumeContent({
      header,
      sectionOrder: ["honors", "awards", "skills", "honors", 7],
    });

    expect(resume.sectionOrder).toEqual([
      "honors",
      "skills",
      "summary",
      "education",
      "experience",
      "projects",
    ]);
  });

  it("treats a missing summary and honors as empty", () => {
    const resume = parseResumeContent({ header });

    expect(resume.summary).toBe("");
    expect(resume.honors).toEqual([]);
  });

  it("fills missing honor fields with empty strings", () => {
    const resume = parseResumeContent({
      header,
      honors: [{ title: "Dean's List", issuer: "Southwestern University" }],
    });

    expect(resume.honors).toEqual([
      { title: "Dean's List", issuer: "Southwestern University", date: "", description: "" },
    ]);
  });
});

describe("parseKeywords", () => {
  const hard = (term: string, rest: Record<string, unknown> = {}) => ({
    term,
    aliases: [],
    category: "hard",
    importance: "required",
    ...rest,
  });

  it("treats a keyword saved before Alternatives and Clauses as standalone with no Clause", () => {
    expect(parseKeywords([hard("Python")])).toEqual([
      { term: "Python", aliases: [], category: "hard", importance: "required", alternatives: "", clause: "" },
    ]);
  });

  it("keeps an Other Keyword's Clause and clears one on a Hard Skill", () => {
    const [years, python] = parseKeywords([
      {
        term: "3+ years professional experience",
        aliases: [],
        category: "other",
        importance: "required",
        clause: "+3 years of professional software development experience, including internships or co-op placements.",
      },
      hard("Python", { clause: "Experience with Python and Go." }),
    ]);

    expect(years.clause).toBe(
      "+3 years of professional software development experience, including internships or co-op placements.",
    );
    expect(python.clause).toBe("");
  });

  it("gives every option in a set of Alternatives the most important option's Importance", () => {
    const keywords = parseKeywords([
      hard("Expo", { alternatives: "mobile", importance: "preferred" }),
      hard("React Native", { alternatives: "mobile" }),
    ]);

    expect(keywords.map(({ alternatives, importance }) => [alternatives, importance])).toEqual([
      ["mobile", "required"],
      ["mobile", "required"],
    ]);
  });

  it("treats a one-option set, and Alternatives on an Other Keyword, as standalone", () => {
    const keywords = parseKeywords([
      hard("Expo", { alternatives: "mobile" }),
      { term: "BS in Computer Science", aliases: [], category: "other", importance: "required", alternatives: "degree" },
      { term: "MS in Computer Science", aliases: [], category: "other", importance: "required", alternatives: "degree" },
    ]);

    expect(keywords.map(({ alternatives }) => alternatives)).toEqual(["", "", ""]);
  });
});

describe("parseSuggestionPass", () => {
  const sampleResume = parseResumeContent({
    header,
    summary: "Backend engineer with 3 years of Node.js experience. Results-driven team player.",
    experience: [
      {
        title: "Software Engineer",
        company: "Acme",
        location: "Austin, TX",
        dates: "Jan 2023 -- Present",
        bullets: ["Built checkout APIs in Node.js."],
      },
    ],
    projects: [
      {
        name: "CacheKit",
        technologies: "Redis, TypeScript",
        dates: "2024",
        bullets: ["Created a caching helper library."],
      },
    ],
    honors: [
      {
        title: "Best Hack",
        issuer: "HackTX",
        date: "2023",
        description: "",
      },
    ],
  });

  it("parses valid Bullet, Professional Summary, and Honor Suggestions", () => {
    const pass = parseSuggestionPass(
      {
        status: "ok",
        suggestions: [
          {
            target: { section: "experience", entry: 0, bullet: 0 },
            message: "Add a concrete metric such as throughput or latency reduction.",
          },
          {
            target: { section: "projects", entry: 0, bullet: 0 },
            message: "Explain the result or purpose of the caching helper.",
          },
          {
            target: { section: "summary", quote: "Results-driven team player." },
            message: "Replace filler buzzwords with concrete value you bring to the role.",
          },
          {
            target: { section: "honors", entry: 0 },
            message: "Add one short clause describing why you won or the competition scale.",
          },
        ],
      },
      sampleResume,
    );

    expect(pass).toEqual({
      status: "ok",
      suggestions: [
        {
          target: { section: "experience", entry: 0, bullet: 0 },
          message: "Add a concrete metric such as throughput or latency reduction.",
        },
        {
          target: { section: "projects", entry: 0, bullet: 0 },
          message: "Explain the result or purpose of the caching helper.",
        },
        {
          target: { section: "summary", quote: "Results-driven team player." },
          message: "Replace filler buzzwords with concrete value you bring to the role.",
        },
        {
          target: { section: "honors", entry: 0 },
          message: "Add one short clause describing why you won or the competition scale.",
        },
      ],
    });
  });

  it("drops out-of-bounds targets, invalid sections, empty messages, and caps Suggestions at 2 per item", () => {
    const pass = parseSuggestionPass(
      {
        status: "ok",
        suggestions: [
          { target: { section: "education", entry: 0, bullet: 0 }, message: "Should be ignored." },
          { target: { section: "experience", entry: 9, bullet: 0 }, message: "Out of bounds entry." },
          { target: { section: "experience", entry: 0, bullet: 4 }, message: "Out of bounds bullet." },
          { target: { section: "honors", entry: 3 }, message: "Out of bounds honor." },
          { target: { section: "experience", entry: 0, bullet: 0 }, message: "   " },
          { target: { section: "experience", entry: 0, bullet: 0 }, message: "First suggestion." },
          { target: { section: "experience", entry: 0, bullet: 0 }, message: "Second suggestion." },
          { target: { section: "experience", entry: 0, bullet: 0 }, message: "Third suggestion exceeds cap." },
        ],
      },
      sampleResume,
    );

    expect(pass.suggestions).toEqual([
      { target: { section: "experience", entry: 0, bullet: 0 }, message: "First suggestion." },
      { target: { section: "experience", entry: 0, bullet: 0 }, message: "Second suggestion." },
    ]);
  });

  it("drops unmatched non-empty Summary quotes while allowing empty quotes for missing whole-paragraph elements", () => {
    const pass = parseSuggestionPass(
      {
        status: "ok",
        suggestions: [
          {
            target: { section: "summary", quote: "Nonexistent sentence." },
            message: "Should be dropped because the quote is not in the Professional Summary.",
          },
          {
            target: { section: "summary", quote: "" },
            message: "Add the Value part of Who, What, Value.",
          },
        ],
      },
      sampleResume,
    );

    expect(pass.suggestions).toEqual([
      {
        target: { section: "summary", quote: "" },
        message: "Add the Value part of Who, What, Value.",
      },
    ]);
  });

  it("returns an empty list for unavailable status and throws on unknown status", () => {
    expect(parseSuggestionPass({ status: "unavailable", suggestions: [] }, sampleResume)).toEqual({
      status: "unavailable",
      suggestions: [],
    });
    expect(() => parseSuggestionPass({ status: "partial", suggestions: [] }, sampleResume)).toThrow(
      InvalidResumeJsonError,
    );
  });
});
