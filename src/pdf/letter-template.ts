import type { ResumeContact } from "./resume-template.js";

const ACCENT = "#1f3a5f";

function esc(s: string): string {
  return s.replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!,
  );
}

/** Strip protocol + trailing slash for a clean display of a URL. */
function display(url: string): string {
  return url.replace(/^https?:\/\//i, "").replace(/\/$/, "");
}

/** Label a link by its host (GitHub / LinkedIn / X / Website). */
function labelLink(url: string): string {
  const u = url.toLowerCase();
  if (u.includes("github")) return "GitHub";
  if (u.includes("linkedin")) return "LinkedIn";
  if (u.includes("twitter") || /(^|\/\/)x\.com/.test(u)) return "X";
  return "Website";
}

/** Render a cover letter (header + greeting + body + signature) to clean HTML, matching the résumé. */
export function coverLetterHtml(args: {
  contact: ResumeContact;
  company: string;
  role: string;
  date: string;
  body: string;
  closing?: string;
  sigName?: string;
  sigTitle?: string;
}): string {
  const c = args.contact;
  const links = (c.links ?? []).filter((x): x is string => !!x);
  const emailLine = [c.email, c.phone].filter((x): x is string => !!x).map(esc);
  const closing = args.closing?.trim() || "Thank you and all the best,";
  const sigName = args.sigName?.trim() || c.name;
  const sigTitle = args.sigTitle?.trim() || c.headline;

  // Body paragraphs (the agent outputs only the body; greeting + signature are added here).
  const paras = args.body
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `<p>${esc(p).replace(/\n/g, "<br/>")}</p>`)
    .join("\n");

  // Signature: closing, name, headline, then a labelled contact block (email + each link).
  const sigLines = [`Email: ${esc(c.email ?? "")}`.trim()].filter((l) => l !== "Email:");
  for (const l of links) sigLines.push(`${labelLink(l)}: ${esc(display(l))}`);

  return `<!doctype html><html lang="en"><head><meta charset="utf-8"/>
<title>${esc(c.name)} — Cover letter</title>
<style>
  body { font-family:"Helvetica Neue",Helvetica,Arial,sans-serif; font-size:11pt; line-height:1.45; color:#24292e; }
  header { border-bottom:2px solid ${ACCENT}; padding-bottom:7px; margin-bottom:14px; }
  h1 { color:${ACCENT}; font-size:18pt; margin:0; }
  .contact { font-size:9.5pt; color:#55606a; margin-top:3px; }
  .contact.links span:not(:last-child)::after { content:" · "; color:#b3bcc4; }
  .date { color:#55606a; font-size:10pt; margin:0 0 12px; }
  p { margin:0 0 10px; }
  .greeting { margin:0 0 10px; }
  .signoff { margin-top:16px; }
  .signoff p { margin:0; }
  .sig-name { font-weight:600; margin-top:10px !important; }
  .sig-title { color:#3a3f45; }
  .sig-contact { font-size:9.5pt; color:#55606a; margin-top:6px !important; }
</style></head><body>
<header>
  <h1>${esc(c.name)}</h1>
  ${emailLine.length ? `<div class="contact">${emailLine.join(" · ")}</div>` : ""}
  ${links.length ? `<div class="contact links">${links.map((l) => `<span>${esc(display(l))}</span>`).join("")}</div>` : ""}
</header>
<p class="date">${esc(args.date)}</p>
<p class="date">Re: ${esc(args.role)} — ${esc(args.company)}</p>
<p class="greeting">Dear Hiring Team,</p>
${paras}
<div class="signoff">
  <p>${esc(closing)}</p>
  <p class="sig-name">${esc(sigName)}</p>
  ${sigTitle ? `<p class="sig-title">${esc(sigTitle)}</p>` : ""}
  <p class="sig-contact">${sigLines.join("<br/>")}</p>
</div>
</body></html>`;
}
