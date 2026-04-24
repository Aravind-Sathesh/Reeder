// @ts-nocheck
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import Parser from "npm:rss-parser@3";
import * as cheerio from "npm:cheerio@1.0.0-rc.12";
import { GoogleGenerativeAI } from "npm:@google/generative-ai@0.2.1";

// ─── Configuration ────────────────────────────────────────────────────────────
const MAX_REDIRECT_HOPS = 2;
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const GEMINI_KEYS = [
  Deno.env.get("GEMINI_API_KEY"),
  Deno.env.get("GEMINI_API_KEY_1"),
  Deno.env.get("GEMINI_API_KEY_2"),
  Deno.env.get("GEMINI_API_KEY_3"),
].filter(Boolean);
const GEMINI_MODEL = "gemini-2.5-flash";
const GEMINI_MIN_INTERVAL_MS = 60_000;

// Serialize Gemini calls and enforce a 1-minute gap between requests.
let lastGeminiCallAt = 0;
let geminiQueue: Promise<void> = Promise.resolve();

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

class GeminiKeyRotator {
  private cursor = 0;
  private exhausted = new Set<number>();

  private next(): { key: string; index: number } | null {
    const total = GEMINI_KEYS.length;
    for (let i = 0; i < total; i++) {
      const idx = (this.cursor + i) % total;
      if (!this.exhausted.has(idx)) {
        this.cursor = (idx + 1) % total;
        return { key: GEMINI_KEYS[idx], index: idx };
      }
    }
    return null;
  }

  async generateContent(prompt: string): Promise<string | null> {
    if (GEMINI_KEYS.length === 0) {
      console.error("No Gemini API keys configured.");
      return null;
    }

    while (true) {
      const entry = this.next();
      if (!entry) {
        console.error("All Gemini API keys are exhausted or rate-limited.");
        return null;
      }

      const { key, index } = entry;
      try {
        const text = await enqueueGemini(async () => {
          const genAI = new GoogleGenerativeAI(key);
          const model = genAI.getGenerativeModel({ model: GEMINI_MODEL });
          const result = await model.generateContent(prompt);
          return result.response.text()?.replace(/—/g, "-");
        });
        console.log(`Gemini key #${index + 1} succeeded.`);
        return text;
      } catch (err: any) {
        const status = err?.status ?? err?.statusCode ?? 0;
        if (status === 429) {
          console.warn(`Gemini key #${index + 1} hit rate limit (429). Rotating to next key.`);
          this.exhausted.add(index);
          continue;
        }
        throw err;
      }
    }
  }
}

// ─── Supabase client ──────────────────────────────────────────────────────────
const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
const rssParser = new Parser();

// ─── Helpers ──────────────────────────────────────────────────────────────────
function calculateReadingTime(text: string): number {
  if (!text) return 1;
  const words = text.trim().split(/\s+/).length;
  return Math.ceil(words / 225);
}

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

const USER_AGENT =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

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

// Fetch a URL and extract readable body text using Cheerio
async function fetchAndExtractText(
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
      console.warn(`HTTP ${response.status} for ${url}`);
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
      console.log(`[Redirect] ${finalUrl} -> ${redirectTarget}`);
      return fetchAndExtractText(redirectTarget, hop + 1);
    }

    const text = extractReadableText($);

    return { text, finalUrl };
  } catch (err) {
    console.error(`Failed to fetch ${url}:`, err);
    return null;
  }
}

// ─── Main handler ─────────────────────────────────────────────────────────────
serve(async (req) => {
  const requestId = crypto.randomUUID();

  if (req.method === "OPTIONS") {
    console.log(`[${requestId}] OPTIONS preflight received.`);
    return new Response("ok", { headers: CORS_HEADERS });
  }

  if (req.method !== "POST") {
    console.warn(`[${requestId}] Method not allowed: ${req.method}`);
    return new Response(JSON.stringify({ error: "Method not allowed", requestId }), {
      status: 405,
      headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
    });
  }

  console.log(`[${requestId}] process-feeds started.`);

  const rotator = new GeminiKeyRotator();
  let newCount = 0;
  let enrichedCount = 0;

  try {
    // ── PHASE 1: Pull fresh RSS items and insert new articles ─────────────────
    const { data: feeds, error: feedsError } = await supabase.from("feeds").select("*");
    if (feedsError || !feeds) throw feedsError;

    for (const feed of feeds) {
      console.log(`[Phase 1] Parsing feed: ${feed.title ?? feed.url}`);

      try {
        const feedData = await rssParser.parseURL(feed.url);

        for (const item of feedData.items ?? []) {
          const guid = item.guid || item.id || item.link;
          if (!guid) continue;

          // Debounce: skip articles we already know about
          const { data: existing } = await supabase
            .from("articles")
            .select("id, is_processed")
            .eq("guid", guid)
            .maybeSingle();

          if (existing) continue; // Already in DB - handled by Phase 2

          const originalContent =
            item.contentSnippet || item.content || item.summary || "";

          let finalContent = originalContent;
          let isProcessed = false;
          let resolvedUrl = item.link || "";

          if (item.link) {
            console.log(`  [Scrape] Fetching article for "${item.title}"...`);
            const scraped = await fetchAndExtractText(item.link);
            if (scraped?.finalUrl) {
              resolvedUrl = scraped.finalUrl;
            }
            if (scraped?.text) {
              if (isLikelyRedirectPage(scraped.text)) {
                console.warn(`  [Scrape] Redirect-like content at ${resolvedUrl}`);
              } else {
                const geminiResult = await rotator.generateContent(
                  GEMINI_PROMPT(scraped.text),
                );
                if (geminiResult && geminiResult !== "NO_CONTENT") {
                  finalContent = geminiResult;
                  isProcessed = true;
                }
              }
            }
          }

          await supabase.from("articles").insert({
            feed_id: feed.id,
            guid,
            url: resolvedUrl,
            title: item.title || "Untitled",
            published_at: item.isoDate || new Date().toISOString(),
            content_snippet: originalContent,
            content_processed: finalContent,
            is_processed: isProcessed,
            estimated_reading_time: calculateReadingTime(finalContent),
          });

          newCount++;
        }
      } catch (feedError) {
        console.error(`Failed to parse RSS feed ${feed.url}:`, feedError);
      }
    }

    // ── PHASE 2: Background enrichment of existing unprocessed articles ───────
    // This pass retries unprocessed articles with a fresh scrape.
    const { data: unprocessed } = await supabase
      .from("articles")
      .select("id, url, content_snippet, title")
      .eq("is_processed", false)
      .not("url", "eq", "")
      .order("published_at", { ascending: false })
      .limit(10); // Process max 10 per invocation to stay within limits

    for (const article of unprocessed ?? []) {
      console.log(`[Phase 2] Enriching existing article: "${article.title}"`);
      const scraped = await fetchAndExtractText(article.url);

      if (!scraped?.text) {
        console.warn(`  Skipping - not enough extractable text at ${article.url}`);
        continue;
      }

      if (isLikelyRedirectPage(scraped.text)) {
        console.warn(`  Skipping - redirect-like content at ${scraped.finalUrl}`);
        continue;
      }

      const geminiResult = await rotator.generateContent(
        GEMINI_PROMPT(scraped.text),
      );
      if (geminiResult && geminiResult !== "NO_CONTENT") {
        await supabase.from("articles").update({
          content_processed: geminiResult,
          is_processed: true,
          estimated_reading_time: calculateReadingTime(geminiResult),
          url: scraped.finalUrl,
        }).eq("id", article.id);

        enrichedCount++;
      }
    }

    console.log(`[${requestId}] Done. New articles: ${newCount}, Enriched existing: ${enrichedCount}`);

    return new Response(
      JSON.stringify({ success: true, newCount, enrichedCount, requestId }),
      { headers: { ...CORS_HEADERS, "Content-Type": "application/json" } }
    );
  } catch (error: any) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`[${requestId}] Function Error:`, error);
    return new Response(JSON.stringify({ error: message, requestId }), {
      status: 500,
      headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
    });
  }
});
