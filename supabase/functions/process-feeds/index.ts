// @ts-nocheck
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import Parser from "npm:rss-parser@3";
import * as cheerio from "npm:cheerio@1.0.0-rc.12";
import { GoogleGenerativeAI } from "npm:@google/generative-ai@0.2.1";

type InvocationMode = "enqueue_and_process" | "enqueue_only" | "process_only";
type ArticleContentGenerator = {
  generateContent(requestId: string, rawText: string): Promise<string | null>;
};

const MAX_REDIRECT_HOPS = 2;
const ENQUEUE_MAX_FEEDS_PER_INVOCATION = 5;
const ENQUEUE_MAX_ITEMS_PER_FEED = 25;
const QUEUE_HIGH_WATERMARK = 20;
const MAX_RETRY_ATTEMPTS = 3;
const RETRY_DELAY_MINUTES = 15;
const STALE_IN_PROGRESS_MINUTES = 20;
const CONFIGURED_DEFAULT_MODE = Deno.env.get("PROCESS_FEEDS_DEFAULT_MODE");
const DEFAULT_MODE: InvocationMode =
  CONFIGURED_DEFAULT_MODE === "enqueue_and_process" ||
  CONFIGURED_DEFAULT_MODE === "enqueue_only" ||
  CONFIGURED_DEFAULT_MODE === "process_only"
    ? CONFIGURED_DEFAULT_MODE
    : "enqueue_only";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const GEMINI_WORKER_URL = Deno.env.get("GEMINI_WORKER_URL");
const GEMINI_WORKER_SECRET = Deno.env.get("GEMINI_WORKER_SECRET");

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const GEMINI_API_KEY = Deno.env.get("GEMINI_API_KEY");

const GEMINI_MODELS = (
  Deno.env.get("GEMINI_MODELS") || "gemini-2.5-flash,gemini-2.0-flash,gemini-1.5-flash"
)
  .split(",")
  .map((name) => name.trim())
  .filter(Boolean);
const GEMINI_MIN_INTERVAL_MS = 60_000;

const USER_AGENT =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

const GEMINI_PROMPT = (rawText: string) => `
You are a professional editorial assistant. Extract and rewrite the core article content from the raw website text below.

Rules:
- Strip ALL boilerplate: navigation menus, ads, cookie notices, newsletter prompts, footers, author bios, "related articles" sections.
- Preserve the article's original structure: use Markdown formatting for headings, bullet points, and code blocks where appropriate.
- Write in a clean, journalistic style - concise but complete.
- Do NOT add any introductory phrases like "Here is the article:" or "Sure, here is...". Return the article directly.
- If the page contains no real article content (e.g., it's a paywall or login page), return exactly: NO_CONTENT

Raw Text:
${rawText.substring(0, 30000)}
`.trim();

let lastGeminiCallAt = 0;
let geminiQueue: Promise<void> = Promise.resolve();

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
const rssParser = new Parser();

function toErrorInfo(error: unknown) {
  if (error instanceof Error) {
    return {
      name: error.name,
      message: error.message,
      stack: error.stack,
    };
  }

  if (typeof error === "object" && error !== null) {
    try {
      return JSON.parse(JSON.stringify(error));
    } catch {
      return { message: String(error) };
    }
  }

  return { message: String(error) };
}

function log(
  level: "info" | "warn" | "error",
  requestId: string,
  event: string,
  details: Record<string, unknown> = {},
) {
  const payload = {
    level,
    requestId,
    event,
    timestamp: new Date().toISOString(),
    ...details,
  };

  const line = JSON.stringify(payload);
  if (level === "error") {
    console.error(line);
    return;
  }

  if (level === "warn") {
    console.warn(line);
    return;
  }

  console.log(line);
}

function calculateReadingTime(text: string): number {
  if (!text) return 1;
  const words = text.trim().split(/\s+/).length;
  return Math.ceil(words / 225);
}

function normalizeUrl(value: string): string {
  try {
    const parsed = new URL(value);
    parsed.hash = "";
    if (parsed.pathname.endsWith("/")) {
      parsed.pathname = parsed.pathname.slice(0, -1);
    }
    return parsed.toString();
  } catch {
    return value;
  }
}

function resolveCandidateUrl(candidate: string | undefined, baseUrl: string): string | null {
  if (!candidate) return null;
  const cleaned = candidate.replace(/^['"]|['"]$/g, "").trim();
  if (!cleaned) return null;

  try {
    const resolved = new URL(cleaned, baseUrl);
    if (!resolved.protocol.startsWith("http")) return null;
    return resolved.toString();
  } catch {
    return null;
  }
}

function extractRedirectTarget($: cheerio.CheerioAPI, baseUrl: string): string | null {
  const refresh = $("meta[http-equiv='refresh']").attr("content");
  if (refresh) {
    const match = refresh.match(/url\s*=\s*(.+)/i);
    if (match) {
      const resolved = resolveCandidateUrl(match[1], baseUrl);
      if (resolved) return resolved;
    }
  }

  const candidates = [
    $("link[rel='canonical']").attr("href"),
    $("meta[property='og:url']").attr("content"),
    $("meta[name='twitter:url']").attr("content"),
  ];

  for (const candidate of candidates) {
    const resolved = resolveCandidateUrl(candidate, baseUrl);
    if (resolved) return resolved;
  }

  return null;
}

function extractReadableText($: cheerio.CheerioAPI): string {
  $("script, style, nav, footer, aside, header, noscript, iframe, [role=banner], [role=navigation], [role=complementary]").remove();
  $("[class*=cookie], [class*=banner], [class*=popup], [id*=cookie], [id*=banner]").remove();

  const articleEl = $("article, main, [role=main], .post-content, .article-body, .entry-content");
  const rawText = articleEl.length ? articleEl.first().text() : $("body").text();

  return rawText.replace(/\s+/g, " ").trim();
}

function isLikelyRedirectPage(text: string): boolean {
  if (text.length > 400) return false;

  const compact = text.toLowerCase();
  return (
    compact.includes("redirect") ||
    compact.includes("forwarding") ||
    compact.includes("click here") ||
    compact.includes("just a moment")
  );
}

function shuffle<T>(list: T[]): T[] {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const temp = copy[i];
    copy[i] = copy[j];
    copy[j] = temp;
  }
  return copy;
}

async function enqueueGemini<T>(task: () => Promise<T>): Promise<T> {
  const run = async (): Promise<T> => {
    const now = Date.now();
    const waitMs = Math.max(0, lastGeminiCallAt + GEMINI_MIN_INTERVAL_MS - now);
    if (waitMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, waitMs));
    }

    lastGeminiCallAt = Date.now();
    return task();
  };

  const queued = geminiQueue.then(run, run);
  geminiQueue = queued.then(() => undefined, () => undefined);
  return queued;
}

class LocalGeminiContentGenerator implements ArticleContentGenerator {
  async generateContent(requestId: string, rawText: string): Promise<string | null> {
    if (!GEMINI_API_KEY) {
      log("error", requestId, "gemini.keys_missing");
      return null;
    }

    if (GEMINI_MODELS.length === 0) {
      log("error", requestId, "gemini.models_missing");
      return null;
    }

    for (const modelName of GEMINI_MODELS) {
      try {
        const text = await enqueueGemini(async () => {
          const genAI = new GoogleGenerativeAI(GEMINI_API_KEY);
          const model = genAI.getGenerativeModel({ model: modelName });
          const result = await model.generateContent(GEMINI_PROMPT(rawText));
          return result.response.text()?.replace(/[\u2013\u2014]/g, "-") || null;
        });

        log("info", requestId, "gemini.success", { model: modelName });
        return text;
      } catch (error: unknown) {
        const status = (error as any)?.status ?? (error as any)?.statusCode ?? 0;
        const message = String((error as any)?.message || "").toLowerCase();

        if (status === 404 || message.includes("not found") || message.includes("unknown model")) {
          log("warn", requestId, "gemini.model_unavailable", {
            model: modelName,
            error: toErrorInfo(error),
          });
          continue;
        }

        log("error", requestId, "gemini.failed", {
          model: modelName,
          error: toErrorInfo(error),
        });
        throw error;
      }
    }

    log("error", requestId, "gemini.no_available_models", {
      modelsTried: GEMINI_MODELS,
    });
    return null;
  }
}

class WorkerGeminiContentGenerator implements ArticleContentGenerator {
  constructor(private readonly url: string, private readonly secret?: string | null) {}

  async generateContent(requestId: string, rawText: string): Promise<string | null> {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };

    if (this.secret) {
      headers.Authorization = `Bearer ${this.secret}`;
    }

    const response = await fetch(this.url, {
      method: "POST",
      headers,
      body: JSON.stringify({ requestId, rawText }),
      signal: AbortSignal.timeout(60_000),
    });

    if (!response.ok) {
      const message = await response.text().catch(() => "");
      throw new Error(`Gemini worker failed with ${response.status}: ${message.slice(0, 500)}`);
    }

    const payload = await response.json();
    const content =
      typeof payload?.content === "string"
        ? payload.content.replace(/[\u2013\u2014]/g, "-").trim()
        : null;

    log("info", requestId, "gemini.worker_success", {
      model: payload?.model ?? null,
    });

    return content;
  }
}

function createContentGenerator(): ArticleContentGenerator {
  if (GEMINI_WORKER_URL) {
    return new WorkerGeminiContentGenerator(GEMINI_WORKER_URL, GEMINI_WORKER_SECRET);
  }

  return new LocalGeminiContentGenerator();
}

async function fetchAndExtractText(
  requestId: string,
  url: string,
  hop = 0,
): Promise<{ text: string | null; finalUrl: string } | null> {
  try {
    const response = await fetch(url, {
      headers: {
        "User-Agent": USER_AGENT,
        Accept: "text/html,application/xhtml+xml",
      },
      signal: AbortSignal.timeout(15_000),
    });

    if (!response.ok) {
      log("warn", requestId, "fetch.http_error", { url, status: response.status });
      return null;
    }

    const finalUrl = response.url || url;
    const html = await response.text();
    const $ = cheerio.load(html);

    const redirectTarget = extractRedirectTarget($, finalUrl);
    if (
      redirectTarget &&
      normalizeUrl(redirectTarget) !== normalizeUrl(finalUrl) &&
      hop < MAX_REDIRECT_HOPS
    ) {
      log("info", requestId, "fetch.redirect", { from: finalUrl, to: redirectTarget, hop });
      return fetchAndExtractText(requestId, redirectTarget, hop + 1);
    }

    const text = extractReadableText($);
    return { text, finalUrl };
  } catch (error: unknown) {
    log("error", requestId, "fetch.failed", { url, error: toErrorInfo(error) });
    return null;
  }
}

async function parseInvocationMode(req: Request, requestId: string): Promise<InvocationMode> {
  try {
    const body = await req.json();
    const mode = body?.mode;

    if (mode === "enqueue_only" || mode === "process_only" || mode === "enqueue_and_process") {
      return mode;
    }

    return DEFAULT_MODE;
  } catch (error: unknown) {
    log("info", requestId, "request.body_not_json", { error: toErrorInfo(error) });
    return DEFAULT_MODE;
  }
}

async function recoverStaleInProgress(requestId: string): Promise<number> {
  const staleBefore = new Date(
    Date.now() - STALE_IN_PROGRESS_MINUTES * 60 * 1000,
  ).toISOString();

  const { data, error } = await supabase
    .from("articles")
    .update({
      processing_status: "failed",
      processing_next_retry_at: new Date().toISOString(),
      last_error: `Recovered stale in_progress lock after ${STALE_IN_PROGRESS_MINUTES} minutes`,
      processing_started_at: null,
    })
    .eq("processing_status", "in_progress")
    .lt("processing_started_at", staleBefore)
    .select("guid");

  if (error) {
    log("error", requestId, "queue.recover_stale_failed", { error: toErrorInfo(error) });
    return 0;
  }

  const recovered = data?.length ?? 0;
  if (recovered > 0) {
    log("warn", requestId, "queue.recover_stale_success", { recovered });
  }
  return recovered;
}

async function getQueueDepth(requestId: string): Promise<number> {
  const { count, error } = await supabase
    .from("articles")
    .select("guid", { head: true, count: "exact" })
    .eq("is_processed", false)
    .in("processing_status", ["pending", "failed", "in_progress"]);

  if (error) {
    log("error", requestId, "queue.depth_failed", { error: toErrorInfo(error) });
    return 0;
  }

  return count ?? 0;
}

async function enqueueFromFeeds(requestId: string) {
  const summary = {
    scannedFeeds: 0,
    queuedArticles: 0,
    existingArticles: 0,
    skippedWithoutGuid: 0,
    feedErrors: 0,
    insertErrors: 0,
  };

  const { data: feeds, error: feedsError } = await supabase
    .from("feeds")
    .select("id, title, url");

  if (feedsError || !feeds) {
    throw feedsError || new Error("Failed to load feeds");
  }

  const targetFeeds = shuffle(feeds).slice(0, ENQUEUE_MAX_FEEDS_PER_INVOCATION);

  for (const feed of targetFeeds) {
    summary.scannedFeeds += 1;
    const feedLabel = feed.title || feed.url;
    log("info", requestId, "enqueue.feed_start", { feed: feedLabel });

    try {
      const parsed = await rssParser.parseURL(feed.url);
      const items = (parsed.items || []).slice(0, ENQUEUE_MAX_ITEMS_PER_FEED);

      for (const item of items) {
        const guid = item.guid || item.id || item.link;
        if (!guid) {
          summary.skippedWithoutGuid += 1;
          continue;
        }

        const { data: existing, error: existingError } = await supabase
          .from("articles")
          .select("guid")
          .eq("guid", guid)
          .maybeSingle();

        if (existingError) {
          summary.insertErrors += 1;
          log("error", requestId, "enqueue.lookup_failed", {
            feed: feedLabel,
            guid,
            error: toErrorInfo(existingError),
          });
          continue;
        }

        if (existing) {
          summary.existingArticles += 1;
          continue;
        }

        const originalContent = item.contentSnippet || item.content || item.summary || "";
        const { error: insertError } = await supabase.from("articles").insert({
          feed_id: feed.id,
          guid,
          url: item.link || "",
          title: item.title || "Untitled",
          published_at: item.isoDate || new Date().toISOString(),
          content_snippet: originalContent,
          content_processed: originalContent,
          is_processed: false,
          estimated_reading_time: calculateReadingTime(originalContent),
          processing_status: "pending",
          processing_attempts: 0,
          processing_next_retry_at: null,
          processing_started_at: null,
          processing_completed_at: null,
          last_error: null,
        });

        if (insertError) {
          const code = (insertError as any)?.code;
          if (code === "23505") {
            summary.existingArticles += 1;
            continue;
          }

          summary.insertErrors += 1;
          log("error", requestId, "enqueue.insert_failed", {
            feed: feedLabel,
            guid,
            error: toErrorInfo(insertError),
          });
          continue;
        }

        summary.queuedArticles += 1;
      }
    } catch (error: unknown) {
      summary.feedErrors += 1;
      log("error", requestId, "enqueue.feed_failed", {
        feed: feedLabel,
        error: toErrorInfo(error),
      });
    }
  }

  return summary;
}

async function markArticleProcessingFailure(
  requestId: string,
  guid: string,
  attempt: number,
  reason: string,
  permanent = false,
) {
  const shouldRetry = !permanent && attempt < MAX_RETRY_ATTEMPTS;
  const retryAt = shouldRetry
    ? new Date(Date.now() + RETRY_DELAY_MINUTES * 60 * 1000).toISOString()
    : null;

  const status = permanent || !shouldRetry ? "no_content" : "failed";
  const { error } = await supabase
    .from("articles")
    .update({
      is_processed: false,
      processing_status: status,
      processing_started_at: null,
      processing_completed_at: shouldRetry ? null : new Date().toISOString(),
      processing_next_retry_at: retryAt,
      last_error: reason.slice(0, 1000),
    })
    .eq("guid", guid);

  if (error) {
    log("error", requestId, "queue.update_failed_status", {
      guid,
      reason,
      error: toErrorInfo(error),
    });
    return;
  }

  log("warn", requestId, "queue.article_failed", {
    guid,
    attempt,
    permanent,
    shouldRetry,
    retryAt,
    reason,
  });
}

async function markArticleProcessed(
  requestId: string,
  guid: string,
  content: string,
  finalUrl: string,
) {
  const { error } = await supabase
    .from("articles")
    .update({
      content_processed: content,
      is_processed: true,
      estimated_reading_time: calculateReadingTime(content),
      url: finalUrl,
      processing_status: "processed",
      processing_started_at: null,
      processing_completed_at: new Date().toISOString(),
      processing_next_retry_at: null,
      last_error: null,
    })
    .eq("guid", guid);

  if (error) {
    log("error", requestId, "queue.update_processed_failed", {
      guid,
      error: toErrorInfo(error),
    });
    throw error;
  }
}

async function processSingleQueuedArticle(
  requestId: string,
  contentGenerator: ArticleContentGenerator,
) {
  const { data: claimedRows, error: claimError } = await supabase.rpc(
    "claim_next_article_for_processing",
  );

  if (claimError) {
    throw claimError;
  }

  const claimed = Array.isArray(claimedRows) ? claimedRows[0] : null;
  if (!claimed) {
    log("info", requestId, "queue.empty");
    return {
      status: "empty",
      guid: null,
      attempt: 0,
      message: "No queued article to process",
    };
  }

  const guid = claimed.guid;
  const attempt = claimed.attempt || 1;
  const title = claimed.title || "Untitled";
  const url = claimed.url || "";
  const startedAt = Date.now();

  log("info", requestId, "queue.claimed", {
    guid,
    attempt,
    title,
    url,
  });

  if (!url) {
    await markArticleProcessingFailure(requestId, guid, attempt, "Missing article URL", true);
    return {
      status: "no_content",
      guid,
      attempt,
      message: "Article has no URL",
    };
  }

  const scraped = await fetchAndExtractText(requestId, url);
  if (!scraped?.text) {
    await markArticleProcessingFailure(
      requestId,
      guid,
      attempt,
      `Could not fetch readable content from ${url}`,
    );
    return {
      status: "failed",
      guid,
      attempt,
      message: "Readable content extraction failed",
    };
  }

  if (isLikelyRedirectPage(scraped.text)) {
    await markArticleProcessingFailure(
      requestId,
      guid,
      attempt,
      `Redirect-like content at ${scraped.finalUrl}`,
    );
    return {
      status: "failed",
      guid,
      attempt,
      message: "Redirect-like content detected",
    };
  }

  let geminiResult: string | null = null;

  try {
    geminiResult = await contentGenerator.generateContent(requestId, scraped.text);
  } catch (error: unknown) {
    const reason = `Gemini call failed: ${toErrorInfo(error).message || "unknown error"}`;
    await markArticleProcessingFailure(
      requestId,
      guid,
      attempt,
      reason,
    );
    return {
      status: "failed",
      guid,
      attempt,
      message: reason,
    };
  }

  if (!geminiResult) {
    await markArticleProcessingFailure(requestId, guid, attempt, "Gemini returned empty result");
    return {
      status: "failed",
      guid,
      attempt,
      message: "Gemini returned empty result",
    };
  }

  if (geminiResult === "NO_CONTENT") {
    await markArticleProcessingFailure(
      requestId,
      guid,
      attempt,
      "No article content available after extraction",
      true,
    );
    return {
      status: "no_content",
      guid,
      attempt,
      message: "No extractable article content",
    };
  }

  await markArticleProcessed(requestId, guid, geminiResult, scraped.finalUrl);

  const durationMs = Date.now() - startedAt;
  log("info", requestId, "queue.processed", {
    guid,
    attempt,
    durationMs,
    outputLength: geminiResult.length,
  });

  return {
    status: "processed",
    guid,
    attempt,
    durationMs,
    message: "Article processed successfully",
  };
}

serve(async (req) => {
  const requestId = crypto.randomUUID();
  const startedAt = Date.now();

  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: CORS_HEADERS });
  }

  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed", requestId }), {
      status: 405,
      headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
    });
  }

  const mode = await parseInvocationMode(req, requestId);
  log("info", requestId, "function.start", { mode });

  try {
    const contentGenerator = createContentGenerator();
    const staleRecovered = await recoverStaleInProgress(requestId);
    const queueDepthBefore = await getQueueDepth(requestId);

    let enqueue = {
      scannedFeeds: 0,
      queuedArticles: 0,
      existingArticles: 0,
      skippedWithoutGuid: 0,
      feedErrors: 0,
      insertErrors: 0,
      skippedByHighWatermark: false,
    };

    if (mode === "enqueue_only" || mode === "enqueue_and_process") {
      if (queueDepthBefore >= QUEUE_HIGH_WATERMARK && mode === "enqueue_and_process") {
        enqueue.skippedByHighWatermark = true;
        log("info", requestId, "enqueue.skipped_high_watermark", {
          queueDepthBefore,
          queueHighWatermark: QUEUE_HIGH_WATERMARK,
        });
      } else {
        const enqueueSummary = await enqueueFromFeeds(requestId);
        enqueue = { ...enqueue, ...enqueueSummary };
      }
    }

    let processed = {
      status: "skipped",
      guid: null,
      attempt: 0,
      message: "Processing skipped",
    };

    if (mode === "process_only" || mode === "enqueue_and_process") {
      processed = await processSingleQueuedArticle(requestId, contentGenerator);
    }

    const queueDepthAfter = await getQueueDepth(requestId);
    const totalDurationMs = Date.now() - startedAt;

    log("info", requestId, "function.done", {
      mode,
      queueDepthBefore,
      queueDepthAfter,
      staleRecovered,
      enqueue,
      processed,
      totalDurationMs,
    });

    return new Response(
      JSON.stringify({
        success: true,
        requestId,
        mode,
        queueDepthBefore,
        queueDepthAfter,
        staleRecovered,
        enqueue,
        processed,
        totalDurationMs,
      }),
      { headers: { ...CORS_HEADERS, "Content-Type": "application/json" } },
    );
  } catch (error: unknown) {
    const totalDurationMs = Date.now() - startedAt;
    log("error", requestId, "function.failed", {
      totalDurationMs,
      error: toErrorInfo(error),
    });

    return new Response(
      JSON.stringify({
        success: false,
        requestId,
        error: error instanceof Error ? error.message : String(error),
      }),
      {
        status: 500,
        headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
      },
    );
  }
});
