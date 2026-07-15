/**
 * Résumé template — the classic **Harvard** format: single column, Times serif, black on white,
 * a centered name + contact header, ALL-CAPS section headings with a full-width rule, and
 * entries as Organization (bold) / Location (right) over Title (italic) / Dates (right).
 *
 * ATS-safe by construction — no tables, no columns (the left/right alignment is flex over normal
 * text flow, not a table), standard fonts, real selectable text, clear headings. The *content*
 * (which bullets, which emphasis, which keywords) is chosen per role upstream by the Resume Tailor.
 */

export interface ResumeContact {
  name: string;
  headline?: string; // optional title line under the name
  email?: string;
  phone?: string;
  location?: string;
  links?: string[]; // shown as plain text (e.g. LinkedIn, website)
}

export interface ResumeItem {
  // Harvard entry fields:
  organization?: string; // employer / school — bold, left
  title?: string; // role / degree — italic, left
  location?: string; // city, state or Remote — right, top line
  dates?: string; // e.g. "Jan 2023 – Present" — right, second line
  bullets?: string[];
  text?: string; // free-form (e.g. a Skills line)
  // Legacy fallback (older tailored data):
  heading?: string;
  subheading?: string;
}

export interface ResumeSection {
  title: string; // e.g. "Experience"
  items: ResumeItem[];
}

export interface ResumeData {
  contact: ResumeContact;
  summary?: string;
  sections: ResumeSection[];
}

const org = (i: ResumeItem) => i.organization ?? i.heading ?? "";
const dates = (i: ResumeItem) => i.dates ?? i.subheading ?? "";

/** Plain-text rendering of a résumé — for the ATS reviewer, which reads it like a parser would. */
export function resumeToText(data: ResumeData): string {
  const c = data.contact;
  const lines: string[] = [c.name];
  if (c.headline) lines.push(c.headline);
  const contact = [c.location, c.email, c.phone, ...(c.links ?? [])].filter(Boolean);
  if (contact.length) lines.push(contact.join(" | "));
  if (data.summary) lines.push("", "SUMMARY", data.summary);
  for (const s of data.sections) {
    lines.push("", s.title.toUpperCase());
    for (const it of s.items) {
      const o = org(it);
      const d = dates(it);
      if (o) lines.push(it.location ? `${o}, ${it.location}` : o);
      if (it.title) lines.push(d ? `${it.title} (${d})` : it.title);
      else if (d && !o) lines.push(d);
      if (it.text) lines.push(it.text);
      for (const b of it.bullets ?? []) lines.push(`- ${b}`);
    }
  }
  return lines.join("\n");
}

function esc(s: string): string {
  return s.replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!,
  );
}

function renderItem(item: ResumeItem): string {
  const o = org(item);
  const d = dates(item);
  const parts: string[] = ['<div class="entry">'];
  if (o || item.location) {
    parts.push(
      `<div class="row"><span class="org">${esc(o)}</span><span class="loc">${esc(item.location ?? "")}</span></div>`,
    );
  }
  if (item.title || d) {
    parts.push(
      `<div class="row"><span class="title">${esc(item.title ?? "")}</span><span class="dates">${esc(d)}</span></div>`,
    );
  }
  if (item.text) parts.push(`<p class="etext">${esc(item.text)}</p>`);
  if (item.bullets?.length) {
    parts.push("<ul>");
    for (const b of item.bullets) parts.push(`<li>${esc(b)}</li>`);
    parts.push("</ul>");
  }
  parts.push("</div>");
  return parts.join("\n");
}

function renderSection(section: ResumeSection): string {
  return `<section>
  <h2>${esc(section.title)}</h2>
  ${section.items.map(renderItem).join("\n")}
</section>`;
}

const CSS = `
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; }
  body {
    font-family: "Times New Roman", Times, Georgia, serif;
    font-size: 10.5pt; line-height: 1.28; color: #000;
    -webkit-print-color-adjust: exact;
  }

  /* Centered name + contact header (Harvard) */
  header { text-align: center; margin-bottom: 9px; }
  h1 { font-size: 17pt; font-weight: bold; letter-spacing: 0.5px; margin: 0 0 2px; }
  .headline { font-size: 10.5pt; font-style: italic; margin: 1px 0 2px; }
  .contact { font-size: 10pt; }
  .contact span:not(:last-child)::after { content: "  \\2022  "; }

  /* ALL-CAPS section headings with a full-width rule */
  h2 {
    font-size: 11pt; font-weight: bold; text-transform: uppercase; letter-spacing: 0.5px;
    margin: 11px 0 3px; padding-bottom: 1px; border-bottom: 1px solid #000;
    /* A heading must never sit alone at the bottom of a page, orphaned from its entries. */
    break-after: avoid; page-break-after: avoid;
  }
  section { page-break-inside: auto; }
  .summary { margin: 0; text-align: justify; }
  p, li { orphans: 2; widows: 2; }

  /* Entries: Organization (bold) / Location (right); Title (italic) / Dates (right) */
  /* Keep a single entry whole across a page break, so no lonely dangling line/heading. */
  .entry { margin-bottom: 6px; break-inside: avoid; page-break-inside: avoid; }
  .entry:last-child { margin-bottom: 0; }
  /* Keep an entry's org/title header rows with the bullets that follow. */
  .entry .row { break-after: avoid; page-break-after: avoid; }
  .row { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; }
  .org { font-weight: bold; }
  .loc { font-weight: bold; white-space: nowrap; flex-shrink: 0; }
  .title { font-style: italic; }
  .dates { font-style: italic; white-space: nowrap; flex-shrink: 0; }
  .etext { margin: 1px 0 0; }
  ul { margin: 2px 0 0; padding-left: 17px; }
  li { margin: 1.5px 0; }
`;

/** Render the résumé to a complete, standalone HTML document in the Harvard format. */
export function resumeHtml(data: ResumeData): string {
  const c = data.contact;
  const contactBits = [c.location, c.email, c.phone, ...(c.links ?? [])]
    .filter((x): x is string => !!x)
    .map(esc);

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>${esc(c.name)} — Résumé</title>
<style>${CSS}</style>
</head>
<body>
<header>
  <h1>${esc(c.name)}</h1>
  ${c.headline ? `<div class="headline">${esc(c.headline)}</div>` : ""}
  <div class="contact">${contactBits.map((b) => `<span>${b}</span>`).join("")}</div>
</header>
${data.summary ? `<section><h2>Summary</h2><p class="summary">${esc(data.summary)}</p></section>` : ""}
${data.sections.map(renderSection).join("\n")}
</body>
</html>`;
}
