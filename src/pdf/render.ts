import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
import path from "node:path";

const MARGIN = { top: 0.45, bottom: 0.45, left: 0.55, right: 0.55 }; // inches
const DPI = 96;
// Letter, minus margins, in CSS px — the printable box per page.
const PAGE_W = (8.5 - MARGIN.left - MARGIN.right) * DPI; // 710.4
const PAGE_H = (11 - MARGIN.top - MARGIN.bottom) * DPI; // 969.6

export interface RenderOpts {
  /** If set, shrink the whole document (via zoom) until it fits within this many pages. Used for
   *  the résumé, which must never spill a stray line onto an extra page. */
  fitPages?: number;
}

/**
 * Render an HTML string to a PDF file via headless Chromium (Playwright).
 * Highest-fidelity path — the résumé looks in the PDF exactly as the CSS specifies.
 *
 * With `fitPages`, we measure the laid-out height at the true printable width and zoom the document
 * down (never up) until it fits the page budget, so content that runs ~10% long is compressed onto
 * the target pages instead of orphaning a line (or a whole entry) onto one more page.
 */
export async function renderHtmlToPdf(
  html: string,
  outPath: string,
  opts: RenderOpts = {},
): Promise<void> {
  mkdirSync(path.dirname(outPath), { recursive: true });
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: Math.round(PAGE_W), height: 1200 } });
    await page.emulateMedia({ media: "print" });
    await page.setContent(html, { waitUntil: "load" });

    if (opts.fitPages && opts.fitPages > 0) {
      await fitToPages(page, opts.fitPages);
    }

    await page.pdf({
      path: outPath,
      format: "Letter",
      printBackground: true,
      margin: {
        top: `${MARGIN.top}in`,
        bottom: `${MARGIN.bottom}in`,
        left: `${MARGIN.left}in`,
        right: `${MARGIN.right}in`,
      },
    });
  } finally {
    await browser.close();
  }
}

/** Shrink the document with CSS zoom until its laid-out height fits `maxPages` printable pages.
 *  Converges in a few proportional steps; floors at 0.8 so text never becomes unreadable. */
async function fitToPages(page: import("playwright").Page, maxPages: number): Promise<void> {
  const FLOOR = 0.8;
  // 0.985 leaves a hair of slack so break-inside:avoid gaps don't tip onto the next page.
  const budget = PAGE_H * maxPages * 0.985;

  let scale = 1;
  for (let i = 0; i < 6; i++) {
    const h = await page.evaluate((s) => {
      const doc = (globalThis as any).document;
      doc.body.style.zoom = String(s);
      return doc.documentElement.scrollHeight as number;
    }, scale);
    if (h <= budget || scale <= FLOOR) break;
    scale = Math.max(FLOOR, scale * (budget / h) * 0.99);
  }
  // Ensure the final scale is applied (loop may have broken right after measuring).
  await page.evaluate((s) => {
    (globalThis as any).document.body.style.zoom = String(s);
  }, scale);
}
