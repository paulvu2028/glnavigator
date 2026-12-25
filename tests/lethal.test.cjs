const { test } = require("node:test");
const assert = require("node:assert/strict");
const {
  lethalChance,
  crossGuildLethal,
  validateList,
  defenseValue,
} = require("../src/glnavigator/web/static/lethal.js");
const lists = require("../src/glnavigator/web/static/regionals.json");

// Separate exhaustive small-pool oracle. The defender can block now, take
// damage, or spend enough Counter to survive all remaining attacks.
function survives(swings, blocks, life, hand) {
  if (!swings.length) return true;
  const [power, ...rest] = swings;
  return (
    5 + hand > power ||
    (blocks > 0 && survives(rest, blocks - 1, life, hand)) ||
    (life.length > 0 && survives(rest, blocks, life.slice(1), hand + life[0]))
  );
}
function* orders(cards) {
  if (!cards.length) {
    yield [];
    return;
  }
  for (const [i, c] of cards.entries())
    for (const rest of orders(cards.filter((_, j) => i !== j)))
      yield [c, ...rest];
}
test("lethal odds match all hidden orders and optimal block decisions", () => {
  const permutations = [...orders([0, 0, 1, 2, 3])];
  for (const swings of [
    [7, 8, 9],
    [9, 8, 7],
    [8, 8, 8],
    [7, 9, 8, 8],
  ])
    for (const h of [0, 1, 2, 3])
      for (const life of [0, 1, 2]) {
        const blocks = swings.length - life - 1;
        const wins = permutations.filter(
          (cards) =>
            !survives(
              swings,
              blocks,
              cards.slice(h, h + life),
              cards.slice(0, h).reduce((a, b) => a + b, 0),
            ),
        ).length;
        assert.ok(
          Math.abs(
            lethalChance([2, 1, 1, 1], h, life, blocks, swings) -
              wins / permutations.length,
          ) < 1e-12,
        );
      }
});
test("Life trigger searches without replacement after the event leaves Life", () => {
  const cards = [
    ...orders(["2K", "event", "blank", "blank", "blank", "blank"]),
  ];
  const wins = cards.filter(
    ([life, ...rest]) =>
      life !== "2K" && !(life === "event" && rest.slice(0, 4).includes("2K")),
  );
  assert.ok(
    Math.abs(crossGuildLethal(6, 1, 1) - wins.length / cards.length) < 1e-12,
  );
});
test("restricted model rejects extra swings and impossible samples", () => {
  assert.throws(() => lethalChance([3], 0, 1, 1, [6, 7]));
  assert.throws(() => lethalChance([3], 3, 1, 1, [6, 7, 8]));
});
test("match-specific free counters and stage defense", () => {
  assert.equal(defenseValue("franky", { card_type: "Stage" }), 3);
  assert.equal(defenseValue("franky", { id: "OP09-078" }), 0);
  assert.equal(defenseValue("franky", { id: "OP15-078" }), 1);
  for (const id of ["OP17-055", "OP17-056", "OP17-118"])
    assert.equal(defenseValue("rocks", { id }), 2);
});
test("Standard guard rejects a rotated card, a ban, a banned pair or a malformed deck", () => {
  const d = lists.rocks;
  const db = new Map(
    [d.leader, ...Object.keys(d.cards)].map((id) => [
      id,
      {
        color: "Blue",
        block: "5",
        card_type: id === d.leader ? "Leader" : "Character",
      },
    ]),
  );
  validateList(d, db);
  const replace = (...ids) => {
    const cards = { ...d.cards };
    ids.forEach((id, i) => {
      const old = Object.keys(d.cards)[i];
      cards[id] = cards[old];
      delete cards[old];
      db.set(id, { ...db.get(old) });
    });
    return { ...d, cards };
  };
  assert.throws(() => validateList(replace("OP06-047"), db));
  assert.throws(() => validateList(replace("OP11-040", "OP11-067"), db));
  assert.throws(() => validateList({ ...d, cards: {} }, db));
  db.get("OP17-118").block = "1";
  assert.throws(() => validateList(d, db));
});
