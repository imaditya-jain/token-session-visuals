// @vitest-environment node
import type { MongoMemoryServer } from "mongodb-memory-server";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { disconnectDb } from "@/server/db/connection";
import { RateLimit } from "@/server/db/models/rate-limit";
import {
  Follow,
  Reel,
  ReelComment,
  ReelLike,
  ReelProfile,
  ReelReport,
  ReelSave,
  ReelSeen,
  StoryView,
} from "@/server/db/models/reel";
import { User } from "@/server/db/models/user";
import { registerUser } from "@/server/services/auth";
import { eraseUserReels } from "@/server/services/reels";
import { apiRequest } from "@/test/admin-session";
import { startTestDatabase } from "@/test/mongo";

import { POST as complete } from "./[id]/complete/route";
import { DELETE as unsave, POST as save } from "./[id]/save/route";
import { POST as view } from "./[id]/view/route";
import { GET as saved } from "./saved/route";
import { GET as stories } from "./stories/route";
import { PUT as privacyPut } from "./privacy/route";
import { GET as feed, POST as create } from "./route";

const storage = vi.hoisted(() => ({
  objects: new Map<string, { size: number; head: Uint8Array }>(),
}));
vi.mock("@/server/supabase/storage", () => ({
  reelsConfigured: () => true,
  createSignedUpload: async (path: string) => ({
    uploadUrl: `https://storage.test/upload/${path}?token=t`,
    headers: { "Content-Type": "image/jpeg" },
  }),
  publicUrl: (path: string) => `https://storage.test/public/${path}`,
  probeObject: async (path: string) => storage.objects.get(path) ?? null,
  removeObjects: async () => undefined,
}));
vi.mock("@/data/catalog", () => {
  const all = ["monstera", "fern"].map((slug) => ({
    slug,
    name: slug,
    price: 10,
    image: "/x.jpg",
    inStock: true,
    variantId: `gid://shopify/ProductVariant/${slug}`,
  }));
  return {
    getProduct: async (handle: string) => all.find((p) => p.slug === handle),
    getProducts: async () => all,
  };
});

const JPEG = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, ...new Array(60).fill(0)]);
const MP4 = Uint8Array.from([0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70, ...new Array(56).fill(0)]);
const PHOTO = {
  aspectRatio: 0.8,
  kind: "image",
  contentType: "image/jpeg",
  sizeBytes: 100_000,
  caption: "My balcony",
  topic: "home-planting",
  productHandles: ["monstera"],
};
const VIDEO = {
  aspectRatio: 9 / 16,
  kind: "video",
  contentType: "video/mp4",
  sizeBytes: 4_000_000,
  durationMs: 20_000,
  caption: "Repotting",
  topic: "gardening",
  productHandles: [],
};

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
  storage.objects.clear();
  await Promise.all(
    [
      User,
      RateLimit,
      Reel,
      ReelComment,
      ReelLike,
      ReelReport,
      ReelProfile,
      Follow,
      ReelSave,
      ReelSeen,
      StoryView,
    ].map((m) => (m as unknown as { deleteMany: (f: object) => Promise<unknown> }).deleteMany({})),
  );
});

let n = 0;
async function member() {
  n += 1;
  const email = `c${n}@example.com`;
  const { accessToken } = await registerUser(
    {
      email,
      password: "correct horse battery",
      firstName: "Ada",
      lastName: "Lovelace",
      acceptsMarketing: false,
    },
    { ip: "198.51.100.77", userAgent: "vitest" },
  );
  await User.updateOne({ email }, { $set: { emailVerifiedAt: new Date() } });
  return accessToken;
}
const json = async (r: Response) => r.json();

/** Creates, "uploads" and completes content; returns its id. */
async function publish(token: string, body: Record<string, unknown>) {
  const res = await create(apiRequest("/api/reels", "POST", { token, body }));
  expect(res.status).toBe(201);
  const { id } = (await json(res)).data;
  const reel = await Reel.findById(id).lean();
  storage.objects.set(reel?.storagePath ?? "", {
    size: 120_000,
    head: body["kind"] === "video" ? MP4 : JPEG,
  });
  expect((await complete(apiRequest(`/api/reels/${id}/complete`, "POST", { token }))).status).toBe(
    200,
  );
  return id as string;
}
const get = (route: typeof stories, path: string, token?: string) =>
  route(apiRequest(path, "GET", token ? { token } : {}));

describe("formats", () => {
  it("photos default to permanent posts, videos to reels that end after 24 hours", async () => {
    const token = await member();
    const post = await Reel.findById(await publish(token, PHOTO)).lean();
    const reel = await Reel.findById(await publish(token, VIDEO)).lean();
    expect(post?.format).toBe("post");
    expect(post?.expiresAt).toBeUndefined();
    expect(reel?.format).toBe("reel");
    expect(reel!.expiresAt!.getTime()).toBeGreaterThan(Date.now() + 23 * 3600_000);
  });

  it("a story can be a photo or a video and always ends after 24 hours", async () => {
    const token = await member();
    for (const body of [PHOTO, VIDEO]) {
      const story = await Reel.findById(await publish(token, { ...body, format: "story" })).lean();
      expect(story?.format).toBe("story");
      expect(story!.expiresAt!.getTime()).toBeLessThan(Date.now() + 25 * 3600_000);
    }
  });

  it("refuses a format that does not fit the file", async () => {
    const token = await member();
    const bad = (body: object) => create(apiRequest("/api/reels", "POST", { token, body }));
    expect((await bad({ ...VIDEO, format: "post" })).status).toBe(400);
    expect((await bad({ ...PHOTO, format: "reel" })).status).toBe(400);
    expect((await bad({ ...PHOTO, format: "album" })).status).toBe(400);
  });

  it("keeps stories out of the feed and filters posts from reels, old documents included", async () => {
    const token = await member();
    const postId = await publish(token, PHOTO);
    const reelId = await publish(token, VIDEO);
    await publish(token, { ...PHOTO, format: "story" });
    // A document written before `format` existed.
    await Reel.updateOne({ _id: postId }, { $unset: { format: 1 } });
    await Reel.updateOne({ _id: reelId }, { $unset: { format: 1 } });

    const ids = async (query = "") =>
      (await json(await get(feed, `/api/reels${query}`))).data.reels.map(
        (r: { id: string }) => r.id,
      );
    expect((await ids()).sort()).toEqual([postId, reelId].sort());
    expect(await ids("?format=post")).toEqual([postId]);
    expect(await ids("?format=reel")).toEqual([reelId]);
    const reels = (await json(await get(feed, "/api/reels"))).data.reels;
    expect(reels.find((r: { id: string }) => r.id === postId).format).toBe("post");
    expect(reels.find((r: { id: string }) => r.id === reelId).format).toBe("reel");
  });

  it("gives every linked product its cart variant", async () => {
    const token = await member();
    await publish(token, PHOTO);
    const [first] = (await json(await get(feed, "/api/reels"))).data.reels;
    expect(first.products[0].variantId).toBe("gid://shopify/ProductVariant/monstera");
  });
});

describe("stories", () => {
  it("groups by author, oldest first, with your own group leading and viewed flags", async () => {
    const ada = await member();
    const bob = await member();
    const a1 = await publish(ada, { ...PHOTO, format: "story", caption: "first" });
    const a2 = await publish(ada, { ...PHOTO, format: "story", caption: "second" });
    await publish(bob, { ...PHOTO, format: "story" });

    const groups = (await json(await get(stories, "/api/reels/stories", bob))).data.groups;
    expect(groups).toHaveLength(2);
    expect(groups[0].mine).toBe(true);
    const adas = groups[1];
    expect(adas.items.map((i: { id: string }) => i.id)).toEqual([a1, a2]);
    expect(adas.allViewed).toBe(false);

    expect((await view(apiRequest(`/api/reels/${a1}/view`, "POST", { token: bob }))).status).toBe(
      204,
    );
    expect((await view(apiRequest(`/api/reels/${a1}/view`, "POST", { token: bob }))).status).toBe(
      204,
    );
    expect(await StoryView.countDocuments()).toBe(1);
    let again = (await json(await get(stories, "/api/reels/stories", bob))).data.groups[1];
    expect(again.items.map((i: { viewed: boolean }) => i.viewed)).toEqual([true, false]);
    await view(apiRequest(`/api/reels/${a2}/view`, "POST", { token: bob }));
    again = (await json(await get(stories, "/api/reels/stories", bob))).data.groups;
    // Fully watched groups move behind unwatched ones (here only the viewer's own is left ahead).
    expect(again.find((g: { mine: boolean }) => !g.mine).allViewed).toBe(true);
  });

  it("is public to guests, who just have nothing marked as watched", async () => {
    const ada = await member();
    await publish(ada, { ...PHOTO, format: "story" });
    const groups = (await json(await get(stories, "/api/reels/stories"))).data.groups;
    expect(groups).toHaveLength(1);
    expect(groups[0].items[0].viewed).toBe(false);
    expect(
      (await view(apiRequest("/api/reels/aaaaaaaaaaaaaaaaaaaaaaaa/view", "POST", {}))).status,
    ).toBe(401);
  });

  it("drops a story the moment its 24 hours are over", async () => {
    const ada = await member();
    const id = await publish(ada, { ...PHOTO, format: "story" });
    await Reel.updateOne({ _id: id }, { $set: { expiresAt: new Date(Date.now() - 1000) } });
    expect((await json(await get(stories, "/api/reels/stories"))).data.groups).toEqual([]);
  });

  it("hides a private account's stories from people it has not accepted", async () => {
    const ada = await member();
    const bob = await member();
    await publish(ada, { ...PHOTO, format: "story" });
    await privacyPut(
      apiRequest("/api/reels/privacy", "PUT", { token: ada, body: { isPrivate: true } }),
    );
    expect((await json(await get(stories, "/api/reels/stories", bob))).data.groups).toEqual([]);
    expect((await json(await get(stories, "/api/reels/stories", ada))).data.groups).toHaveLength(1);
  });
});

describe("saved collection", () => {
  it("needs an account and a same-origin request", async () => {
    expect((await get(saved, "/api/reels/saved")).status).toBe(401);
    const ada = await member();
    const id = await publish(ada, PHOTO);
    expect((await save(apiRequest(`/api/reels/${id}/save`, "POST", {}))).status).toBe(401);
    const res = await save(
      apiRequest(`/api/reels/${id}/save`, "POST", { token: ada, origin: "https://evil.example" }),
    );
    expect(res.status).toBe(403);
  });

  it("saves and unsaves idempotently and flags saved content", async () => {
    const ada = await member();
    const bob = await member();
    const id = await publish(ada, PHOTO);
    for (let i = 0; i < 2; i += 1) {
      expect(
        await json(await save(apiRequest(`/api/reels/${id}/save`, "POST", { token: bob }))),
      ).toEqual({
        data: { saved: true },
      });
    }
    expect(await ReelSave.countDocuments()).toBe(1);
    const dto = (await json(await get(feed, "/api/reels", bob))).data.reels[0];
    expect(dto.saved).toBe(true);
    expect((await json(await get(feed, "/api/reels", ada))).data.reels[0].saved).toBe(false);

    const list = (await json(await get(saved, "/api/reels/saved", bob))).data.reels;
    expect(list.map((r: { id: string }) => r.id)).toEqual([id]);
    expect((await json(await get(saved, "/api/reels/saved", ada))).data.reels).toEqual([]);

    await unsave(apiRequest(`/api/reels/${id}/save`, "DELETE", { token: bob }));
    await unsave(apiRequest(`/api/reels/${id}/save`, "DELETE", { token: bob }));
    expect((await json(await get(saved, "/api/reels/saved", bob))).data.reels).toEqual([]);
  });

  it("lists newest save first and leaves out expired or no-longer-visible content", async () => {
    const ada = await member();
    const bob = await member();
    const post = await publish(ada, PHOTO);
    const flick = await publish(ada, VIDEO);
    for (const id of [post, flick])
      await save(apiRequest(`/api/reels/${id}/save`, "POST", { token: bob }));
    let list = (await json(await get(saved, "/api/reels/saved", bob))).data.reels;
    expect(list.map((r: { id: string }) => r.id)).toEqual([flick, post]);

    await Reel.updateOne({ _id: flick }, { $set: { expiresAt: new Date(Date.now() - 1000) } });
    list = (await json(await get(saved, "/api/reels/saved", bob))).data.reels;
    expect(list.map((r: { id: string }) => r.id)).toEqual([post]);

    await privacyPut(
      apiRequest("/api/reels/privacy", "PUT", { token: ada, body: { isPrivate: true } }),
    );
    expect((await json(await get(saved, "/api/reels/saved", bob))).data.reels).toEqual([]);
  });

  it("cannot save what the person cannot see, and rejects a bad cursor", async () => {
    const ada = await member();
    const bob = await member();
    const id = await publish(ada, PHOTO);
    await privacyPut(
      apiRequest("/api/reels/privacy", "PUT", { token: ada, body: { isPrivate: true } }),
    );
    expect((await save(apiRequest(`/api/reels/${id}/save`, "POST", { token: bob }))).status).toBe(
      404,
    );
    expect((await get(saved, "/api/reels/saved?cursor=nope", bob)).status).toBe(400);
  });
});

describe("account deletion", () => {
  it("removes the person's saves and views and the saves of their own content", async () => {
    const ada = await member();
    const bob = await member();
    const id = await publish(ada, PHOTO);
    const story = await publish(ada, { ...PHOTO, format: "story" });
    await save(apiRequest(`/api/reels/${id}/save`, "POST", { token: bob }));
    await view(apiRequest(`/api/reels/${story}/view`, "POST", { token: bob }));
    const [adaUser, bobUser] = await User.find().sort({ _id: 1 });
    await eraseUserReels(String(bobUser!._id));
    expect(await ReelSave.countDocuments()).toBe(0);
    expect(await StoryView.countDocuments()).toBe(0);

    await save(apiRequest(`/api/reels/${id}/save`, "POST", { token: ada }));
    await eraseUserReels(String(adaUser!._id));
    expect(await ReelSave.countDocuments()).toBe(0);
  });
});

describe("watch history", () => {
  const watch = (token: string, id: string) =>
    view(apiRequest(`/api/reels/${id}/view`, "POST", { token }));
  const feedIds = async (token: string, query = "") =>
    (await json(await get(feed, `/api/reels${query}`, token))).data.reels.map(
      (r: { id: string }) => r.id,
    );

  it("never serves a watched Flick again, only new ones", async () => {
    const author = await member();
    const viewer = await member();
    const f1 = await publish(author, VIDEO);
    const f2 = await publish(author, VIDEO);
    expect(await feedIds(viewer, "?format=reel")).toEqual([f2, f1]);
    expect((await watch(viewer, f2)).status).toBe(204);
    expect(await feedIds(viewer, "?format=reel")).toEqual([f1]);
    await watch(viewer, f1);
    expect(await feedIds(viewer, "?format=reel")).toEqual([]);
    // Another person still gets both, and a new Flick arrives at the top for the first viewer.
    expect(await feedIds(author, "?format=reel")).toHaveLength(2);
    const f3 = await publish(author, VIDEO);
    expect(await feedIds(viewer, "?format=reel")).toEqual([f3]);
  });

  it("moves watched Frames behind the new ones without losing them, across pages", async () => {
    const author = await member();
    const other = await member();
    const viewer = await member();
    const ids: string[] = [];
    for (let i = 0; i < 6; i += 1) {
      ids.push(await publish(author, PHOTO));
      ids.push(await publish(other, PHOTO));
    }
    const newestFirst = [...ids].reverse();
    await watch(viewer, newestFirst[0] as string);
    await watch(viewer, newestFirst[1] as string);

    const first = (await json(await get(feed, "/api/reels?format=post", viewer))).data;
    expect(first.reels.map((r: { id: string }) => r.id)).toEqual(newestFirst.slice(2, 12));
    expect(first.nextCursor).not.toBeNull();
    const second = (
      await json(await get(feed, `/api/reels?format=post&cursor=${first.nextCursor}`, viewer))
    ).data;
    expect(second.reels.map((r: { id: string }) => r.id)).toEqual(newestFirst.slice(0, 2));
    expect(second.nextCursor).toBeNull();
  });

  it("puts watched Drops at the far end of the tray, your own first", async () => {
    const me = await member();
    const ada = await member();
    const cy = await member();
    const mine = await publish(me, { ...PHOTO, format: "story" });
    const adas = await publish(ada, { ...PHOTO, format: "story" });
    const cys = await publish(cy, { ...PHOTO, format: "story" });
    const order = async () =>
      (await json(await get(stories, "/api/reels/stories", me))).data.groups.map(
        (g: { items: { id: string }[] }) => g.items[0]?.id,
      );
    expect(await order()).toEqual([mine, cys, adas]);
    await watch(me, cys);
    expect(await order()).toEqual([mine, adas, cys]);
    expect(await ReelSeen.countDocuments()).toBe(0);
  });

  it("does not let failed uploads eat the daily quota, but caps unfinished ones", async () => {
    const token = await member();
    for (let i = 0; i < 5; i += 1) {
      expect((await create(apiRequest("/api/reels", "POST", { token, body: PHOTO }))).status).toBe(
        201,
      );
    }
    const blocked = await create(apiRequest("/api/reels", "POST", { token, body: PHOTO }));
    expect(blocked.status).toBe(429);
    expect((await json(blocked)).error.code).toBe("reel_upload_pending");
    await Reel.deleteMany({});
    // Posts that really went live still count towards the daily limit elsewhere; unfinished ones never did.
    expect((await create(apiRequest("/api/reels", "POST", { token, body: PHOTO }))).status).toBe(
      201,
    );
  });
});
