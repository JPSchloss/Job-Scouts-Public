import http from "node:http";
import { readFile, readdir, stat, writeFile, mkdir } from "node:fs/promises";
import { createReadStream, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { paths } from "../src/paths.js";
import { openDb } from "../src/storage/db.js";
import { topJobs, setStatus, getJob } from "../src/storage/jobs.js";
import { usageSummary } from "../src/storage/usage.js";
import { tailorJobById } from "../src/orchestrator/tailor-job.js";
import { runScout } from "../src/orchestrator/scout-run.js";
import { getClarifyQuestions, readClarifications, saveClarifications } from "../src/orchestrator/clarify-run.js";
import { listDocuments, saveDocument, deleteDocument } from "../src/orchestrator/documents.js";
import { runIntake } from "../src/intake/intake.js";
import {
  runCoverLetter,
  saveCoverLetter,
  saveResume,
} from "../src/orchestrator/packet-extras.js";
import { loadConfig } from "../src/config.js";
import { addManualJob } from "../src/orchestrator/add-job.js";
import { getPlanUsage, type PlanUsage } from "../src/usage/plan.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT ?? 4590);

function sendJson(res: http.ServerResponse, status: number, obj: unknown): void {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(obj));
}

/** A lesson's display title = its first H1 heading, else a de-slugged fallback. */
function lessonTitle(md: string): string {
  const m = md.match(/^#\s+(.+?)\s*$/m);
  return (m?.[1] ?? "Lesson").trim();
}

function sseStart(res: http.ServerResponse): void {
  res.writeHead(200, {
    "content-type": "text/event-stream",
    "cache-control": "no-cache",
    connection: "keep-alive",
  });
}
function sseSend(res: http.ServerResponse, obj: unknown): void {
  res.write(`data: ${JSON.stringify(obj)}\n\n`);
}

// Cache plan usage briefly — each lookup makes a real (tiny) API call, so avoid spamming it on
// rapid refreshes.
let usageCache: { at: number; value: PlanUsage } | null = null;
async function cachedPlanUsage(): Promise<PlanUsage> {
  if (usageCache && Date.now() - usageCache.at < 30_000) return usageCache.value;
  const value = await getPlanUsage();
  usageCache = { at: Date.now(), value };
  return value;
}

async function readBody(req: http.IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  const s = Buffer.concat(chunks).toString("utf8");
  return s ? (JSON.parse(s) as Record<string, unknown>) : {};
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? "/", "http://localhost");
    const p = url.pathname;
    const method = req.method ?? "GET";

    if (method === "GET" && (p === "/" || p === "/index.html")) {
      const html = await readFile(path.join(HERE, "index.html"), "utf8");
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      res.end(html);
      return;
    }

    if (method === "GET" && p === "/api/jobs") {
      const db = openDb();
      const jobs = topJobs(db, 100);
      const usage = usageSummary(db);
      db.close();
      sendJson(res, 200, { jobs, usage });
      return;
    }

    if (method === "GET" && p === "/api/usage") {
      sendJson(res, 200, await cachedPlanUsage());
      return;
    }

    // Add a job the user found elsewhere by pasting its description.
    if (method === "POST" && p === "/api/jobs/add") {
      const b = await readBody(req);
      try {
        const result = await addManualJob({
          role: String(b.role ?? ""),
          company: String(b.company ?? ""),
          url: b.url ? String(b.url) : undefined,
          location: b.location ? String(b.location) : undefined,
          jobDescription: String(b.jobDescription ?? ""),
        });
        sendJson(res, 200, result);
      } catch (err) {
        sendJson(res, 400, { error: (err as Error).message });
      }
      return;
    }

    if (method === "POST" && p === "/api/scout") {
      await runScout();
      sendJson(res, 200, { ok: true });
      return;
    }

    // SSE: live per-step progress for scout.
    if (method === "GET" && p === "/api/scout/stream") {
      sseStart(res);
      try {
        await runScout((step) => sseSend(res, { step }));
        sseSend(res, { done: true });
      } catch (err) {
        sseSend(res, { error: (err as Error).message });
      }
      res.end();
      return;
    }

    // Search parameters for the scout — editable in the UI (backed by config.json + profile files).
    if (method === "GET" && p === "/api/search-config") {
      const cfg = loadConfig();
      sendJson(res, 200, {
        criteria: existsSync(paths.criteria) ? await readFile(paths.criteria, "utf8") : "",
        companies: existsSync(paths.companies) ? await readFile(paths.companies, "utf8") : "",
        keywords: cfg.search.titleKeywords ?? [],
        sources: cfg.search.sources ?? [],
        shortlistSize: cfg.search.shortlistSize,
        minMatchScore: cfg.search.minMatchScore,
        maxCandidates: cfg.search.maxCandidates,
        allSources: ["greenhouse", "lever", "ashby", "websearch"],
      });
      return;
    }
    if (method === "POST" && p === "/api/search-config") {
      const b = await readBody(req);
      const clampInt = (v: unknown, lo: number, hi: number, dflt: number) => {
        const n = Math.round(Number(v));
        return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : dflt;
      };
      const known = new Set(["greenhouse", "lever", "ashby", "websearch"]);
      try {
        if (typeof b.criteria === "string") {
          await mkdir(paths.profile, { recursive: true });
          await writeFile(paths.criteria, b.criteria, "utf8");
        }
        if (typeof b.companies === "string") {
          await mkdir(paths.profile, { recursive: true });
          await writeFile(paths.companies, b.companies, "utf8");
        }
        const raw = existsSync(paths.config)
          ? (JSON.parse(await readFile(paths.config, "utf8")) as Record<string, any>)
          : {};
        raw.search = raw.search ?? {};
        if (Array.isArray(b.sources)) raw.search.sources = b.sources.filter((s) => known.has(String(s)));
        if (Array.isArray(b.keywords))
          raw.search.titleKeywords = b.keywords.map((k) => String(k).trim().toLowerCase()).filter(Boolean);
        if (b.shortlistSize != null) raw.search.shortlistSize = clampInt(b.shortlistSize, 1, 100, 10);
        if (b.minMatchScore != null) raw.search.minMatchScore = clampInt(b.minMatchScore, 0, 100, 0);
        if (b.maxCandidates != null) raw.search.maxCandidates = clampInt(b.maxCandidates, 10, 300, 60);
        await writeFile(paths.config, JSON.stringify(raw, null, 2) + "\n", "utf8");
        sendJson(res, 200, { ok: true });
      } catch (err) {
        sendJson(res, 400, { error: (err as Error).message });
      }
      return;
    }

    // On-demand cover letter for an already-tailored job.
    const coverMatch = p.match(/^\/api\/jobs\/([^/]+)\/cover$/);
    if (method === "POST" && coverMatch) {
      try {
        const coverLetter = await runCoverLetter(decodeURIComponent(coverMatch[1]!));
        sendJson(res, 200, { coverLetter });
      } catch (err) {
        sendJson(res, 400, { error: (err as Error).message });
      }
      return;
    }
    // Save a hand-EDITED cover letter (re-render, no model regeneration).
    const coverEdit = p.match(/^\/api\/jobs\/([^/]+)\/cover\/edit$/);
    if (method === "POST" && coverEdit) {
      try {
        const b = await readBody(req);
        const coverLetter = await saveCoverLetter(decodeURIComponent(coverEdit[1]!), String(b.body ?? ""));
        sendJson(res, 200, { coverLetter });
      } catch (err) {
        sendJson(res, 400, { error: (err as Error).message });
      }
      return;
    }
    // Save a hand-EDITED résumé (persist tailored.json + re-render the 2-page PDF, no model call).
    const resumeEdit = p.match(/^\/api\/jobs\/([^/]+)\/resume\/edit$/);
    if (method === "POST" && resumeEdit) {
      try {
        const b = await readBody(req);
        await saveResume(decodeURIComponent(resumeEdit[1]!), b.resume as any);
        sendJson(res, 200, { ok: true });
      } catch (err) {
        sendJson(res, 400, { error: (err as Error).message });
      }
      return;
    }
    // Clarify: existing saved clarifications.
    if (method === "GET" && p === "/api/clarify") {
      sendJson(res, 200, { clarifications: await readClarifications() });
      return;
    }
    // Clarify: generate a fresh set of clarifying questions.
    if (method === "GET" && p === "/api/clarify/questions") {
      sseStart(res);
      try {
        const questions = await getClarifyQuestions();
        sseSend(res, { done: { questions } });
      } catch (err) {
        sseSend(res, { error: (err as Error).message });
      }
      res.end();
      return;
    }
    // Clarify: save answers + corrections into the profile.
    if (method === "POST" && p === "/api/clarify/save") {
      const body = await readBody(req);
      await saveClarifications({
        answers: (body.answers as { q: string; a: string }[]) ?? [],
        corrections: (body.corrections as string) ?? "",
      });
      sendJson(res, 200, { ok: true });
      return;
    }

    // Documents: the source files the models draw from (résumés, writing samples).
    if (method === "GET" && p === "/api/documents") {
      sendJson(res, 200, await listDocuments());
      return;
    }
    if (method === "POST" && p === "/api/documents/upload") {
      try {
        const b = await readBody(req);
        await saveDocument(String(b.category ?? ""), String(b.name ?? ""), String(b.data ?? ""));
        sendJson(res, 200, { ok: true });
      } catch (err) {
        sendJson(res, 400, { error: (err as Error).message });
      }
      return;
    }
    if (method === "POST" && p === "/api/documents/delete") {
      try {
        const b = await readBody(req);
        await deleteDocument(String(b.category ?? ""), String(b.name ?? ""));
        sendJson(res, 200, { ok: true });
      } catch (err) {
        sendJson(res, 400, { error: (err as Error).message });
      }
      return;
    }
    // Rebuild the master profile + voice guide from the current source documents.
    if (method === "GET" && p === "/api/documents/rebuild/stream") {
      sseStart(res);
      try {
        await runIntake({ force: true });
        sseSend(res, { done: { ok: true } });
      } catch (err) {
        sseSend(res, { error: (err as Error).message });
      }
      res.end();
      return;
    }

    // SSE: live per-step progress for tailoring one job.
    const tailorStream = p.match(/^\/api\/jobs\/([^/]+)\/tailor\/stream$/);
    if (method === "GET" && tailorStream) {
      sseStart(res);
      try {
        const result = await tailorJobById(
          decodeURIComponent(tailorStream[1]!),
          (step) => sseSend(res, { step }),
        );
        sseSend(res, { done: result });
      } catch (err) {
        sseSend(res, { error: (err as Error).message });
      }
      res.end();
      return;
    }

    const tailorMatch = p.match(/^\/api\/jobs\/([^/]+)\/tailor$/);
    if (method === "POST" && tailorMatch) {
      const result = await tailorJobById(decodeURIComponent(tailorMatch[1]!));
      sendJson(res, 200, result);
      return;
    }

    const statusMatch = p.match(/^\/api\/jobs\/([^/]+)\/status$/);
    if (method === "POST" && statusMatch) {
      const { status } = await readBody(req);
      const db = openDb();
      setStatus(db, decodeURIComponent(statusMatch[1]!), String(status));
      db.close();
      sendJson(res, 200, { ok: true });
      return;
    }

    if (method === "GET" && p === "/api/packet") {
      const id = url.searchParams.get("id") ?? "";
      const db = openDb();
      const job = getJob(db, id);
      db.close();
      if (!job || !job.output_path) {
        sendJson(res, 404, { error: "no packet yet" });
        return;
      }
      const dir = path.join(paths.root, job.output_path);
      const readIf = async (f: string) =>
        existsSync(path.join(dir, f)) ? await readFile(path.join(dir, f), "utf8") : "";
      const fileUrl = (f: string, name?: string) =>
        existsSync(path.join(dir, f))
          ? `/file?path=${encodeURIComponent(job.output_path + "/" + f)}` +
            (name ? `&name=${encodeURIComponent(name)}` : "")
          : null;
      // Suggested download filenames: "<LastName> - <Role>.pdf".
      let fullName = "";
      try {
        fullName = loadConfig().letter.name?.trim() ?? "";
      } catch {
        /* config optional */
      }
      if (!fullName) {
        const tj = path.join(dir, "tailored.json");
        if (existsSync(tj)) {
          try {
            fullName = JSON.parse(await readFile(tj, "utf8"))?.resume?.contact?.name ?? "";
          } catch {
            /* ignore */
          }
        }
      }
      const lastName = fullName.split(/\s+/).filter(Boolean).pop() || "Resume";
      const safe = (s: string) => s.replace(/[/\\:*?"<>|]+/g, "-").replace(/\s+/g, " ").trim();
      const resumeName = `${safe(`${lastName} - ${job.role}`)}.pdf`;
      const coverName = `${safe(`${lastName} - ${job.role} - Cover Letter`)}.pdf`;
      // The structured résumé JSON, so the in-place editor can populate its fields.
      let resume: unknown = null;
      const tjPath = path.join(dir, "tailored.json");
      if (existsSync(tjPath)) {
        try {
          resume = JSON.parse(await readFile(tjPath, "utf8"))?.resume ?? null;
        } catch {
          /* ignore */
        }
      }
      sendJson(res, 200, {
        dir: job.output_path,
        resumeName,
        coverName,
        resume,
        highlights: await readIf("highlights.md"),
        atsReport: await readIf("ats-report.md"),
        coverLetter: await readIf("cover-letter.md"),
        resumeUrl: fileUrl("resume.pdf", resumeName),
        coverLetterUrl: fileUrl("cover-letter.pdf", coverName),
      });
      return;
    }

    if (method === "GET" && p === "/file") {
      const rel = url.searchParams.get("path") ?? "";
      const abs = path.resolve(paths.root, rel);
      // Only serve files under output/ (prevent path traversal).
      if (!abs.startsWith(paths.output + path.sep) || !existsSync(abs)) {
        res.writeHead(404);
        res.end("not found");
        return;
      }
      const ext = path.extname(abs).toLowerCase();
      const ct =
        ext === ".pdf" ? "application/pdf" : ext === ".md" ? "text/markdown" : "application/octet-stream";
      const headers: Record<string, string> = { "content-type": ct };
      // A `name` gives the PDF-viewer's download button (and the browser) a real filename.
      // `inline` keeps it rendering in the packet preview iframe.
      const name = url.searchParams.get("name");
      if (name) headers["content-disposition"] = `inline; filename="${name.replace(/["\r\n\\]/g, "")}"`;
      res.writeHead(200, headers);
      createReadStream(abs).pipe(res);
      return;
    }

    res.writeHead(404);
    res.end("not found");
  } catch (err) {
    sendJson(res, 500, { error: (err as Error).message });
  }
});

server.listen(PORT, () => {
  console.log(`Job-Scouts dashboard → http://localhost:${PORT}`);
});
