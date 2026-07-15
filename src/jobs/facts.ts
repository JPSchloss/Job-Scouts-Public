/** Structured facts about a posting — extracted from the JD, surfaced in the packet. */

export type ContactKind =
  | "hiring_manager"
  | "recruiter"
  | "team_lead"
  | "other";

export interface JobContact {
  kind: ContactKind;
  name?: string;
  title?: string;
  email?: string;
  linkedin?: string;
}

export interface JobFacts {
  company: string;
  role: string;
  location?: string;
  workModel?: string; // Remote | Hybrid | On-site
  compensation?: string; // e.g. "$190k–$240k base + equity"
  employmentType?: string; // Full-time, Contract, …
  contacts?: JobContact[];
}

const NA = "_not listed in posting_";

function has(v?: string): boolean {
  return !!v && v.trim().length > 0;
}

function contactLine(c: JobContact): string {
  const kind = c.kind.replace(/_/g, " ");
  const bits = [
    has(c.name) ? c.name!.trim() : null,
    has(c.title) ? `— ${c.title!.trim()}` : null,
    `[${kind}]`,
    has(c.email) ? c.email!.trim() : null,
    has(c.linkedin) ? c.linkedin!.trim() : null,
  ].filter(Boolean);
  return `  - ${bits.join(" ")}`;
}

/** A Markdown "Role facts" block for job-description.md and highlights.md. */
export function formatJobFacts(j: JobFacts): string {
  const row = (label: string, val?: string) =>
    `- **${label}:** ${has(val) ? val!.trim() : NA}`;

  const lines = [
    "## Role facts",
    "",
    row("Company", j.company),
    row("Role", j.role),
    row("Location", j.location),
    row("Work model", j.workModel),
    row("Compensation", j.compensation),
    row("Employment type", j.employmentType),
  ];

  if (j.contacts && j.contacts.length > 0) {
    lines.push("- **Key contacts:**");
    for (const c of j.contacts) lines.push(contactLine(c));
  } else {
    lines.push("- **Key contacts:** _none in posting — to research (hiring manager, recruiter)_");
  }

  return lines.join("\n") + "\n";
}
