import { describe, expect, it } from "vitest";

import { findMissingInfo, missingInfoFieldKey } from "./missingInfo";
import { DEFAULT_SECTION_ORDER, type ResumeContent } from "./schema";

function baseResume(overrides: Partial<ResumeContent> = {}): ResumeContent {
  return {
    header: {
      name: "Alex Rivera",
      phone: "555-0100",
      email: "alex@example.com",
      linkedin: "linkedin.com/in/alex",
      github: "github.com/alex",
    },
    summary: "Software engineer building full-stack web applications.",
    education: [
      {
        institution: "State University",
        location: "Austin, TX",
        degree: "B.S. in Computer Science",
        dates: "May 2025",
        bullets: ["Relevant Coursework: Databases, Algorithms"],
      },
    ],
    experience: [
      {
        title: "Software Engineer",
        company: "Acme Corp",
        location: "Remote",
        dates: "Jan 2024 - Present",
        bullets: ["Built TypeScript APIs serving 50k daily users"],
      },
    ],
    projects: [
      {
        name: "Omni",
        technologies: "TypeScript, React, Next.js",
        dates: "Jan 2026",
        bullets: ["Deployed full-stack web app on Vercel"],
      },
    ],
    skills: [{ category: "Languages", items: "TypeScript, Python, SQL" }],
    honors: [
      {
        title: "Dean's List",
        issuer: "State University",
        date: "2024",
        description: "Top 5% of graduating class",
      },
    ],
    sectionOrder: [...DEFAULT_SECTION_ORDER],
    ...overrides,
  };
}

describe("findMissingInfo", () => {
  it("returns no issues for a complete resume with valid dates and no unfilled blanks", () => {
    expect(findMissingInfo(baseResume())).toEqual([]);
  });

  it("flags blank Experience and Project dates as affecting Match Score", () => {
    const resume = baseResume({
      experience: [
        { title: "Software Engineer", company: "Acme", location: "", dates: "", bullets: ["Shipped APIs"] },
      ],
      projects: [
        { name: "Tracker", technologies: "Python", dates: "   ", bullets: ["Built CLI"] },
      ],
    });

    const issues = findMissingInfo(resume);

    expect(issues).toMatchObject([
      {
        fieldKey: missingInfoFieldKey({ section: "experience", index: 0, field: "dates" }),
        kind: "missing-date",
        affectsScore: true,
      },
      {
        fieldKey: missingInfoFieldKey({ section: "projects", index: 0, field: "dates" }),
        kind: "missing-date",
        affectsScore: true,
      },
    ]);
  });

  it("flags unreadable Experience and Project dates as affecting Match Score", () => {
    const resume = baseResume({
      experience: [
        { title: "Intern", company: "Acme", location: "", dates: "Summer internship", bullets: ["Built UI"] },
      ],
      projects: [
        { name: "Meigan", technologies: "Swift", dates: "Mar 2-26 - Present", bullets: ["Built CV pipeline"] },
      ],
    });

    const issues = findMissingInfo(resume);

    expect(issues).toMatchObject([
      {
        fieldKey: missingInfoFieldKey({ section: "experience", index: 0, field: "dates" }),
        kind: "invalid-date",
        affectsScore: true,
      },
      {
        fieldKey: missingInfoFieldKey({ section: "projects", index: 0, field: "dates" }),
        kind: "invalid-date",
        affectsScore: true,
      },
    ]);
  });

  it("accepts lone dates and Present synonyms on Experience and Projects", () => {
    const resume = baseResume({
      experience: [
        { title: "Engineer", company: "Acme", location: "", dates: "2023 – Current", bullets: ["Shipped APIs"] },
      ],
      projects: [
        { name: "DB", technologies: "SQL", dates: "Jan 2026", bullets: ["Designed schemas"] },
        { name: "CLI", technologies: "Go", dates: "2025", bullets: ["Built tooling"] },
      ],
    });

    expect(findMissingInfo(resume)).toEqual([]);
  });

  it("flags bracketed blanks across sections and bullets without affecting Match Score", () => {
    const resume = baseResume({
      header: { ...baseResume().header, name: "[Your Name]" },
      summary: "Engineer with [X] years of experience.",
      education: [
        {
          institution: "[University Name]",
          location: "",
          degree: "B.S. in CS",
          dates: "[Graduation Year / Expected]",
          bullets: ["GPA: [X.XX]"],
        },
      ],
      experience: [
        {
          title: "Engineer",
          company: "Acme",
          location: "",
          dates: "Jan 2024 - Present",
          bullets: ["Reduced latency by [X%]"],
        },
      ],
      skills: [{ category: "Tools", items: "Git, [Cloud Provider]" }],
      honors: [{ title: "[Award Name]", issuer: "Org", date: "2024", description: "" }],
    });

    const issues = findMissingInfo(resume);

    expect(issues.map((issue) => [issue.fieldKey, issue.kind, issue.affectsScore])).toEqual([
      [missingInfoFieldKey({ section: "header", field: "name" }), "unfilled-blank", false],
      [missingInfoFieldKey({ section: "summary" }), "unfilled-blank", false],
      [missingInfoFieldKey({ section: "education", index: 0, field: "institution" }), "unfilled-blank", false],
      [missingInfoFieldKey({ section: "education", index: 0, field: "dates" }), "unfilled-blank", false],
      [missingInfoFieldKey({ section: "education", index: 0, bulletIndex: 0 }), "unfilled-blank", false],
      [missingInfoFieldKey({ section: "experience", index: 0, bulletIndex: 0 }), "unfilled-blank", false],
      [missingInfoFieldKey({ section: "skills", index: 0, field: "items" }), "unfilled-blank", false],
      [missingInfoFieldKey({ section: "honors", index: 0, field: "title" }), "unfilled-blank", false],
    ]);
  });

  it("emits one score-affecting issue when a Work History date field holds a bracketed blank", () => {
    const resume = baseResume({
      projects: [
        { name: "Omni", technologies: "TS", dates: "[Start – End]", bullets: ["Built web app"] },
      ],
    });

    const issues = findMissingInfo(resume);

    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatchObject({
      fieldKey: missingInfoFieldKey({ section: "projects", index: 0, field: "dates" }),
      kind: "unfilled-blank",
      affectsScore: true,
    });
  });

  it("does not flag numeric references, empty brackets, or indexed code expressions", () => {
    const resume = baseResume({
      experience: [
        {
          title: "Engineer",
          company: "Acme",
          location: "",
          dates: "Jan 2024 - Present",
          bullets: ["Optimized items[index] lookup and fixed [] serialization [1]"],
        },
      ],
    });

    expect(findMissingInfo(resume)).toEqual([]);
  });
});
