# Remove Recency from scoring and Duration from Projects

Work History Placements no longer decay by Recency, and Projects no longer scale by Duration. Experience Entries are weighted solely by Duration (0.8 at one year or less, scaling linearly to 1.0 at three years or more), with blank or unreadable dates falling back to 0.5. Projects earn a flat 0.8 whenever their date is valid (range or lone date), and fall back to 0.5 when their date is missing or unreadable. Missing or unreadable Work History dates — along with unfilled bracketed blanks in resume text — are surfaced deterministically through a separate Missing Info toggle on the resume paper.

## Considered Options

- **Keep Recency decay on Experience and Projects.** Rejected: decaying past roles and projects by 0.1 per year silently cut strong, green-checked skills nearly in half over time, caused scores to drift as the calendar advanced, and penalized students and career-changers whose best work wasn't in a current role.
- **Ignore Project dates completely (always 0.8).** Rejected: resumes should still include dates on Projects; penalizing blank or malformed Project dates to 0.5 and surfacing them via Missing Info catches typos and omissions instead of hiding them.
- **Reuse the dormant Suggestions toggle for missing fields.** Rejected: Suggestions is defined for LLM-driven Bullet/Honor/Summary coaching against Resume Rules; a separate Missing Info toggle keeps deterministic field checks independent and avoids terminology collision.

## Consequences

- **Recency** and **Current Role** are retired from the domain model (`lib/resume/GLOSSARY.md`). `"Present"` and its synonyms remain solely to measure Experience Duration through today.
- Match Scores no longer decay over calendar time for completed Experience or Projects Entries.
- Missing or malformed Work History dates still penalize an Entry to 0.5, but users can now see and fix them immediately via the Missing Info overlay rather than wondering why a green-checked skill earned reduced credit.
