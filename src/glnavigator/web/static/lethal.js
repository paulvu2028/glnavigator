"use strict";
// Bandai English Standard, April 2026 - March 2027. Restrictions effective Nov 27.
// The four selected lists need no exceptions for older reprints.
const banned = new Set([
  "OP06-047",
  "OP03-040",
  "OP06-086",
  "ST10-001",
  "OP06-116",
  "OP14-020",
]);
const bannedPairs = [
  ["OP07-115", "EB04-058"],
  ["OP11-040", "OP11-067"],
  ["OP11-040", "OP08-069"],
  ["EB05-001", "OP13-001"],
  ["EB05-001", "OP01-002"],
];
function validateList(list, db) {
  const ids = [list.leader, ...Object.keys(list.cards)];
  const leader = db.get(list.leader);
  if (
    leader?.card_type !== "Leader" ||
    Object.values(list.cards).reduce((a, b) => a + b, 0) !== 50
  )
    throw Error("Invalid list: " + list.player);
  for (const id of ids) {
    const c = db.get(id),
      n = list.cards[id];
    if (!c || !["2", "3", "4", "5", "X"].includes(c.block) || banned.has(id))
      throw Error("Standard eligibility missing for " + id);
    if (
      n !== undefined &&
      (!Number.isInteger(n) ||
        n < 1 ||
        n > 4 ||
        c.card_type === "Leader" ||
        !c.color.split(" ").every((v) => leader.color.includes(v)))
    )
      throw Error("Invalid entry: " + id);
  }
  if (bannedPairs.some((pair) => pair.every((id) => ids.includes(id))))
    throw Error("Banned combination: " + list.player);
}

// All attacks are ordinary, blockable hits on a 5K Leader. There is exactly one
// more swing than Life + blockers. One successfully countered battle saves the
// game. With no triggers or draw effects the best defense can take Life first,
// then block: this maximizes the Counter available before every later attack.
function lethalChance(pool, hand, life, blockers, attacks) {
  const size = pool.reduce((a, b) => a + b, 0);
  if (
    attacks.length !== life + blockers + 1 ||
    size < hand + life ||
    [hand, life, blockers, ...pool].some((n) => !Number.isInteger(n) || n < 0)
  )
    throw Error("Invalid lethal position");
  // Check each attack at the moment the defender has drawn that many cards.
  const thresholds = new Map();
  attacks.forEach((power, i) => {
    const draw = hand + Math.min(i, life);
    thresholds.set(draw, Math.min(thresholds.get(draw) ?? Infinity, power - 5));
  });
  const memo = new Map();
  function draw(counts, n, counter) {
    if (counter > thresholds.get(n)) return 0;
    if (n === hand + life) return 1;
    const key = counts.join(",");
    if (memo.has(key)) return memo.get(key);
    let result = 0;
    counts.forEach((copies, value) => {
      if (!copies) return;
      const next = counts.slice();
      next[value]--;
      result += (copies / (size - n)) * draw(next, n + 1, counter + value);
    });
    memo.set(key, result);
    return result;
  }
  return draw(pool, 0, 0);
}
// Specific to the displayed fields: 0 active DON!!, 8 rested, no other effects.
function defenseValue(deck, card) {
  if (deck === "franky") {
    if (card.card_type === "Stage") return 3;
    if (card.id === "OP15-078") return 1;
  } else if (deck === "rocks") {
    if (["OP17-118", "OP17-055", "OP17-056"].includes(card.id)) return 2;
  } else throw Error("Unsupported defender");
  return (card.counter || 0) / 1000;
}

// Buggy has no hand. Last Life either supplies a 2K directly, or triggers
// Cross Guild to search the next four cards for one.
function crossGuildLethal(size, counters, triggers) {
  if (size < 5 || counters + triggers > size) throw Error("Invalid Life pool");
  let miss = 1;
  for (let i = 1; i <= 4; i++)
    miss *= Math.max(0, size - i - counters) / (size - i);
  return 1 - counters / size - (triggers / size) * (1 - miss);
}
if (typeof module !== "undefined")
  module.exports = {
    lethalChance,
    validateList,
    defenseValue,
    crossGuildLethal,
  };
