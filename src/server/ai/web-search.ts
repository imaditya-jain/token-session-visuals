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
 * Care sources searched first: horticultural societies, botanical gardens and university extension services (their
 * whole domain, so every subdomain such as extension.umn.edu counts).
 */
export const TRUSTED_CARE_DOMAINS = [
  "rhs.org.uk",
  "kew.org",
  "missouribotanicalgarden.org",
  "nybg.org",
  "chicagobotanic.org",
  "bbg.org",
  "gardenersworld.com",
  "aspca.org",
  "ncsu.edu",
  "clemson.edu",
  "umn.edu",
  "psu.edu",
  "illinois.edu",
  "ufl.edu",
  "wisc.edu",
  "umd.edu",
  "osu.edu",
  "tamu.edu",
  "ucanr.edu",
  "uga.edu",
] as const;

type SearchOptions = {
  timeoutMs: number;
  maxResults?: number;
  /** Search these domains first; only when they give fewer than `minPreferred` pages is the whole web searched too. */
  preferDomains?: readonly string[];
  minPreferred?: number;
};

/** One Tavily call. Null on any failure; the key and the results are never logged. */
async function tavily(
  key: string,
  query: string,
  options: { timeoutMs: number; maxResults: number; includeDomains?: readonly string[] },
): Promise<WebDocument[] | null> {
  try {
    const response = await fetch(ENDPOINT, {
      method: "POST",
      headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({
        query: query.slice(0, 380),
        // "advanced" returns the passages that answer the query (a few per page), not just the page opening.
        search_depth: "advanced",
        chunks_per_source: 3,
        max_results: options.maxResults,
        include_answer: false,
        include_raw_content: false,
        include_images: false,
        ...(options.includeDomains ? { include_domains: options.includeDomains } : {}),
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
    return parsed.data.results.flatMap((result) => {
      const url = safeHttps(result.url);
      const content = result.content.trim();
      return url && content
        ? [
            {
              title: (result.title.trim() || url).slice(0, 120),
              url,
              content: content.slice(0, MAX_CONTENT),
            },
          ]
        : [];
    });
  } catch {
    logger.warn("Web search failed");
    return null;
  }
}

/**
 * Searches the web (Tavily) and returns the matching pages with their most relevant passages. With `preferDomains`,
 * those domains are searched first and the whole web only when they give too little; preferred pages always come
 * first. Only https pages with text are kept, each once. Best effort: no key, a refusal, a timeout or an unreadable
 * answer return null.
 */
export async function searchWeb(
  query: string,
  options: SearchOptions,
): Promise<WebDocument[] | null> {
  const key = tavilyKey();
  if (!key) return null;
  const maxResults = options.maxResults ?? 5;
  const started = Date.now();
  const remaining = () => Math.max(1_000, options.timeoutMs - (Date.now() - started));

  const preferred = options.preferDomains?.length
    ? ((await tavily(key, query, {
        timeoutMs: remaining(),
        maxResults,
        includeDomains: options.preferDomains,
      })) ?? [])
    : [];
  const wide =
    preferred.length >= (options.minPreferred ?? 2)
      ? []
      : ((await tavily(key, query, { timeoutMs: remaining(), maxResults })) ?? []);

  const seen = new Set<string>();
  const documents = [...preferred, ...wide].filter(
    (doc) => !seen.has(doc.url) && seen.add(doc.url),
  );
  return documents.length > 0 ? documents.slice(0, maxResults) : null;
}
