"use strict";
// Number of unordered samples. The longest search in these lists is five cards.
function choose(n, k) {
  if (k > n || k < 0) return 0;
  let count = 1;
  for (let i = 1; i <= k; i++) count = (count * (n - i + 1)) / i;
  return count;
}
function searchChance(pool, hits, look, minimum = 1) {
  if (
    [pool, hits, look, minimum].some((n) => !Number.isInteger(n) || n < 0) ||
    look > pool ||
    hits > pool
  )
    throw Error("Invalid search pool");
  let ways = 0;
  for (let n = minimum; n <= look; n++)
    ways += choose(hits, n) * choose(pool - hits, look - n);
  return ways / choose(pool, look);
}
// Two disjoint target groups must both appear in one search.
function pairedChance(pool, a, b, look) {
  const miss = (n) => choose(pool - n, look) / choose(pool, look);
  return 1 - miss(a) - miss(b) + miss(a + b);
}
const searches = [
  {
    key: "buggy",
    id: "OP09-057",
    look: 4,
    target: "a Cross Guild 2K Counter",
    hit: (c) => c.sub_types.includes("Cross Guild") && c.counter === 2000,
  },
  {
    key: "franky",
    id: "OP18-061",
    look: 5,
    minimum: 2,
    target: "at least two Stage cards",
    hit: (c) => c.card_type === "Stage",
  },
  {
    key: "franky",
    id: "EB02-017",
    look: 5,
    target: "a Straw Hat Crew Character with a printed Counter other than Nami",
    hit: (c) =>
      c.sub_types.includes("Straw Hat Crew") &&
      c.name !== "Nami" &&
      c.card_type === "Character" &&
      c.counter > 0,
  },
  {
    key: "enel",
    id: "OP12-071",
    look: 4,
    target: "an Event with a +2000 Counter effect for Enel",
    hit: (c) =>
      c.card_type === "Event" &&
      c.effect_text.includes("[Counter]") &&
      c.effect_text.includes("+2000 power"),
  },
  {
    key: "buggy",
    id: "OP09-056",
    look: 4,
    target:
      "a searchable Character with Blocker or a conditional Blocker effect",
    hit: (c) =>
      /Cross Guild|Baroque Works/.test(c.sub_types) &&
      c.name !== "Mr.3(Galdino)" &&
      c.card_type === "Character" &&
      c.effect_text.includes("[Blocker]"),
  },
  {
    key: "enel",
    id: "OP15-118",
    look: 5,
    target: "at least one Shura before the discard",
    hit: (c) => c.id === "OP15-067",
  },
  {
    key: "franky",
    id: "OP18-038",
    look: 5,
    target: "a searchable Straw Hat Crew Stage",
    hit: (c) =>
      c.card_type === "Stage" && c.sub_types.includes("Straw Hat Crew"),
  },
];
if (typeof module !== "undefined")
  module.exports = { searchChance, pairedChance, searches };
