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

/** How well a plant fits what the shopper told us about their space (higher is better). */
function fit(plant: FinderPlant, answers: Answers): { score: number; reasons: Reason[] } {
  let score = 0;
  const reasons: Reason[] = [];

  const range = lightRange(plant.light);
  if (range) {
    const want = LIGHT_ORDER.indexOf(answers.light);
    const distance = want < range[0] ? range[0] - want : want > range[1] ? want - range[1] : 0;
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
 * What a shopper's swipes say about their taste, learned the way a swipe app learns: every plant has a few features
 * (its kind, its size, the light it likes, its price band), a like adds weight to the features of that plant and a
 * pass takes it away, and newer swipes count a little more than older ones. A plant is then scored by the weights of
 * its own features. Only catalogue facts are used, so the profile never claims anything the product page doesn't.
 */
export type Taste = ReadonlyMap<string, number>;

/** Weight of each kind of feature: the kind of plant says the most about taste, the price band the least. */
const FEATURE_WEIGHT = { cat: 1.5, size: 1, light: 0.6, price: 0.5 } as const;
/** Each older swipe counts this much less than the one after it. */
const RECENCY = 0.88;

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
    for (let level = range[0]; level <= range[1]; level++)
      features.push({ key: `light:${level}`, weight: FEATURE_WEIGHT.light });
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
  const weights = new Map<string, number>();
  swipes.forEach((swipe, i) => {
    const recency = RECENCY ** (swipes.length - 1 - i);
    const sign = swipe.verdict === "like" ? 1 : -1;
    for (const f of featuresOf(swipe.plant, prices)) {
      weights.set(f.key, (weights.get(f.key) ?? 0) + sign * f.weight * recency);
    }
  });
  return weights;
}

/** How much the profile likes a plant: the sum of the weights of its features (negative = steer away). */
export function affinity(plant: FinderPlant, taste: Taste, pool: readonly FinderPlant[]): number {
  const prices = pool.map((p) => p.price);
  return featuresOf(plant, prices).reduce((sum, f) => sum + (taste.get(f.key) ?? 0), 0);
}

/**
 * Re-picks the cards that have not been shown yet, so the deck follows the swipes: after likes it offers more of that
 * kind, after passes it steers away from it, and it keeps trying something different now and then so the shopper can
 * still discover what they didn't know they liked.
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
      let score = fit(plant, answers).score * 0.6 + (plant.inStock ? 0 : -6);
      const liking = affinity(plant, taste, eligible);
      score += explore ? Math.max(0, liking) * 0.2 - seen * 2.5 : liking * 1.2;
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

/** Ranks the plants for the answers and the swipes. Out-of-stock plants never take the top places. */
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

  const similarity = (a: FinderPlant, b: FinderPlant): number => {
    let s = 0;
    if (a.category === b.category) s += 1.5;
    const ra = lightRange(a.light);
    const rb = lightRange(b.light);
    if (ra && rb && ra[0] <= rb[1] && rb[0] <= ra[1]) s += 0.75;
    const sa = sizeBucket(a.size);
    if (sa && sa === sizeBucket(b.size)) s += 0.75;
    return s;
  };

  const matches = eligible.map((plant, index): Match<T> & { index: number } => {
    const base = fit(plant, answers);
    let score = base.score;
    const reasons = [...base.reasons];
    if (liked.includes(plant.id)) {
      score += 3;
      reasons.push({ id: "liked", text: "You liked this one" });
    }
    const likedLike = likedPlants
      .filter((other) => other.id !== plant.id)
      .reduce((sum, other) => sum + similarity(plant, other), 0);
    const passedLike = passedPlants
      .filter((other) => other.id !== plant.id)
      .reduce((sum, other) => sum + similarity(plant, other), 0);
    score += likedLike - passedLike * 0.5;
    score += affinity(plant, taste, eligible) * 0.5;
    if (!liked.includes(plant.id) && likedLike >= 1.5)
      reasons.push({ id: "liked", text: "Similar to plants you liked" });
    if (passed.includes(plant.id)) score -= 3;
    if (!plant.inStock) score -= 5;
    return { plant, score, reasons, index };
  });

  return matches
    .sort((a, b) => b.score - a.score || a.index - b.index)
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
