import { statSync } from "node:fs";
import path from "node:path";
import { paths } from "../paths.js";
import { renderHtmlToPdf } from "../pdf/render.js";
import { resumeHtml, type ResumeData } from "../pdf/resume-template.js";

/** Runbook step 8 "Done when": a résumé renders to a real PDF file. */

const sample: ResumeData = {
  contact: {
    name: "Jordan Example",
    headline: "Senior Software Engineer",
    location: "Remote (US)",
    email: "jordan@example.com",
    links: ["linkedin.com/in/jordan", "jordan.example"],
  },
  summary:
    "Backend engineer with a rare eye for product. Ships reliable systems and makes them feel world-class.",
  sections: [
    {
      title: "Experience",
      items: [
        {
          heading: "Staff Engineer — Acme Data",
          subheading: "2021–present · Remote",
          bullets: [
            "Led the events pipeline rewrite; cut p99 ingestion latency 40%.",
            "Mentored 5 engineers; set the team's design-review bar.",
          ],
        },
        {
          heading: "Senior Engineer — Bright Labs",
          subheading: "2018–2021 · Austin, TX",
          bullets: [
            "Built the customer analytics dashboard end to end (React + Node + Postgres).",
            "Grew weekly active usage 3× over 18 months.",
          ],
        },
      ],
    },
    {
      title: "Skills",
      items: [
        {
          text: "TypeScript, Node, React, Python, Postgres, Kafka, AWS, system design.",
        },
      ],
    },
  ],
};

const out = path.join(paths.data, "verify-resume.pdf");
await renderHtmlToPdf(resumeHtml(sample), out);
const kb = (statSync(out).size / 1024).toFixed(0);
console.log(`Rendered: ${out} (${kb} KB)`);
console.log("\nPDF pipeline verified ✔");
