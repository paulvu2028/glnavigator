const { test } = require("node:test");
const assert = require("node:assert/strict");
const {
  searchChance,
  searches,
} = require("../src/glnavigator/web/static/search-odds.js");
const decks = require("../src/glnavigator/web/static/regionals.json");

test("top four hits and top five double hits use sampling without replacement", () => {
  assert.equal(searchChance(6, 2, 4), 14 / 15);
  assert.equal(searchChance(7, 2, 5, 2), 10 / 21);
  assert.equal(searchChance(9, 0, 5), 0);
  assert.equal(searchChance(8, 7, 4, 2), 1);
  assert.throws(() => searchChance(4, 3, 5));
});
test("the seven search cards appear in their Regional lists", () => {
  for (const rule of searches) assert.ok(decks[rule.key].cards[rule.id] > 0);
});
test("filter Nami herself, off-type counters, and non-Stage hits", () => {
  const nami = searches.find((r) => r.id === "EB02-017");
  const robin = {
    card_type: "Character",
    name: "Nico Robin",
    counter: 1000,
    sub_types: "Water Seven/Straw Hat Crew",
  };
  assert.ok(nami.hit(robin));
  assert.ok(!nami.hit({ ...robin, name: "Nami" }));
  assert.ok(!nami.hit({ ...robin, sub_types: "Water Seven" }));
  const ice = searches.find((r) => r.id === "OP18-061");
  assert.equal(ice.minimum, 2);
  assert.ok(!ice.hit(robin));
  assert.ok(ice.hit({ card_type: "Stage" }));
});
