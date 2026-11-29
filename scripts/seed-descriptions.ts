/**
 * Writes long product descriptions to every product on the store, so the product page (website and app) has real
 * content to show.
 *
 *   node --env-file=.env scripts/seed-descriptions.ts            # dry run (default, no writes)
 *   node --env-file=.env scripts/seed-descriptions.ts --apply    # write; refuses non-development stores
 *   ... --force                                                   # also replace descriptions that are already long
 *
 * Source: scripts/seed-data/product-descriptions.json (About / Care / Good to know, general horticulture only; no
 * shipping, returns or guarantee terms are written here). Idempotent: only `descriptionHtml` is touched, and a
 * description that is already long (written by the owner) is left alone unless --force is given.
 */
import { readFileSync } from "node:fs";

const API_VERSION = "2025-10";
/** Anything at least this long is treated as the owner's own copy. The old placeholders are one short paragraph. */
const ALREADY_WRITTEN = 700;
const apply = process.argv.includes("--apply");
const force = process.argv.includes("--force");

type Entry = {
  kind: "plant" | "pot" | "tool" | "gift" | "care" | "bouquet";
  about: string[];
  care: [string, string][];
  notes: string[];
};

const data = JSON.parse(
  readFileSync(new URL("./seed-data/product-descriptions.json", import.meta.url), "utf8"),
) as Record<string, Entry>;

const HEADINGS: Record<Entry["kind"], [string, string, string]> = {
  plant: ["About this plant", "Care at a glance", "Good to know"],
  pot: ["About this planter", "Details", "Good to know"],
  tool: ["About this piece", "Details", "Good to know"],
  gift: ["About this gift", "Care at a glance", "Good to know"],
  care: ["About this product", "How to use it", "Good to know"],
  bouquet: ["About this bouquet", "Care and delivery", "Good to know"],
};

/** Shopify re-indents lists when it stores HTML, so compare without whitespace around tags. */
const squash = (html: string) => html.replace(/\s*(<\/?[a-z0-9]+>)\s*/g, "$1").trim();

const escape = (text: string) =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function buildDescription(entry: Entry): string {
  const [about, care, notes] = HEADINGS[entry.kind];
  return [
    `<h2>${about}</h2>`,
    ...entry.about.map((paragraph) => `<p>${escape(paragraph)}</p>`),
    `<h2>${care}</h2>`,
    `<ul>${entry.care
      .map(([label, text]) => `<li><strong>${escape(label)}:</strong> ${escape(text)}</li>`)
      .join("")}</ul>`,
    `<h2>${notes}</h2>`,
    `<ul>${entry.notes.map((note) => `<li>${escape(note)}</li>`).join("")}</ul>`,
  ].join("");
}

for (const [handle, entry] of Object.entries(data)) {
  if (!entry.about.length || !entry.care.length || !entry.notes.length)
    throw new Error(`seed-data/product-descriptions.json: "${handle}" is incomplete`);
}

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing env var ${name}`);
  return value;
}

const host = requireEnv("SHOPIFY_STORE_URL")
  .replace(/^https?:\/\//, "")
  .replace(/\/.*$/, "");
const adminToken = requireEnv("SHOPIFY_ADMIN_API_ACCESS_TOKEN");

async function admin<T>(query: string, variables: Record<string, unknown> = {}): Promise<T> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const response = await fetch(`https://${host}/admin/api/${API_VERSION}/graphql.json`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Shopify-Access-Token": adminToken },
      body: JSON.stringify({ query, variables }),
    });
    const body = (await response.json()) as {
      data?: T;
      errors?: { message: string; extensions?: { code?: string } }[];
    };
    const throttled = body.errors?.some((e) => e.extensions?.code === "THROTTLED");
    if (response.status === 429 || throttled) {
      await new Promise((resolve) => setTimeout(resolve, 1000 * 2 ** attempt));
      continue;
    }
    if (!response.ok || body.errors?.length || !body.data)
      throw new Error(`Admin API error: ${JSON.stringify(body.errors ?? response.status)}`);
    return body.data;
  }
  throw new Error("Admin API throttled too long");
}

const log = (message: string) => console.log(`${apply ? "[apply]" : "[dry-run]"} ${message}`);

type ProductNode = { id: string; handle: string; descriptionHtml: string };

async function listProducts(): Promise<ProductNode[]> {
  const all: ProductNode[] = [];
  let after: string | null = null;
  for (;;) {
    const page: {
      products: {
        nodes: ProductNode[];
        pageInfo: { hasNextPage: boolean; endCursor: string | null };
      };
    } = await admin(
      `query($after: String) { products(first: 100, after: $after) { nodes { id handle descriptionHtml } pageInfo { hasNextPage endCursor } } }`,
      { after },
    );
    all.push(...page.products.nodes);
    if (!page.products.pageInfo.hasNextPage) return all;
    after = page.products.pageInfo.endCursor;
  }
}

async function main() {
  const { shop } = await admin<{ shop: { name: string; plan: { partnerDevelopment: boolean } } }>(
    `{ shop { name plan { partnerDevelopment } } }`,
  );
  console.log(`Store: ${shop.name} (development: ${shop.plan.partnerDevelopment})`);
  if (apply && !shop.plan.partnerDevelopment && process.env["SHOPIFY_ALLOW_WRITE"] !== "1")
    throw new Error(
      "Refusing to write to a non-development store (set SHOPIFY_ALLOW_WRITE=1 to override).",
    );

  const products = await listProducts();
  let updated = 0;
  const withoutCopy: string[] = [];
  for (const product of products) {
    const entry = data[product.handle];
    if (!entry) {
      withoutCopy.push(product.handle);
      continue;
    }
    const html = buildDescription(entry);
    if (squash(product.descriptionHtml) === squash(html)) {
      log(`skip ${product.handle} (already up to date)`);
      continue;
    }
    if (!force && product.descriptionHtml.length >= ALREADY_WRITTEN) {
      log(`skip ${product.handle} (already has a long description)`);
      continue;
    }
    log(`description ${product.handle} (${html.length} characters)`);
    updated++;
    if (!apply) continue;
    const result = await admin<{
      productUpdate: { userErrors: { field?: string[] | null; message: string }[] };
    }>(
      `mutation($input: ProductInput!) { productUpdate(input: $input) { userErrors { field message } } }`,
      { input: { id: product.id, descriptionHtml: html } },
    );
    const errors = result.productUpdate.userErrors;
    if (errors.length)
      throw new Error(
        `productUpdate ${product.handle}: ${errors.map((e) => e.message).join("; ")}`,
      );
  }
  const missing = Object.keys(data).filter((handle) => !products.some((p) => p.handle === handle));
  console.log(`${updated} product(s) ${apply ? "updated" : "would be updated"}.`);
  if (withoutCopy.length)
    console.log(`No copy written for (left unchanged): ${withoutCopy.join(", ")}`);
  if (missing.length) console.log(`In the data file but not in the store: ${missing.join(", ")}`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
