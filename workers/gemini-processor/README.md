# Reeder Gemini Processor

Cloudflare Worker endpoint for the Gemini-only part of article processing.

## Deploy

```sh
cd workers/gemini-processor
wrangler secret put GEMINI_API_KEY
wrangler secret put GEMINI_WORKER_SECRET
wrangler deploy
```

Then configure the Supabase Edge Function:

```sh
supabase secrets set GEMINI_WORKER_URL="https://reeder-gemini-processor.<account>.workers.dev"
supabase secrets set GEMINI_WORKER_SECRET="<same value as the Worker GEMINI_WORKER_SECRET>"
```

`process-feeds` now defaults to `enqueue_only`, so source refreshes are fast. Run AI processing separately by invoking `process-feeds` with:

```json
{ "mode": "process_only" }
```
