import { readFile } from "node:fs/promises";
import path from "node:path";
import mammoth from "mammoth";
import { extractText as pdfExtractText, getDocumentProxy } from "unpdf";

/** Text extracted from a source document, with a label for the model to reason about. */
export interface ExtractedDoc {
  file: string; // basename, e.g. "Schlosser Resume - June 2026.pdf"
  text: string;
}

const SUPPORTED = new Set([".pdf", ".docx", ".md", ".txt", ".markdown"]);

export function isExtractable(file: string): boolean {
  return SUPPORTED.has(path.extname(file).toLowerCase());
}

/** Extract plain text from a PDF, DOCX, or text/markdown file. */
export async function extractDoc(filePath: string): Promise<ExtractedDoc> {
  const file = path.basename(filePath);
  const ext = path.extname(filePath).toLowerCase();

  let text: string;
  if (ext === ".pdf") {
    const buf = await readFile(filePath);
    const pdf = await getDocumentProxy(new Uint8Array(buf));
    const res = await pdfExtractText(pdf, { mergePages: true });
    text = Array.isArray(res.text) ? res.text.join("\n") : res.text;
  } else if (ext === ".docx") {
    const { value } = await mammoth.extractRawText({ path: filePath });
    text = value;
  } else {
    text = await readFile(filePath, "utf8");
  }

  return { file, text: text.replace(/\r\n/g, "\n").trim() };
}
