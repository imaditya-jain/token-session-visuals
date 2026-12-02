import { describe, expect, it } from "vitest";

import {
  adaptDeck,
  affinity,
  buildDeck,
  isPlant,
  lightRange,
  parseSaved,
  personality,
  rankPlants,
  sizeBucket,
  sizeMax,
  tasteProfile,
  type Answers,
  type FinderPlant,
} from "./plant-finder";

const plant = (id: string, over: Partial<FinderPlant> = {}): FinderPlant => ({
  id,
  slug: id,
  name: id,
  category: "House Plants",
  price: 30,
  image: "/x.jpg",
  light: "Medium, indirect light",
  size: '18" — 24" tall',
  inStock: true,
  ...over,
});

describe("reading the catalogue's care text", () => {
  it.each([
    ["Low to bright light", [0, 2]],
    ["Thrives in low light", [0, 1]],
    ["Medium, indirect light", [1, 2]],
    ["Soft, indirect light", [1, 2]],
    ["Bright, indirect light", [2, 2]],
    ["Bright, filtered light", [2, 2]],
    ["Bright, direct light", [2, 3]],
    ["Full sun", [3, 3]],
  ])("%s", (text, range) => expect(lightRange(text)).toEqual(range));

  it("says nothing when the text says nothing", () => {
    expect(lightRange("Drainage holes included")).toBeNull();
    expect(lightRange("")).toBeNull();
  });

  it("reads sizes and buckets them", () => {
    expect(sizeMax('24" — 34" tall')).toBe(34);
    expect(sizeMax('6" — 10" across')).toBe(10);
    expect(sizeMax("5 packets")).toBeNull();
    expect(sizeBucket('4" — 6" across')).toBe("small");
    expect(sizeBucket('18" — 26" tall')).toBe("medium");
    expect(sizeBucket('36" — 48" tall')).toBe("large");
  });

  it("only treats plants as plants", () => {
    expect(isPlant({ category: "House Plants" })).toBe(true);
    expect(isPlant({ category: "Succulents & Cacti" })).toBe(true);
    for (const category of ["Pots & Planters", "Seeds & Tools", "Gifts", "Gift Card"])
      expect(isPlant({ category }), category).toBe(false);
  });
});

describe("ranking", () => {
  const low: Answers = { light: "low", size: "medium", budget: "any" };
  const plants = [
    plant("sun-lover", { light: "Full sun", size: '6" — 10" across' }),
    plant("shade-lover", { light: "Thrives in low light" }),
    plant("window", { light: "Bright, indirect light" }),
  ];

  it("puts the plant that suits the light first, with a reason taken from its own care text", () => {
    const [top] = rankPlants(plants, low, [], []);
    expect(top?.plant.id).toBe("shade-lover");
    expect(top?.reasons.map((r) => r.text)).toContain("Happy in thrives in low light");
  });

  it("pushes down a plant that needs much more light than the space has", () => {
    const ids = rankPlants(plants, low, [], [], 3).map((m) => m.plant.id);
    expect(ids.at(-1)).toBe("sun-lover");
  });

  it("respects the budget softly", () => {
    const priced = [plant("cheap", { price: 12 }), plant("dear", { price: 80 })];
    const [top] = rankPlants(
      priced,
      { light: "medium", size: "medium", budget: "starter" },
      [],
      [],
    );
    expect(top?.plant.id).toBe("cheap");
  });

  it("an out-of-stock plant never takes the top place over an equal one in stock", () => {
    const pair = [plant("sold-out", { inStock: false }), plant("available")];
    expect(
      rankPlants(pair, { light: "medium", size: "medium", budget: "any" }, [], [])[0]?.plant.id,
    ).toBe("available");
  });

  it("what was liked lifts similar plants, what was passed lowers them", () => {
    const a = plant("a", {
      category: "Succulents & Cacti",
      light: "Full sun",
      size: '4" — 6" across',
    });
    const b = plant("b", {
      category: "Succulents & Cacti",
      light: "Bright, direct light",
      size: '6" — 8" across',
    });
    const c = plant("c", { category: "House Plants", light: "Thrives in low light" });
    const neutral: Answers = { light: "bright", size: "small", budget: "any" };
    const scoreOf = (matches: ReturnType<typeof rankPlants>, id: string) =>
      matches.find((m) => m.plant.id === id)!.score;

    const none = rankPlants([a, b, c], neutral, [], [], 3);
    const likedA = rankPlants([a, b, c], neutral, [a.id], [], 3);
    const passedA = rankPlants([a, b, c], neutral, [], [a.id], 3);

    expect(scoreOf(likedA, "a")).toBeGreaterThan(scoreOf(none, "a"));
    expect(scoreOf(likedA, "b")).toBeGreaterThan(scoreOf(none, "b")); // b is like a
    expect(scoreOf(likedA, "c")).toBe(scoreOf(none, "c")); // c is not
    expect(likedA.find((m) => m.plant.id === "b")?.reasons.map((r) => r.text)).toContain(
      "Similar to plants you liked",
    );
    expect(scoreOf(passedA, "a")).toBeLessThan(scoreOf(none, "a"));
    expect(scoreOf(passedA, "b")).toBeLessThan(scoreOf(none, "b"));
  });

  it("never offers pots, seeds or tools", () => {
    const mixed = [
      plant("fern"),
      plant("pot", { category: "Pots & Planters", light: "Drainage holes included" }),
    ];
    expect(rankPlants(mixed, low, [], []).map((m) => m.plant.id)).toEqual(["fern"]);
  });
});

describe("the swipe deck", () => {
  const many = Array.from({ length: 12 }, (_, i) =>
    plant(`p${i}`, { category: i % 2 ? "House Plants" : "Succulents & Cacti" }),
  );

  it("holds at most the requested number, mixes the kinds, and skips non-plants", () => {
    const deck = buildDeck(
      [...many, plant("pot", { category: "Pots & Planters" })],
      { light: "medium", size: "medium", budget: "any" },
      8,
    );
    expect(deck).toHaveLength(8);
    expect(new Set(deck.map((p) => p.category)).size).toBe(2);
    expect(deck.some((p) => p.id === "pot")).toBe(false);
    expect(new Set(deck.map((p) => p.id)).size).toBe(8);
  });

  it("is shorter when there are fewer plants, and empty when there are none", () => {
    expect(
      buildDeck(many.slice(0, 3), { light: "low", size: "small", budget: "any" }),
    ).toHaveLength(3);
    expect(buildDeck([], { light: "low", size: "small", budget: "any" })).toEqual([]);
  });
});

describe("personality and saved answers", () => {
  it("names the shopper by their light and mentions their space", () => {
    const p = personality({ light: "sun", size: "large", budget: "any" });
    expect(p.name).toBe("The Sun Seeker");
    expect(p.description).toContain("statement piece");
  });

  it("restores valid saved answers and ignores anything else", () => {
    const good = JSON.stringify({
      answers: { light: "low", size: "small", budget: "mid" },
      liked: ["a"],
      passed: ["b", 3],
    });
    expect(parseSaved(good)).toEqual({
      answers: { light: "low", size: "small", budget: "mid" },
      liked: ["a"],
      passed: ["b"],
    });
    for (const bad of [null, "", "not json", "{}", '{"answers":{"light":"x"}}', "[]", "null"])
      expect(parseSaved(bad), String(bad)).toBeNull();
  });
});

describe("the deck learns from the swipes", () => {
  const succulents = Array.from({ length: 8 }, (_, i) =>
    plant(`s${i}`, { category: "Succulents & Cacti", light: "Full sun", size: '4" — 6" across' }),
  );
  const leafy = Array.from({ length: 8 }, (_, i) =>
    plant(`h${i}`, {
      category: "House Plants",
      light: "Thrives in low light",
      size: '30" — 40" tall',
    }),
  );
  const ferns = Array.from({ length: 4 }, (_, i) =>
    plant(`f${i}`, { category: "Ferns", light: "Bright, indirect light", size: '10" — 14" tall' }),
  );
  const pool = [...succulents, ...leafy, ...ferns];
  const answers: Answers = { light: "medium", size: "medium", budget: "any" };
  const kinds = (deck: FinderPlant[]) => deck.map((p) => p.category);
  const count = (deck: FinderPlant[], category: string) =>
    deck.filter((p) => p.category === category).length;

  it("learns the weights: a like raises a plant's kind, a pass lowers it", () => {
    const taste = tasteProfile(
      [
        { plant: succulents[0]!, verdict: "like" },
        { plant: leafy[0]!, verdict: "pass" },
      ],
      pool,
    );
    expect(affinity(succulents[1]!, taste, pool)).toBeGreaterThan(0);
    expect(affinity(leafy[1]!, taste, pool)).toBeLessThan(0);
    expect(affinity(ferns[0]!, taste, pool)).toBe(0);
  });

  it("newer swipes count more than older ones", () => {
    const likeThenPass = tasteProfile(
      [
        { plant: succulents[0]!, verdict: "like" },
        { plant: succulents[1]!, verdict: "pass" },
      ],
      pool,
    );
    expect(affinity(succulents[2]!, likeThenPass, pool)).toBeLessThan(0);
    const passThenLike = tasteProfile(
      [
        { plant: succulents[0]!, verdict: "pass" },
        { plant: succulents[1]!, verdict: "like" },
      ],
      pool,
    );
    expect(affinity(succulents[2]!, passThenLike, pool)).toBeGreaterThan(0);
  });

  it("keeps what is decided and what is on screen, and re-picks the rest", () => {
    const first = buildDeck(pool, answers, 8);
    const next = adaptDeck(pool, answers, first, ["like"], 8, 2);
    expect(next.slice(0, 3).map((p) => p.id)).toEqual(first.slice(0, 3).map((p) => p.id));
    expect(next).toHaveLength(8);
    expect(new Set(next.map((p) => p.id)).size).toBe(8);
  });

  it("offers more of the kind that was liked", () => {
    const first = buildDeck(pool, answers, 8);
    const likedKind = first[0]!.category;
    // Like the first card's kind and pass the second (a different kind), so the signal is unambiguous.
    expect(first[1]!.category).not.toBe(likedKind);
    const liked = adaptDeck(pool, answers, first, ["like", "pass"], 8, 2);
    const baseline = adaptDeck(pool, answers, first, [], 8, 2);
    const tailOf = (deck: FinderPlant[]) => deck.slice(4);
    expect(count(tailOf(liked), likedKind)).toBeGreaterThanOrEqual(
      count(tailOf(baseline), likedKind),
    );
  });

  it("steers away from a kind that keeps being passed", () => {
    // Show only the first cards, pass every succulent.
    let deck = buildDeck(pool, answers, 8);
    const verdicts: ("like" | "pass")[] = [];
    for (let i = 0; i < 3; i++) {
      verdicts.push(deck[i]!.category === "Succulents & Cacti" ? "pass" : "like");
      deck = adaptDeck(pool, answers, deck, verdicts, 8, 2);
    }
    const tail = deck.slice(verdicts.length + 2);
    expect(count(tail, "Succulents & Cacti")).toBeLessThanOrEqual(1);
  });

  it("still tries something different now and then", () => {
    const first = buildDeck(pool, answers, 8);
    // Like everything of one kind: the deck should still not become only that kind.
    const likedKind = first[0]!.category;
    let deck = first;
    const verdicts: ("like" | "pass")[] = [];
    for (let i = 0; i < 3; i++) {
      verdicts.push("like");
      deck = adaptDeck(pool, answers, deck, verdicts, 8, 2);
    }
    expect(new Set(kinds(deck)).size).toBeGreaterThan(1);
    expect(count(deck, likedKind)).toBeLessThan(8);
  });

  it("never repeats a plant, and sold-out plants come last", () => {
    const sold = pool.map((p) => (p.id === "h0" ? { ...p, inStock: false } : p));
    const deck = adaptDeck(sold, answers, buildDeck(sold, answers, 8), ["like"], 8, 2);
    expect(new Set(deck.map((p) => p.id)).size).toBe(deck.length);
    expect(deck.slice(0, 7).some((p) => p.id === "h0")).toBe(false);
  });

  it("shrinks gracefully when the catalogue is small", () => {
    const small = [succulents[0]!, leafy[0]!, ferns[0]!];
    const deck = adaptDeck(small, answers, buildDeck(small, answers, 8), ["pass"], 8, 2);
    expect(deck).toHaveLength(3);
  });
});

describe("the learned taste stays in proportion", () => {
  const pool = [
    ...Array.from({ length: 6 }, (_, i) =>
      plant(`c${i}`, { category: "Cacti", light: "Full sun" }),
    ),
    ...Array.from({ length: 6 }, (_, i) =>
      plant(`p${i}`, { category: "Palms", light: "Bright, indirect light" }),
    ),
  ];
  const swipes = (n: number, verdict: "like" | "pass") =>
    pool.slice(0, n).map((p) => ({ plant: p, verdict }));

  it("is bounded and grows with evidence: one like is a hint, five are a pattern", () => {
    const one = affinity(pool[5]!, tasteProfile(swipes(1, "like"), pool), pool);
    const five = affinity(pool[5]!, tasteProfile(swipes(5, "like"), pool), pool);
    expect(one).toBeGreaterThan(0);
    expect(five).toBeGreaterThan(one);
    expect(five).toBeLessThan(1);
    expect(affinity(pool[5]!, tasteProfile(swipes(5, "pass"), pool), pool)).toBeGreaterThan(-1);
  });

  it("never recommends a passed plant, or one that would struggle in the light, while better ones exist", () => {
    const answers: Answers = { light: "medium", size: "medium", budget: "any" };
    const passedPalm = pool[6]!.id;
    // Even liking cacti (full sun) does not put them above palms in a medium-light home.
    const liked = pool.slice(0, 3).map((p) => p.id);
    const top = rankPlants(pool, answers, liked, [passedPalm], 3).map((m) => m.plant.id);
    expect(top).not.toContain(passedPalm);
    expect(top.every((id) => id.startsWith("p"))).toBe(true);
  });

  it("falls back to the next tier when nothing better is left", () => {
    const answers: Answers = { light: "low", size: "medium", budget: "any" };
    const cacti = pool.slice(0, 6);
    expect(rankPlants(cacti, answers, [], [], 3)).toHaveLength(3);
  });
});
