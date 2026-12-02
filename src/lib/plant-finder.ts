import type { Product } from "@/lib/types";

/**
 * The Plant Finder's matching. It uses only what the catalogue really says about a plant: the light it likes, its
 * size, its price, whether it is in stock and its category. Nothing here is invented (no "easy care" or "pet safe"
 * claims, which the catalogue does not hold), so every reason shown to a shopper can be traced to the product page.
 */

export const LIGHT_STEPS = [
  { id: "low", label: "A dim corner", hint: "Little daylight, away from the window" },
  { id: "medium", label: "Some daylight", hint: "A bright room, a few steps from the window" },
  { id: "bright", label: "A bright window", hint: "Lots of light, no harsh midday sun" },
  { id: "sun", label: "A sunny spot", hint: "Direct sun for part of the day" },
] as const;
export type LightId = (typeof LIGHT_STEPS)[number]["id"];

export const SIZE_STEPS = [
  { id: "small", label: "On a shelf or desk", hint: "Compact, up to about 10 in" },
  { id: "medium", label: "On a table or sideboard", hint: "Mid-sized, up to about 26 in" },
  { id: "large", label: "On the floor", hint: "A statement plant, taller than 26 in" },
] as const;
export type SizeId = (typeof SIZE_STEPS)[number]["id"];

export const BUDGET_STEPS = [
  { id: "starter", label: "Up to $25", cap: 25 },
  { id: "mid", label: "Up to $50", cap: 50 },
  { id: "premium", label: "Up to $90", cap: 90 },
  { id: "any", label: "No limit", cap: Number.POSITIVE_INFINITY },
] as const;
export type BudgetId = (typeof BUDGET_STEPS)[number]["id"];

export type Answers = { light: LightId; size: SizeId; budget: BudgetId };

/** What the finder needs of a product; small, so the whole list can travel to the browser. */
export type FinderPlant = Pick<
  Product,
  "id" | "slug" | "name" | "category" | "price" | "image" | "light" | "size" | "inStock"
>;

const NON_PLANT = /bouquet|pot|planter|seed|tool|gift|accessor|soil|fertili[sz]er|card/i;
export const isPlant = (product: Pick<Product, "category">): boolean =>
  !NON_PLANT.test(product.category);

const LIGHT_ORDER: readonly LightId[] = ["low", "medium", "bright", "sun"];

/** The range of light levels (inclusive, as positions 0-3) a plant's care text says it is happy with, or null if it says nothing. */
export function lightRange(text: string): [number, number] | null {
  const t = text.toLowerCase();
  if (/low to bright/.test(t)) return [0, 2];
  if (/full sun/.test(t)) return [3, 3];
  // `\b` so that "indirect" is not read as "direct".
  if (/\bdirect/.test(t)) return [2, 3];
  if (/low/.test(t)) return [0, 1];
  if (/bright/.test(t)) return [2, 2];
  if (/medium|soft/.test(t)) return [1, 2];
  return null;
}

/** The tallest/widest measurement in a size text such as `24" — 34" tall` or `6" — 10" across`, in inches. */
export function sizeMax(text: string): number | null {
  const numbers = [...text.matchAll(/(\d+(?:\.\d+)?)\s*(?:"|in\b|inch)/gi)].map((m) =>
    Number(m[1]),
  );
  return numbers.length > 0 ? Math.max(...numbers) : null;
}

export function sizeBucket(text: string): SizeId | null {
  const max = sizeMax(text);
  if (max === null) return null;
  return max <= 10 ? "small" : max <= 26 ? "medium" : "large";
}

export type Reason = { id: "light" | "size" | "budget" | "liked"; text: string };
export type Match<T extends FinderPlant = FinderPlant> = {
  plant: T;
  score: number;
  reasons: Reason[];
};

const SIZE_ORDER: readonly SizeId[] = ["small", "medium", "large"];

/** Steps between the light a plant wants and the light the shopper has (0 = suits); null when the catalogue doesn't say. */
function lightDistance(plant: FinderPlant, answers: Answers): number | null {
  const range = lightRange(plant.light);
  if (!range) return null;
  const want = LIGHT_ORDER.indexOf(answers.light);
  return want < range[0] ? range[0] - want : want > range[1] ? want - range[1] : 0;
}

/** True when the plant would struggle in the shopper's light (two or more steps away). */
const wrongLight = (plant: FinderPlant, answers: Answers) =>
  (lightDistance(plant, answers) ?? 0) >= 2;

/** How well a plant fits what the shopper told us about their space (higher is better). */
function fit(plant: FinderPlant, answers: Answers): { score: number; reasons: Reason[] } {
  let score = 0;
  const reasons: Reason[] = [];

  const distance = lightDistance(plant, answers);
  if (distance !== null) {
    if (distance === 0) {
      score += 3;
      reasons.push({ id: "light", text: `Happy in ${plant.light.toLowerCase()}` });
    } else if (distance === 1) score += 1;
    else score -= 4;
  }

  const bucket = sizeBucket(plant.size);
  if (bucket) {
    const gap = Math.abs(SIZE_ORDER.indexOf(bucket) - SIZE_ORDER.indexOf(answers.size));
    if (gap === 0) {
      score += 2;
      reasons.push({ id: "size", text: `Fits your space (${plant.size})` });
    } else if (gap === 2) score -= 2;
  }

  const cap = BUDGET_STEPS.find((b) => b.id === answers.budget)?.cap ?? Number.POSITIVE_INFINITY;
  if (plant.price <= cap) {
    score += 1;
    if (Number.isFinite(cap)) reasons.push({ id: "budget", text: "Within your budget" });
  } else score -= 3;

  return { score, reasons };
}

/** The plants worth showing as swipe cards: those that suit the space best, a few of each kind. */
export function buildDeck<T extends FinderPlant>(plants: T[], answers: Answers, size = 8): T[] {
  const ranked = plants
    .filter(isPlant)
    .map((plant, index) => ({
      plant,
      index,
      score: fit(plant, answers).score + (plant.inStock ? 0 : -5),
    }))
    .sort((a, b) => b.score - a.score || a.index - b.index);
  const byCategory = new Map<string, typeof ranked>();
  for (const entry of ranked) {
    const list = byCategory.get(entry.plant.category) ?? [];
    list.push(entry);
    byCategory.set(entry.plant.category, list);
  }
  // Take turns between categories so the cards aren't all the same kind of plant.
  const deck: T[] = [];
  const lists = [...byCategory.values()];
  for (let round = 0; deck.length < size && lists.some((list) => round < list.length); round++) {
    for (const list of lists) {
      const entry = list[round];
      if (entry && deck.length < size) deck.push(entry.plant);
    }
  }
  return deck;
}

/**
 * What a shopper's swipes say about their taste. Every plant has a few features (its kind, its size, the light it likes,
 * its price band). For each feature the profile keeps how often it was swiped and how often it was liked, newer swipes
 * counting a little more. A feature's "lean" is its like rate pulled towards 50/50 by a prior of PRIOR pseudo-swipes
 * (Bayesian smoothing, a Beta(1,1) prior): one like is a hint, five likes are a pattern, and a feature never seen is
 * neutral. A plant's affinity is the weighted mean lean of its own features, so it stays between -1 and 1 however many
 * cards were swiped. Only catalogue facts are used, so the profile never claims anything the product page doesn't.
 */
export type Taste = ReadonlyMap<string, { like: number; seen: number }>;

/** Weight of each kind of feature: the kind of plant says the most about taste, the price band the least. */
const FEATURE_WEIGHT = { cat: 1.5, size: 1, light: 0.6, price: 0.5 } as const;
/** Each older swipe counts this much less than the one after it. */
const RECENCY = 0.88;
/** Pseudo-swipes (half liked, half passed) every feature starts with. */
const PRIOR = 2;
/** How much a fully confident taste (affinity 1) is worth against the space fit. */
const TASTE_WEIGHT = { deck: 5, explore: 1, rank: 3 } as const;
/** Score taken off a card whose light is clearly wrong for the space (two or more steps away). */
const WRONG_LIGHT = 6;

/** Cheap, middle or dear compared with the rest of the catalogue; null when every plant costs the same (no signal). */
const priceBand = (
  plant: FinderPlant,
  prices: readonly number[],
): "low" | "mid" | "high" | null => {
  const sorted = [...prices].sort((a, b) => a - b);
  if (sorted.length < 3 || sorted[0] === sorted[sorted.length - 1]) return null;
  const at = (q: number) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))] ?? 0;
  return plant.price <= at(1 / 3) ? "low" : plant.price <= at(2 / 3) ? "mid" : "high";
};

function featuresOf(
  plant: FinderPlant,
  prices: readonly number[],
): { key: string; weight: number }[] {
  const features: { key: string; weight: number }[] = [
    { key: `cat:${plant.category}`, weight: FEATURE_WEIGHT.cat },
  ];
  const size = sizeBucket(plant.size);
  if (size) features.push({ key: `size:${size}`, weight: FEATURE_WEIGHT.size });
  const range = lightRange(plant.light);
  if (range) {
    // The light weight is shared across the levels a plant accepts, so a tolerant plant doesn't count light several times.
    const levels = range[1] - range[0] + 1;
    for (let level = range[0]; level <= range[1]; level++)
      features.push({ key: `light:${level}`, weight: FEATURE_WEIGHT.light / levels });
  }
  const band = priceBand(plant, prices);
  if (band) features.push({ key: `price:${band}`, weight: FEATURE_WEIGHT.price });
  return features;
}

/** Builds the profile from the swipes so far, oldest first. */
export function tasteProfile(
  swipes: readonly { plant: FinderPlant; verdict: "like" | "pass" }[],
  pool: readonly FinderPlant[],
): Taste {
  const prices = pool.map((p) => p.price);
  const counts = new Map<string, { like: number; seen: number }>();
  swipes.forEach((swipe, i) => {
    const recency = RECENCY ** (swipes.length - 1 - i);
    for (const f of featuresOf(swipe.plant, prices)) {
      const entry = counts.get(f.key) ?? { like: 0, seen: 0 };
      entry.seen += recency;
      if (swipe.verdict === "like") entry.like += recency;
      counts.set(f.key, entry);
    }
  });
  return counts;
}

/** How much the profile likes a plant, from -1 (keeps passing this kind) to 1 (keeps liking it); 0 = no idea yet. */
export function affinity(plant: FinderPlant, taste: Taste, pool: readonly FinderPlant[]): number {
  const prices = pool.map((p) => p.price);
  let lean = 0;
  let total = 0;
  for (const f of featuresOf(plant, prices)) {
    const entry = taste.get(f.key);
    const rate = entry ? (entry.like + PRIOR / 2) / (entry.seen + PRIOR) : 0.5;
    lean += f.weight * (rate - 0.5);
    total += f.weight;
  }
  return total === 0 ? 0 : (2 * lean) / total;
}

/**
 * Re-picks the cards that have not been shown yet, so the deck follows the swipes: after likes it offers more of that
 * kind, after passes it steers away from it, and it keeps trying something different now and then so the shopper can
 * still discover what they didn't know they liked. Plants that would struggle in the shopper's light, and sold-out
 * ones, only appear when nothing better is left.
 *
 * `deck` is the deck so far and `verdicts` the answers to its first cards. The cards already decided and the next
 * `keep` ones stay exactly as they are (what is on screen never changes under the shopper's thumb); everything after
 * that is chosen again from `pool`, the whole catalogue, to a total of `size` cards.
 */
export function adaptDeck<T extends FinderPlant>(
  pool: readonly T[],
  answers: Answers,
  deck: readonly T[],
  verdicts: readonly ("like" | "pass")[],
  size = 8,
  keep = 2,
): T[] {
  const fixed = deck.slice(0, Math.min(deck.length, verdicts.length + keep));
  const taken = new Set(fixed.map((p) => p.id));
  const eligible = pool.filter(isPlant);
  const taste = tasteProfile(
    verdicts.map((verdict, i) => ({ plant: deck[i] as T, verdict })),
    eligible,
  );
  const shownCategories = new Map<string, number>();
  for (const plant of fixed)
    shownCategories.set(plant.category, (shownCategories.get(plant.category) ?? 0) + 1);

  const tail: T[] = [];
  const candidates = eligible.filter((p) => !taken.has(p.id));
  while (fixed.length + tail.length < size && candidates.length > 0) {
    const position = fixed.length + tail.length;
    // Every third card is a deliberate detour into a kind the shopper has seen least, so the deck never narrows too fast.
    const explore = verdicts.length >= 2 && position % 3 === 2;
    let best = -1;
    let bestScore = Number.NEGATIVE_INFINITY;
    candidates.forEach((plant, i) => {
      const seen = shownCategories.get(plant.category) ?? 0;
      let score = fit(plant, answers).score * 0.6 + (plant.inStock ? 0 : -WRONG_LIGHT - 2);
      if (wrongLight(plant, answers)) score -= WRONG_LIGHT;
      const liking = affinity(plant, taste, eligible);
      score += explore
        ? Math.max(0, liking) * TASTE_WEIGHT.explore - seen * 2.5
        : liking * TASTE_WEIGHT.deck;
      // Not the same kind several times in a row.
      score -= seen * 0.8;
      if (score > bestScore) {
        bestScore = score;
        best = i;
      }
    });
    const [chosen] = candidates.splice(best, 1);
    if (!chosen) break;
    tail.push(chosen);
    shownCategories.set(chosen.category, (shownCategories.get(chosen.category) ?? 0) + 1);
  }
  return [...fixed, ...tail];
}

/** How alike two plants are, from catalogue facts only: same kind, overlapping light, same size (0 to 3). */
function similarity(a: FinderPlant, b: FinderPlant): number {
  let s = 0;
  if (a.category === b.category) s += 1.5;
  const ra = lightRange(a.light);
  const rb = lightRange(b.light);
  if (ra && rb && ra[0] <= rb[1] && rb[0] <= ra[1]) s += 0.75;
  const sa = sizeBucket(a.size);
  if (sa && sa === sizeBucket(b.size)) s += 0.75;
  return s;
}

/**
 * Ranks the plants for the answers and the swipes. The score is the space fit, plus a bonus for a plant that was
 * liked, its closeness to the most similar liked plant (minus half its closeness to the most similar passed one) and
 * the learned taste. Results come in tiers, so a plant is only recommended over a better-placed one when nothing else
 * is left: plants that suit the light come first, then ones that would struggle in it, then plants that were passed,
 * and sold-out plants last.
 */
export function rankPlants<T extends FinderPlant>(
  plants: T[],
  answers: Answers,
  liked: readonly string[],
  passed: readonly string[],
  limit = 3,
): Match<T>[] {
  const eligible = plants.filter(isPlant);
  const likedPlants = eligible.filter((p) => liked.includes(p.id));
  const passedPlants = eligible.filter((p) => passed.includes(p.id));

  const taste = tasteProfile(
    [
      ...likedPlants.map((plant) => ({ plant, verdict: "like" as const })),
      ...passedPlants.map((plant) => ({ plant, verdict: "pass" as const })),
    ],
    eligible,
  );
  const closest = (plant: FinderPlant, others: readonly FinderPlant[]) =>
    others.reduce(
      (max, other) => (other.id === plant.id ? max : Math.max(max, similarity(plant, other))),
      0,
    );

  const matches = eligible.map((plant, index) => {
    const base = fit(plant, answers);
    let score = base.score;
    const reasons = [...base.reasons];
    const wasLiked = liked.includes(plant.id);
    if (wasLiked) {
      score += 3;
      reasons.push({ id: "liked" as const, text: "You liked this one" });
    }
    const likedLike = closest(plant, likedPlants);
    score += likedLike - closest(plant, passedPlants) * 0.5;
    score += affinity(plant, taste, eligible) * TASTE_WEIGHT.rank;
    if (!wasLiked && likedLike >= 1.5)
      reasons.push({ id: "liked" as const, text: "Similar to plants you liked" });
    const tier =
      (plant.inStock ? 0 : 4) +
      (passed.includes(plant.id) ? 2 : 0) +
      (wrongLight(plant, answers) ? 1 : 0);
    return { plant, score, reasons, index, tier };
  });

  return matches
    .sort((a, b) => a.tier - b.tier || b.score - a.score || a.index - b.index)
    .slice(0, limit)
    .map(({ plant, score, reasons }) => ({ plant, score, reasons }));
}

const PERSONALITIES: Record<LightId, { name: string; line: string }> = {
  low: {
    name: "The Low-Light Lover",
    line: "Your space is calm and shaded, and there are plants that love exactly that.",
  },
  medium: {
    name: "The Everyday Gardener",
    line: "Good daylight and a steady home: you have room for plenty of plants to thrive.",
  },
  bright: {
    name: "The Sunroom Dreamer",
    line: "Your home is full of light, which most leafy plants dream of.",
  },
  sun: {
    name: "The Sun Seeker",
    line: "You have real sunshine to offer, so bold and sun-loving plants will feel at home.",
  },
};

const SIZE_LINES: Record<SizeId, string> = {
  small: "You like to keep things compact.",
  medium: "You have a good spot on a table or sideboard.",
  large: "And you have the room for a statement piece.",
};

export function personality(answers: Answers): { name: string; description: string } {
  const base = PERSONALITIES[answers.light];
  return { name: base.name, description: `${base.line} ${SIZE_LINES[answers.size]}` };
}

export const DEFAULT_ANSWERS: Answers = { light: "medium", size: "medium", budget: "any" };

/** Reads saved answers back safely (anything unexpected falls back to nothing, never to an error). */
export function parseSaved(
  raw: string | null,
): { answers: Answers; liked: string[]; passed: string[] } | null {
  if (!raw) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== "object" || value === null) return null;
    const v = value as Record<string, unknown>;
    const a = v["answers"] as Record<string, unknown> | undefined;
    const light = LIGHT_STEPS.find((s) => s.id === a?.["light"])?.id;
    const size = SIZE_STEPS.find((s) => s.id === a?.["size"])?.id;
    const budget = BUDGET_STEPS.find((s) => s.id === a?.["budget"])?.id;
    const ids = (x: unknown): string[] =>
      Array.isArray(x) ? x.filter((i): i is string => typeof i === "string").slice(0, 50) : [];
    if (!light || !size || !budget) return null;
    return { answers: { light, size, budget }, liked: ids(v["liked"]), passed: ids(v["passed"]) };
  } catch {
    return null;
  }
}
