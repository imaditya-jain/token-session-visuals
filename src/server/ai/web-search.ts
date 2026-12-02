import "server-only";

import { z } from "zod";

import { safeHttps } from "@/server/ai/plant-doctor";
import { tavilyKey } from "@/server/config/env";
import { logger } from "@/server/logger";

const ENDPOINT = "https://api.tavily.com/search";
/** Characters kept per page: enough for the relevant passages, small enough to keep the model call cheap. */
const MAX_CONTENT = 1500;

const responseSchema = z.object({
  results: z.array(
    z.object({
      title: z.string().catch(""),
      url: z.string(),
      content: z.string().catch(""),
    }),
  ),
});

export type WebDocument = { title: string; url: string; content: string };

/**
 * Searches the web (Tavily) and returns the matching pages with their most relevant passages. Only https pages with
 * text are kept, each once. Best effort: no key, a refusal, a timeout or an unreadable answer all return null, and the
 * key and the search results are never logged.
 */
export async function searchWeb(
  query: string,
  options: { timeoutMs: number; maxResults?: number },
): Promise<WebDocument[] | null> {
  const key = tavilyKey();
  if (!key) return null;
  try {
    const response = await fetch(ENDPOINT, {
      method: "POST",
      headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({
        query: query.slice(0, 380),
        // "advanced" returns the passages that answer the query (a few per page), not just the page opening.
        search_depth: "advanced",
        chunks_per_source: 3,
        max_results: options.maxResults ?? 5,
        include_answer: false,
        include_raw_content: false,
        include_images: false,
      }),
      signal: AbortSignal.timeout(options.timeoutMs),
      cache: "no-store",
    });
    if (!response.ok) {
      logger.warn({ status: response.status }, "Web search refused");
      return null;
    }
    const parsed = responseSchema.safeParse(await response.json());
    if (!parsed.success) return null;
    const seen = new Set<string>();
    const documents = parsed.data.results.flatMap((result) => {
      const url = safeHttps(result.url);
      const content = result.content.trim();
      if (!url || !content || seen.has(url)) return [];
      seen.add(url);
      return [
        {
          title: (result.title.trim() || url).slice(0, 120),
          url,
          content: content.slice(0, MAX_CONTENT),
        },
      ];
    });
    return documents.length > 0 ? documents : null;
  } catch {
    logger.warn("Web search failed");
    return null;
  }
}
