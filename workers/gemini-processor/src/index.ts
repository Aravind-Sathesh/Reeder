type Env = {
  GEMINI_API_KEY?: string;
  GEMINI_MODELS?: string;
  GEMINI_WORKER_SECRET?: string;
};

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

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

function json(payload: unknown, init: ResponseInit = {}) {
  return new Response(JSON.stringify(payload), {
    ...init,
    headers: {
      ...CORS_HEADERS,
      "Content-Type": "application/json",
      ...init.headers,
    },
  });
}

function getModels(env: Env): string[] {
  return (env.GEMINI_MODELS || "gemini-2.5-flash,gemini-2.0-flash,gemini-1.5-flash")
    .split(",")
    .map((model) => model.trim())
    .filter(Boolean);
}

function isAuthorized(request: Request, env: Env): boolean {
  if (!env.GEMINI_WORKER_SECRET) return true;
  return request.headers.get("Authorization") === `Bearer ${env.GEMINI_WORKER_SECRET}`;
}

async function callGemini(key: string, model: string, rawText: string): Promise<string> {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`;
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [
        {
          role: "user",
          parts: [{ text: GEMINI_PROMPT(rawText) }],
        },
      ],
    }),
  });

  if (!response.ok) {
    const body = await response.text().catch(() => "");
    const error = new Error(`Gemini ${model} failed with ${response.status}: ${body.slice(0, 500)}`);
    (error as Error & { status?: number }).status = response.status;
    throw error;
  }

  const payload = await response.json();
  const text = payload?.candidates?.[0]?.content?.parts
    ?.map((part: { text?: string }) => part.text || "")
    .join("")
    .trim();

  if (!text) {
    throw new Error(`Gemini ${model} returned an empty response`);
  }

  return text.replace(/[\u2013\u2014]/g, "-");
}

async function generateContent(env: Env, rawText: string) {
  const key = env.GEMINI_API_KEY;
  const models = getModels(env);

  if (!key) {
    throw new Error("Gemini API key is not configured");
  }

  if (models.length === 0) {
    throw new Error("No Gemini models configured");
  }

  let lastError: unknown = null;

  for (const model of models) {
    try {
      const content = await callGemini(key, model, rawText);
      return { content, model };
    } catch (error) {
      const status = (error as Error & { status?: number }).status ?? 0;
      const message = String((error as Error)?.message || "").toLowerCase();
      lastError = error;

      if (status === 404 || message.includes("not found") || message.includes("unknown model")) {
        continue;
      }

      throw error;
    }
  }

  throw lastError instanceof Error ? lastError : new Error("No Gemini model succeeded");
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method === "OPTIONS") {
      return new Response("ok", { headers: CORS_HEADERS });
    }

    if (request.method !== "POST") {
      return json({ error: "Method not allowed" }, { status: 405 });
    }

    if (!isAuthorized(request, env)) {
      return json({ error: "Unauthorized" }, { status: 401 });
    }

    try {
      const body = await request.json();
      const rawText = typeof body?.rawText === "string" ? body.rawText.trim() : "";

      if (!rawText) {
        return json({ error: "rawText is required" }, { status: 400 });
      }

      const result = await generateContent(env, rawText);
      return json({
        success: true,
        requestId: body?.requestId ?? null,
        ...result,
      });
    } catch (error) {
      return json(
        {
          success: false,
          error: error instanceof Error ? error.message : String(error),
        },
        { status: 500 },
      );
    }
  },
};
