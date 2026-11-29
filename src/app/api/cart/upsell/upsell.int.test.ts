// @vitest-environment node
import type { MongoMemoryServer } from "mongodb-memory-server";
import { NextRequest } from "next/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { CART_COOKIE_NAME, createCartToken } from "@/server/cart/token";
import { disconnectDb } from "@/server/db/connection";
import { RateLimit } from "@/server/db/models/rate-limit";
import { startTestDatabase } from "@/test/mongo";

import { GET } from "./route";

const storefront = vi.hoisted(() => ({ query: vi.fn() }));
vi.mock("@/server/shopify/client", async (original) => ({
  ...(await original<typeof import("@/server/shopify/client")>()),
  storefrontQuery: storefront.query,
}));

const product = (slug: string, category: string, inStock = true) => ({
  id: slug,
  slug,
  name: slug,
  category,
  price: 25,
  image: `/${slug}.jpg`,
  light: "",
  size: "",
  inStock,
  variantId: `gid://shopify/ProductVariant/${slug}`,
  collectionSlugs: [],
});
vi.mock("@/data/catalog", () => ({
  getProducts: async () => [
    product("monstera", "Indoor plants"),
    product("fern", "Indoor plants"),
    product("terracotta-pot", "Pots"),
    product("sold-out-feed", "Care", false),
  ],
}));

const CART_ID = "gid://shopify/Cart/abc123?key=k1";
let server: MongoMemoryServer;

beforeAll(async () => {
  server = await startTestDatabase();
}, 120_000);
afterAll(async () => {
  await disconnectDb();
  await server.stop();
});
beforeEach(async () => {
  const { connectDb } = await import("@/server/db/connection");
  await connectDb();
  await RateLimit.deleteMany({});
  storefront.query.mockReset();
});

const cartNode = {
  id: CART_ID,
  checkoutUrl: "https://shop.example/checkouts/cn/abc",
  totalQuantity: 1,
  buyerIdentity: { email: null },
  cost: { subtotalAmount: { amount: "25.0", currencyCode: "USD" } },
  lines: {
    nodes: [
      {
        id: "gid://shopify/CartLine/l1?cart=abc123",
        quantity: 1,
        cost: { amountPerQuantity: { amount: "25.0" }, totalAmount: { amount: "25.0" } },
        sellingPlanAllocation: null,
        merchandise: {
          title: "Default Title",
          image: null,
          product: { handle: "monstera", title: "Monstera", featuredImage: null },
        },
      },
    ],
  },
};

const get = (cookie?: string) =>
  GET(
    new NextRequest("http://localhost:3100/api/cart/upsell", {
      headers: { "x-forwarded-for": "198.51.100.20", ...(cookie ? { cookie } : {}) },
    }),
  );

describe("GET /api/cart/upsell", () => {
  it("answers an empty list without calling Shopify when there is no cart", async () => {
    const response = await get();
    expect(await response.json()).toEqual({ data: { items: [] } });
    expect(storefront.query).not.toHaveBeenCalled();
  });

  it("suggests recommended products that are in stock and not already in the cart", async () => {
    storefront.query.mockImplementation(async (query: string, variables: { intent?: string }) => {
      if (query.includes("productRecommendations")) {
        return {
          productRecommendations:
            variables.intent === "COMPLEMENTARY"
              ? [{ handle: "monstera" }, { handle: "terracotta-pot" }, { handle: "sold-out-feed" }]
              : [{ handle: "fern" }],
        };
      }
      return { cart: cartNode };
    });
    const response = await get(`${CART_COOKIE_NAME}=${createCartToken(CART_ID)}`);
    expect(response.status).toBe(200);
    const { data } = await response.json();
    expect(data.items.map((i: { slug: string }) => i.slug)).toEqual(["terracotta-pot", "fern"]);
  });

  it("still answers when recommendations fail (care products fill in)", async () => {
    storefront.query.mockImplementation(async (query: string) => {
      if (query.includes("productRecommendations")) throw new Error("down");
      return { cart: cartNode };
    });
    const response = await get(`${CART_COOKIE_NAME}=${createCartToken(CART_ID)}`);
    expect(response.status).toBe(200);
    expect((await response.json()).data.items.map((i: { slug: string }) => i.slug)).toEqual([
      "terracotta-pot",
    ]);
  });
});
