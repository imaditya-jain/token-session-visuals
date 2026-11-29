/**
 * Demo content for the Reels feature (development only).
 *
 *   FFMPEG_PATH=/path/to/ffmpeg node --env-file=.env scripts/seed-reels.ts           # dry run (default)
 *   FFMPEG_PATH=/path/to/ffmpeg node --env-file=.env scripts/seed-reels.ts --apply   # create the demo content
 *   node --env-file=.env scripts/seed-reels.ts --remove                              # delete exactly what this made
 *
 * Creates six demo authors (emails @demo.fernwood.invalid, no usable password) and realistic community content
 * built from the shop's own pictures: photo posts (Frames), short video reels (Flicks) and stories (Drops), each
 * tagged with a plant plus a matching care item, with likes, comments and follows between the authors. Files go to
 * the Supabase bucket under the authors' public handles. Demo stories and reels expire after 7 days (real ones after
 * 24 hours), so re-run --apply to refresh. Nothing real is touched: --remove deletes only demo authors and their content.
 *
 *   ... scripts/seed-reels.ts --apply --care-for you@example.com   # also gives YOUR account three plants with reminders
 *
 * Run it with `uvx --from imageio-ffmpeg python -c "import imageio_ffmpeg;print(imageio_ffmpeg.get_ffmpeg_exe())"` for FFMPEG_PATH
 * if ffmpeg is not installed.
 */
import { execFileSync } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { MongoClient, ObjectId } from "mongodb";

const apply = process.argv.includes("--apply");
const remove = process.argv.includes("--remove");
const DEMO_DOMAIN = "demo.fernwood.invalid";
const need = (name: string) => {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} is not set`);
  return value;
};

const supabase = need("SUPABASE_URL").replace(/\/+$/, "") + "/storage/v1";
const key = need("SUPABASE_SERVICE_ROLE_KEY");
const bucket = process.env["SUPABASE_REELS_BUCKET"]?.trim() || "reels";
const shopHost = need("SHOPIFY_STORE_URL")
  .replace(/^https?:\/\//, "")
  .replace(/\/.*$/, "");

const AUTHORS = [
  { firstName: "Meera", lastName: "Kulkarni" },
  { firstName: "Arjun", lastName: "Deshmukh" },
  { firstName: "Riya", lastName: "Patil" },
  { firstName: "Sana", lastName: "Sheikh" },
  { firstName: "Kabir", lastName: "Malhotra" },
  { firstName: "Ananya", lastName: "Iyer" },
];

const POSTS = [
  {
    caption:
      "Morning light on the balcony jungle. The monstera finally unfurled a new leaf this week.",
    topic: "home-planting",
    plant: "monstera",
  },
  {
    caption:
      "Little corner, big green energy. Fiddle leaf in the east window is thriving since I started rotating it.",
    topic: "home-planting",
    plant: "fiddle",
  },
  {
    caption: "Weekend garden refresh: new terracotta pots, fresh mix and a lot of repotting.",
    topic: "gardening",
  },
  {
    caption:
      "Layering textures for a small courtyard in Nagpur. Everything here survives the summer heat.",
    topic: "landscaping",
    plant: "bird",
  },
  { caption: "My shelf is officially full. Zero regrets.", topic: "home-planting", plant: "zz" },
  {
    caption: "Watering day ritual: slow pour, let it drain, never leave it standing in the saucer.",
    topic: "gardening",
  },
  {
    caption:
      "Peace lily in the bedroom. It tells me when it is thirsty, the most honest plant I own.",
    topic: "home-planting",
    plant: "peace lily",
  },
  {
    caption: "Succulent tray on the sunny sill. Gritty mix and patience, that is the whole secret.",
    topic: "gardening",
    plant: "echeveria",
  },
  {
    caption: "Before and after: a bare verandah turned into a calm green corner.",
    topic: "landscaping",
  },
  {
    caption: "Snake plants in the hallway where nothing else grows. Low light, no fuss.",
    topic: "home-planting",
    plant: "snake",
  },
] as const;

/** Shapes cycled through the demo posts so the feed shows every supported ratio. */
const SHAPES = ["original", "square", "wide", "original", "square", "tall"] as const;

const REELS = [
  { caption: "Slow walk through the plant corner.", topic: "home-planting", seconds: 8 },
  { caption: "Garden bed makeover in 8 seconds.", topic: "gardening", seconds: 8 },
  { caption: "Courtyard greens, golden hour.", topic: "landscaping", seconds: 8 },
  { caption: "Repotting day, start to finish.", topic: "gardening", seconds: 8 },
] as const;

/** Drops: short-lived stories, mostly photos with a couple of videos. */
const STORIES = [
  { caption: "Just watered everything", topic: "gardening", video: false },
  { caption: "New arrival from Fernwood", topic: "home-planting", video: false },
  { caption: "Golden hour on the balcony", topic: "home-planting", video: true },
  { caption: "Courtyard progress", topic: "landscaping", video: false },
  { caption: "Fresh soil, fresh start", topic: "gardening", video: false },
  { caption: "Morning check-in with the ferns", topic: "home-planting", video: true },
  { caption: "Shelf update", topic: "home-planting", video: false },
] as const;

const COMMENTS = [
  "This is gorgeous!",
  "Love the pot, where is it from?",
  "How often do you water this one?",
  "Mine never looks this healthy 😅",
  "Saving this for my balcony.",
  "The light in this shot is perfect.",
  "Great combination, adding both to my cart.",
  "Which window does it sit in?",
  "So fresh and calm. Beautiful work!",
  "Did the leaves take long to recover after repotting?",
] as const;

type Product = {
  handle: string;
  title: string;
  image: string;
  kind: "plant" | "extra";
  type: string;
};

async function shopProducts(): Promise<Product[]> {
  const response = await fetch(`https://${shopHost}/api/2025-10/graphql.json`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Shopify-Storefront-Access-Token": need("SHOPIFY_STOREFRONT_API_ACCESS_TOKEN"),
    },
    body: JSON.stringify({
      query: `{ products(first: 100, sortKey: BEST_SELLING) { nodes { handle title productType availableForSale featuredImage { url } } } }`,
    }),
  });
  const body = (await response.json()) as {
    data?: {
      products: {
        nodes: {
          handle: string;
          title: string;
          productType: string;
          availableForSale: boolean;
          featuredImage: { url: string } | null;
        }[];
      };
    };
  };
  return (body.data?.products.nodes ?? [])
    .filter((p) => p.availableForSale && p.featuredImage)
    .map((p) => ({
      handle: p.handle,
      title: p.title,
      image: p.featuredImage?.url ?? "",
      kind: /house plants|succulents|cact/i.test(p.productType)
        ? ("plant" as const)
        : ("extra" as const),
      type: p.productType,
    }));
}

async function upload(path: string, file: Buffer, contentType: string): Promise<void> {
  const sign = await fetch(`${supabase}/object/upload/sign/${bucket}/${path}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, apikey: key, "Content-Type": "application/json" },
    body: "{}",
  });
  const signed = (await sign.json()) as { token?: string; url?: string };
  const token = signed.token ?? new URL(signed.url ?? "", "https://x").searchParams.get("token");
  if (!sign.ok || !token) throw new Error(`Could not sign an upload (${sign.status})`);
  const put = await fetch(
    `${supabase}/object/upload/sign/${bucket}/${path}?token=${encodeURIComponent(token)}`,
    {
      method: "PUT",
      headers: { "Content-Type": contentType },
      body: new Uint8Array(file),
    },
  );
  if (!put.ok) throw new Error(`Upload failed (${put.status})`);
}

async function removeFiles(paths: string[]): Promise<void> {
  if (paths.length === 0) return;
  await fetch(`${supabase}/object/${bucket}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${key}`, apikey: key, "Content-Type": "application/json" },
    body: JSON.stringify({ prefixes: paths }),
  });
}

function dimensions(ffmpeg: string, file: string): { width: number; height: number } {
  let text = "";
  try {
    execFileSync(ffmpeg, ["-i", file], { stdio: ["ignore", "ignore", "pipe"], encoding: "utf8" });
  } catch (error) {
    text = String((error as { stderr?: unknown }).stderr ?? "");
  }
  const match = /, (\d{2,5})x(\d{2,5})/.exec(text);
  return { width: Number(match?.[1] ?? 1080), height: Number(match?.[2] ?? 1350) };
}

/** Crops a picture to one of the supported shapes and returns the new file and its width / height. */
function shaped(
  ffmpeg: string,
  file: string,
  shape: (typeof SHAPES)[number],
  out: string,
): { file: string; ratio: number } {
  const { width, height } = dimensions(ffmpeg, file);
  if (shape === "original") return { file, ratio: width / height };
  const crop =
    shape === "square"
      ? "crop='min(iw,ih)':'min(iw,ih)'"
      : shape === "wide"
        ? "crop=iw:'min(ih,iw*9/16)'"
        : "crop='min(iw,ih*7/11)':'min(ih,iw*11/7)'";
  execFileSync(ffmpeg, ["-y", "-i", file, "-vf", crop, "-q:v", "3", out], { stdio: "ignore" });
  const made = dimensions(ffmpeg, out);
  return { file: out, ratio: made.width / made.height };
}

const careFor = (() => {
  const at = process.argv.indexOf("--care-for");
  return at >= 0 ? (process.argv[at + 1] ?? "").trim().toLowerCase() : "";
})();

const mongo = new MongoClient(need("MONGODB_URI"));
await mongo.connect();
const db = mongo.db(process.env["MONGODB_DB_NAME"] ?? "fernwood");
const users = db.collection("users");
const profiles = db.collection("reelprofiles");
const reels = db.collection("reels");
const likes = db.collection("reellikes");
const comments = db.collection("reelcomments");
const follows = db.collection("follows");
const careplants = db.collection("careplants");

/** General horticulture only, no sources (the plan shows "general guidance"): nothing here claims a citation. */
const CARE_DEMO = [
  {
    commonName: "Monstera deliciosa",
    scientificName: "Monstera deliciosa",
    nickname: "Living room Monstera",
    waterEveryDays: 7,
    feedEveryDays: 30,
    wateredDaysAgo: 5,
    fedDaysAgo: 12,
    advice: {
      light: "Bright, indirect light; direct midday sun can scorch the leaves.",
      humidity: "Average home humidity is fine; wipe the leaves to keep them glossy.",
      waterHow:
        "Water when the top 5 cm of soil is dry, usually about weekly in the growing season.",
      feedHow: "A balanced liquid feed once a month from spring to late summer.",
      winterNote: "Water less often in winter and stop feeding.",
      repot: "Repot every two years in spring.",
      petSafety: "Mildly toxic if chewed; keep away from cats, dogs and children.",
    },
  },
  {
    commonName: "Snake plant",
    scientificName: "Dracaena trifasciata",
    nickname: "Hallway snake plant",
    waterEveryDays: 14,
    feedEveryDays: null,
    wateredDaysAgo: 15,
    fedDaysAgo: null,
    advice: {
      light: "Tolerates low light and grows steadily in bright, indirect light.",
      humidity: "Normal household air is fine.",
      waterHow:
        "Let the soil dry out completely between waterings, roughly every two to three weeks.",
      feedHow: "Feed lightly two or three times during spring and summer.",
      winterNote: "Water even less in winter.",
      repot: "Rarely needs repotting; every few years.",
      petSafety: "Mildly toxic to pets if eaten.",
    },
  },
  {
    commonName: "Peace lily",
    scientificName: "Spathiphyllum",
    nickname: "Bedroom peace lily",
    waterEveryDays: 5,
    feedEveryDays: 45,
    wateredDaysAgo: 2,
    fedDaysAgo: 20,
    advice: {
      light: "Medium, indirect light; flowers best in a bright room without direct sun.",
      humidity: "Enjoys humidity; a bathroom or pebble tray helps.",
      waterHow:
        "Keep the soil lightly moist; the leaves droop when it is thirsty and recover after a drink.",
      feedHow: "Feed every four to six weeks in spring and summer.",
      winterNote: "Reduce watering slightly in winter.",
      repot: "Repot when roots fill the pot, in spring.",
      petSafety: "Toxic to cats, dogs and people if eaten.",
    },
  },
] as const;

try {
  const existing = await users
    .find({ email: { $regex: `@${DEMO_DOMAIN.replace(/\./g, "\\.")}$` } })
    .toArray();
  const ids = existing.map((u) => u._id);

  const wipeContent = async () => {
    const mine = await reels.find({ userId: { $in: ids } }).toArray();
    const reelIds = mine.map((r) => r._id);
    await removeFiles(mine.map((r) => r["storagePath"] as string));
    await Promise.all([
      reels.deleteMany({ userId: { $in: ids } }),
      likes.deleteMany({ $or: [{ reelId: { $in: reelIds } }, { userId: { $in: ids } }] }),
      comments.deleteMany({ $or: [{ reelId: { $in: reelIds } }, { userId: { $in: ids } }] }),
      follows.deleteMany({ $or: [{ followerId: { $in: ids } }, { followeeId: { $in: ids } }] }),
      careplants.deleteMany({ seededDemo: true }),
    ]);
    return mine.length;
  };

  if (remove) {
    const count = await wipeContent();
    console.log(
      `Removed ${count} demo reels and ${existing.length} demo authors (plus their likes, comments, follows and demo care plants).`,
    );
    await profiles.deleteMany({ userId: { $in: ids } });
    await users.deleteMany({ _id: { $in: ids } });
  } else {
    const products = await shopProducts();
    const plants = products.filter((p) => p.kind === "plant");
    // Care items a gardener would pair with a plant: pots, tools, seeds, feeds and sprays. Gifts, bouquets and services are left out.
    const extras = products.filter(
      (p) => p.kind === "extra" && /pots|tools|seeds|care|fertili/i.test(p.type),
    );
    console.log(
      `Shop pictures available: ${products.length} (${plants.length} plants, ${extras.length} care/pots/tools)`,
    );
    if (plants.length < 3 || products.length < 4)
      throw new Error("The shop has too few products with pictures to build demo content.");
    console.log(
      `Plan: ${AUTHORS.length} demo authors, ${POSTS.length} Frames, ${REELS.length} Flicks, ${STORIES.length} Drops, likes, comments and follows${careFor ? `, 3 care plants for ${careFor}` : ""}. ${apply ? "" : "(dry run: nothing written)"}`,
    );
    if (apply) {
      const ffmpeg = need("FFMPEG_PATH");
      const work = join(tmpdir(), `fernwood-demo-${randomUUID()}`);
      mkdirSync(work, { recursive: true });

      // Start clean so re-running never piles up duplicates.
      await wipeContent();

      const authors: { userId: ObjectId; key: string }[] = [];
      for (const [index, name] of AUTHORS.entries()) {
        const email = `demo-${index + 1}@${DEMO_DOMAIN}`;
        const found = await users.findOne({ email });
        const userId = found?._id ?? new ObjectId();
        if (!found) {
          await users.insertOne({
            _id: userId,
            email,
            firstName: name.firstName,
            lastName: name.lastName,
            // Not a valid password hash: nobody can sign in as a demo author.
            passwordHash: "!",
            role: "customer",
            sessions: [],
            acceptsMarketing: false,
            emailVerifiedAt: new Date(),
            createdAt: new Date(),
            updatedAt: new Date(),
          });
        }
        const profile = await profiles.findOne({ userId });
        const publicId =
          (profile?.["publicId"] as string | undefined) ?? randomBytes(8).toString("hex");
        if (!profile)
          await profiles.insertOne({ userId, publicId, isPrivate: false, createdAt: new Date() });
        authors.push({ userId, key: publicId });
      }

      // Plant pictures first (they make the best posts), then pots and tools for variety.
      const pool = [...plants, ...extras].slice(0, 14);
      const plantIndex = (keyword: string | undefined) =>
        keyword ? pool.findIndex((p) => p.title.toLowerCase().includes(keyword)) : -1;
      const pictures: string[] = [];
      for (const [i, product] of pool.entries()) {
        const response = await fetch(
          `${product.image}${product.image.includes("?") ? "&" : "?"}width=1080`,
        );
        const file = join(work, `p${i}.jpg`);
        const { writeFileSync } = await import("node:fs");
        writeFileSync(file, Buffer.from(await response.arrayBuffer()));
        pictures.push(file);
      }

      const now = new Date();
      const made: { id: ObjectId; authorIndex: number; format: "post" | "reel" | "story" }[] = [];
      const insert = async (
        n: number,
        format: "post" | "reel" | "story",
        kind: "image" | "video",
        file: string,
        meta: { caption: string; topic: string; plant?: string },
        extra: Record<string, unknown>,
        aspectRatio: number,
        minutesAgo: number,
      ) => {
        const authorIndex = n % authors.length;
        const author = authors[authorIndex] as { userId: ObjectId; key: string };
        const ext = kind === "image" ? "jpg" : "mp4";
        const path = `${author.key}/${randomUUID()}.${ext}`;
        const bytes = readFileSync(file);
        await upload(path, bytes, kind === "image" ? "image/jpeg" : "video/mp4");
        // One plant and one matching care item, so every post can sell something sensible.
        const featured = plantIndex(meta.plant);
        const linked = [
          featured >= 0 ? pool[featured]?.handle : plants[n % plants.length]?.handle,
          extras[n % Math.max(1, extras.length)]?.handle,
        ].flatMap((h) => (h ? [h] : []));
        const inserted = await reels.insertOne({
          userId: author.userId,
          kind,
          format,
          storagePath: path,
          contentType: kind === "image" ? "image/jpeg" : "video/mp4",
          sizeBytes: statSync(file).size,
          caption: meta.caption,
          topic: meta.topic,
          productHandles: [...new Set(linked)],
          status: "approved",
          likeCount: 0,
          commentCount: 0,
          reportCount: 0,
          aspectRatio,
          createdAt: new Date(now.getTime() - minutesAgo * 60_000),
          approvedAt: now,
          ...extra,
        });
        made.push({ id: inserted.insertedId, authorIndex, format });
        console.log(`  ${format} ${kind} ${path} (${(bytes.length / 1024).toFixed(0)} KB)`);
      };

      const inAWeek = new Date(now.getTime() + 7 * 24 * 3600_000);
      const pic = (i: number) => pictures[i % pictures.length] as string;

      for (const [n, post] of POSTS.entries()) {
        const at = plantIndex("plant" in post ? post.plant : undefined);
        const picture = shaped(
          ffmpeg,
          pic(at >= 0 ? at : n),
          SHAPES[n % SHAPES.length] ?? "original",
          join(work, `s${n}.jpg`),
        );
        await insert(n, "post", "image", picture.file, post, {}, picture.ratio, 25 + n * 95);
      }
      const clip = (source: string, out: string, seconds: number) =>
        // A slow push-in on the picture, vertical 720x1280, H.264, well under the 20 MB limit.
        execFileSync(
          ffmpeg,
          [
            "-y",
            "-loop",
            "1",
            "-i",
            source,
            "-t",
            String(seconds),
            "-vf",
            `scale=1440:2560:force_original_aspect_ratio=increase,crop=1440:2560,zoompan=z='min(zoom+0.0012,1.25)':d=${seconds * 25}:s=720x1280:fps=25,format=yuv420p`,
            "-c:v",
            "libx264",
            "-preset",
            "veryfast",
            "-crf",
            "30",
            "-movflags",
            "+faststart",
            "-an",
            out,
          ],
          { stdio: "ignore" },
        );
      for (const [n, reel] of REELS.entries()) {
        const out = join(work, `r${n}.mp4`);
        clip(pic(n + 2), out, reel.seconds);
        const flickPlant = pool[(n + 2) % pictures.length]?.title.toLowerCase();
        await insert(
          n + POSTS.length,
          "reel",
          "video",
          out,
          { ...reel, ...(flickPlant ? { plant: flickPlant } : {}) },
          { durationMs: reel.seconds * 1000, expiresAt: inAWeek },
          9 / 16,
          40 + n * 130,
        );
      }
      for (const [n, story] of STORIES.entries()) {
        const at = n + POSTS.length + REELS.length;
        const storyPlant =
          pool[(story.video ? n + 5 : n + 4) % pictures.length]?.title.toLowerCase();
        const tagged = { ...story, ...(storyPlant ? { plant: storyPlant } : {}) };
        if (story.video) {
          const out = join(work, `d${n}.mp4`);
          clip(pic(n + 5), out, 6);
          await insert(
            at,
            "story",
            "video",
            out,
            tagged,
            { durationMs: 6000, expiresAt: inAWeek },
            9 / 16,
            10 + n * 35,
          );
        } else {
          const picture = shaped(
            ffmpeg,
            pic(n + 4),
            n % 2 === 0 ? "tall" : "original",
            join(work, `ds${n}.jpg`),
          );
          await insert(
            at,
            "story",
            "image",
            picture.file,
            tagged,
            { expiresAt: inAWeek },
            picture.ratio,
            10 + n * 35,
          );
        }
      }

      // Likes, comments and follows between the demo authors, so counts and threads look lived-in.
      let likeTotal = 0;
      let commentTotal = 0;
      for (const [index, item] of made.entries()) {
        const others = authors.map((a, i) => ({ a, i })).filter(({ i }) => i !== item.authorIndex);
        const likers = others.filter(({ i }) => (i + index) % 3 !== 0);
        for (const { a, i } of likers) {
          await likes.insertOne({
            reelId: item.id,
            userId: a.userId,
            createdAt: new Date(now.getTime() - (index * 17 + i * 5) * 60_000),
          });
        }
        // Stories get likes only; posts and flicks also get a short thread.
        const talkers =
          item.format === "story"
            ? []
            : others.filter(({ i }) => (i + index) % 2 === 0).slice(0, 3);
        for (const [c, { a }] of talkers.entries()) {
          await comments.insertOne({
            reelId: item.id,
            userId: a.userId,
            text: COMMENTS[(index * 3 + c) % COMMENTS.length] as string,
            createdAt: new Date(now.getTime() - (index * 11 + c * 7) * 60_000),
          });
        }
        likeTotal += likers.length;
        commentTotal += talkers.length;
        // A realistic public count: a few hundred views' worth of likes on top of the demo authors' own.
        await reels.updateOne(
          { _id: item.id },
          {
            $set: {
              likeCount: likers.length + 6 + ((index * 37) % 120),
              commentCount: talkers.length,
            },
          },
        );
      }
      let followTotal = 0;
      for (const [i, follower] of authors.entries()) {
        for (const step of [1, 2, 4]) {
          const followee = authors[(i + step) % authors.length];
          if (!followee || followee.userId.equals(follower.userId)) continue;
          await follows.updateOne(
            { followerId: follower.userId, followeeId: followee.userId },
            {
              $setOnInsert: {
                status: "accepted",
                createdAt: new Date(now.getTime() - 3 * 24 * 3600_000),
              },
            },
            { upsert: true },
          );
          followTotal += 1;
        }
      }
      console.log(`  ${likeTotal} likes, ${commentTotal} comments, ${followTotal} follows`);

      if (careFor) {
        const owner = await users.findOne({ email: careFor });
        if (!owner)
          throw new Error(
            `No account with the email ${careFor}. Register in the app or website first.`,
          );
        await careplants.deleteMany({ userId: owner._id, seededDemo: true });
        const day = 24 * 3600_000;
        const careHandles = extras.map((p) => p.handle).slice(0, 2);
        for (const plant of CARE_DEMO) {
          await careplants.insertOne({
            seededDemo: true,
            userId: owner._id,
            commonName: plant.commonName,
            scientificName: plant.scientificName,
            nickname: plant.nickname,
            advice: plant.advice,
            waterEveryDays: plant.waterEveryDays,
            feedEveryDays: plant.feedEveryDays,
            lastWatered: new Date(now.getTime() - plant.wateredDaysAgo * day),
            lastFed:
              plant.fedDaysAgo === null ? null : new Date(now.getTime() - plant.fedDaysAgo * day),
            sources: [],
            products: careHandles.map((handle) => ({ handle, reason: "Helps this plant thrive." })),
            createdAt: now,
          });
        }
        console.log(`  3 care plants added to ${careFor}`);
      }
      rmSync(work, { recursive: true, force: true });
      console.log(
        "Done. Demo stories and reels expire after 7 days; re-run --apply to refresh, --remove to delete.",
      );
    }
  }
} finally {
  await mongo.close();
}
